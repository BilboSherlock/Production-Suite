'use strict';
/* ===================================================================
   Native shells — the same app running as a Windows program (Tauri)
   or an Android app (Capacitor) instead of in a browser. See native/.
   In a browser every check here is false and nothing changes.
   - saving a file: a real "Save as…" dialog (Windows) or the share
     sheet — Drive, Files, email… (Android), where a browser downloads
   - printing: the Android print service (Windows prints as a browser does)
   - updates: both apps check the latest GitHub release (made with
     native/scripts/release.mjs) once a day and offer to install it —
     Windows through the signed Tauri updater, Android by downloading the
     APK and opening Android's installer. Data stays where it is.
   =================================================================== */
const Native = (() => {
  const tauri = () => !!(window.__TAURI__ && window.__TAURI__.core);
  const cap = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const kind = () => tauri() ? 'windows' : cap() ? 'android' : '';
  const plugin = name => { const C = window.Capacitor; return (C.Plugins && C.Plugins[name]) || (C.registerPlugin ? C.registerPlugin(name) : null); };

  const bytesOf = async (content, type) => content instanceof Uint8Array ? content : new Uint8Array(await new Blob([content], { type }).arrayBuffer());
  function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }

  /** save a file the app made → true when handled here (false: let the browser download it) */
  async function save(name, content, type) {
    if (tauri()) {
      const path = await window.__TAURI__.core.invoke('save_file', await bytesOf(content, type), { headers: { 'x-name': encodeURIComponent(name) } });
      if (path) toast('Saved ' + String(path).split(/[\\/]/).pop());
      return true;
    }
    if (cap()) {
      const FS = plugin('Filesystem'), Share = plugin('Share');
      const safe = name.replace(/[\\/:*?"<>|]+/g, '-');
      const r = await FS.writeFile({ path: 'exports/' + safe, data: b64(await bytesOf(content, type)), directory: 'CACHE', recursive: true });
      try { await Share.share({ title: safe, dialogTitle: 'Save or send ' + safe, files: [r.uri] }); }
      catch (e) { if (!/cancel/i.test(e && e.message || '')) throw e; }
      return true;
    }
    return false;
  }
  /** Android: print the page as it is now (the print layout), then done() once the print dialog closes */
  function printPage(title, done) {
    const P = cap() && plugin('SBPrint');
    if (!P) { done && done(); return toast('Printing is not available here.', true); }
    P.print({ name: title || document.title || 'StudioBindahh' }).catch(e => toast('Could not print: ' + (e.message || e), true)).finally(() => done && done());
  }

  /* ---------- updates ---------- */
  const RELEASES = 'https://github.com/BilboSherlock/Production-Suite/releases';
  const ANDROID_INFO = RELEASES + '/latest/download/android.json';
  /** the installed app's version → '1.9.0' ('' in a browser) */
  async function version() {
    try {
      if (tauri()) return await window.__TAURI__.app.getVersion();
      if (cap()) return (await plugin('SBUpdate').version()).name;
    } catch (e) { }
    return '';
  }
  /** → { version, current, notes, install(onProgress) } when a newer release exists, else null. Throws when the check itself fails. */
  async function checkUpdate() {
    if (tauri()) {
      const U = window.__TAURI__.updater; if (!U) throw new Error('The updater is not available in this build.');
      const u = await U.check(); if (!u) return null;
      return { version: u.version, current: u.currentVersion, notes: u.body || '', install: async progress => {
        let total = 0, got = 0;
        await u.downloadAndInstall(e => { if (e.event === 'Started') total = e.data.contentLength || 0; if (e.event === 'Progress') { got += e.data.chunkLength; progress && progress(total ? got / total : null); } });
        await window.__TAURI__.process.relaunch();   // Windows normally closes the app for the installer before this
      } };
    }
    if (cap()) {
      const P = plugin('SBUpdate'), cur = await P.version();
      let info; try { info = JSON.parse((await P.fetch({ url: ANDROID_INFO })).text); } catch (e) { if (/no release/i.test(e && e.message || '')) return null; throw e; }
      if (!info || !info.url || !(+info.versionCode > +cur.code)) return null;
      return { version: info.version, current: cur.name, notes: info.notes || '', install: async () => { await P.install({ url: info.url }); } };
    }
    return null;
  }
  /** offer an update: the dialog, then installing it (with progress) */
  function offer(u) {
    const bar = h('div', { class: 'upd-bar', hidden: true }, h('i')), msg = h('div', { class: 'small muted', style: { marginTop: '8px' } });
    let busy = false;
    modal({ title: 'An update is ready', body: h('div', {},
      h('p', { style: { marginTop: 0 } }, h('b', {}, `StudioBindahh ${u.version}`), ` is available — you have ${u.current || 'an older version'}.`),
      u.notes ? h('div', { class: 'small', style: { whiteSpace: 'pre-wrap', background: 'var(--surface2)', padding: '8px 10px', borderRadius: '3px', maxHeight: '30vh', overflow: 'auto' } }, u.notes) : null,
      h('p', { class: 'small muted', style: { marginBottom: 0 } }, kind() === 'android' ? 'Android will ask you to confirm the install. Your projects stay on this tablet.' : 'StudioBindahh closes, updates and opens again. Your projects stay on this PC.'), bar, msg),
    buttons: [{ label: 'Later' }, { label: 'Update now', primary: true, onClick: () => {
      if (busy) return false; busy = true; bar.hidden = false; msg.textContent = kind() === 'android' ? 'Downloading…' : 'Downloading the update…';
      u.install(f => { if (f != null) bar.firstChild.style.width = Math.round(f * 100) + '%'; })
        .then(() => { msg.textContent = kind() === 'android' ? 'Follow Android’s prompt to finish.' : 'Installing…'; })
        .catch(e => { busy = false; bar.hidden = true; msg.textContent = ''; toast('Update failed: ' + (e && e.message || e), true); });
      return false;
    } }] });
  }
  /** "Check for updates" (manual = say so when there is nothing new) */
  async function checkNow(manual = true) {
    if (!kind()) return;
    try {
      localStorage.setItem('sb-update-checked', String(Date.now()));
      const u = await checkUpdate();
      if (u) offer(u); else if (manual) toast(`You have the latest version (${await version()}).`);
    } catch (e) {
      const m = String(e && e.message || e);
      if (!manual) return;
      if (/valid release JSON|no release/i.test(m)) toast(`No update has been published yet — you have ${await version()}.`);   // no GitHub release yet (or it is offline)
      else toast('Could not check for updates: ' + m, true);
    }
  }
  /** at start-up: check quietly, at most twice a day, a few seconds after opening */
  function autoCheck() {
    if (!kind()) return;
    const last = +localStorage.getItem('sb-update-checked') || 0;
    if (Date.now() - last > 12 * 3600e3) setTimeout(() => checkNow(false), 5000);
  }
  return { kind, save, printPage, active: () => !!kind(), version, checkUpdate, checkNow, autoCheck, RELEASES };
})();
