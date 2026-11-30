'use strict';
/* ===================================================================
   Native shells — the same app running as a Windows program (Tauri)
   or an Android app (Capacitor) instead of in a browser. See native/.
   In a browser every check here is false and nothing changes.
   - saving a file: a real "Save as…" dialog (Windows) or the share
     sheet — Drive, Files, email… (Android), where a browser downloads
   - printing: the Android print service (Windows prints as a browser does)
   - the tablet (Android): the screen stays on while something needs
     watching, the status and navigation bars take the app's colours,
     presentations and the live TV view go truly full screen, and the
     Back button closes what is on top, then steps back through pages
     (window.SBBack, called by MainActivity)
   - updates: checked every time the app opens (and when it comes back
     after a while). Windows uses the signed Tauri updater. Android
     downloads in the background on Wi-Fi (asks first on mobile data),
     and SBUpdatePlugin checks the file — GitHub only, checksum, same
     app, newer version, same signing key — before Android's installer
     sees it. Your projects stay where they are.
   =================================================================== */
const Native = (() => {
  const tauri = () => !!(window.__TAURI__ && window.__TAURI__.core);
  const cap = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const kind = () => tauri() ? 'windows' : cap() ? 'android' : '';
  const plugin = name => { const C = window.Capacitor; return (C.Plugins && C.Plugins[name]) || (C.registerPlugin ? C.registerPlugin(name) : null); };
  const android = name => cap() ? plugin(name) : null;
  const quiet = p => p && p.catch ? p.catch(() => { }) : p;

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
    const P = android('SBPrint');
    if (!P) { done && done(); return toast('Printing is not available here.', true); }
    P.print({ name: title || document.title || 'StudioBindahh' }).catch(e => toast('Could not print: ' + (e.message || e), true)).finally(() => done && done());
  }

  /* ---------- the tablet ---------- */
  /** keep the screen on → true when the app did it (the WebView has no Wake Lock API) */
  let awakeNow = null, fullNow = null;   // what Android was last told (only changes cross the bridge)
  function keepAwake(on) { const D = android('SBDevice'); if (!D) return false; on = !!on; if (on !== awakeNow) { awakeNow = on; quiet(D.keepAwake({ on })); } return true; }
  /** hide the status and navigation bars (a swipe from the edge shows them for a moment) → true when the app did it */
  function fullscreen(on) { const D = android('SBDevice'); if (!D) return false; on = !!on; if (on !== fullNow) { fullNow = on; quiet(D.fullscreen({ on })); } return true; }
  /**
   * Look for computers on this Wi-Fi with a port open (OBS's WebSocket server, 4455) → { ip (this
   * tablet), prefix, hosts: [{ ip, name }] }, or null when the app can't (a browser, or no Wi-Fi).
   */
  async function lanScan(port) {
    const D = android('SBDevice'); if (!D || !D.scan) return null;
    try { return await D.scan({ port }); } catch (e) { return { error: e.message || 'Couldn’t search this network' }; }
  }
  /** scan a QR code with the camera → its text, '' when cancelled, or null when the app can't (a browser) */
  async function scanQr() {
    const D = android('SBDevice'); if (!D || !D.scanQr) return null;
    try { return (await D.scanQr()).text || ''; } catch (e) { if (e && e.code === 'CANCELLED') return ''; throw e; }
  }
  /** may the app show notifications? Asks once (Android 13+) → true / false, or null in a browser */
  async function alertPermission() {
    const D = android('SBDevice'); if (!D || !D.alertPermission) return null;
    try { return !!(await D.alertPermission()).granted; } catch (e) { return false; }
  }
  /** a buzz, and a notification when notify (e.g. the app is in the background) → true when the app did it */
  function alert(title, body, { tag = 'obs', notify = false, buzz = true } = {}) {
    const D = android('SBDevice'); if (!D || !D.alert) return false;
    quiet(D.alert({ title, body, tag, notify, buzz })); return true;
  }
  /** colour the strips behind the system bars like the app's top bar, with icons that stay readable */
  function bars() {
    const D = android('SBDevice'); if (!D) return;
    const c = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#0f1217';
    const m = /^#([0-9a-f]{6})$/i.exec(c) || /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c);
    const hex = !m ? '#0f1217' : m.length === 2 ? '#' + m[1] : '#' + m[1] + m[1] + m[2] + m[2] + m[3] + m[3];
    const n = parseInt(hex.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
    quiet(D.bars({ color: hex, light: lum > 0.6 }));
  }

  /* Back: what is on top closes first, then the pages step back; on the projects home Android
     puts the app in the background (MainActivity). Each page visit gets a place in the history. */
  let navAt = 0, navMax = 0;
  function trackNav() {
    const s = history.state && typeof history.state.sbi === 'number' ? history.state.sbi : null;
    if (s !== null) navAt = s; else { navAt = ++navMax; try { history.replaceState({ sbi: navAt }, ''); } catch (e) { } }
    navMax = Math.max(navMax, navAt);
  }
  function back() {
    if (typeof _menu !== 'undefined' && _menu) { closeMenu(); return true; }
    const top = [...document.querySelectorAll('body > .overlay, body > .present, body > .sbs')].pop();
    if (top) { top._close ? top._close() : top.remove(); return true; }
    const tv = document.querySelector('.live.tv'); if (tv && typeof ldTV === 'function') { ldTV(tv); return true; }
    if (!location.hash.replace(/^#\/?/, '')) return false;   // the projects home
    if (navAt > 0) history.back(); else location.hash = '#/';
    return true;
  }

  /* ---------- updates ---------- */
  const RELEASES = 'https://github.com/BilboSherlock/Production-Suite/releases';
  const ANDROID_INFO = RELEASES + '/latest/download/android.json';
  const CHECKED = 'sb-update-checked', SOON = 10 * 60e3, AGAIN = 6 * 3600e3;
  /** the installed app's version → '1.9.0' ('' in a browser) */
  async function version() {
    try {
      if (tauri()) return await window.__TAURI__.app.getVersion();
      if (cap()) return (await plugin('SBUpdate').version()).name;
    } catch (e) { }
    return '';
  }
  /** Android's release info, checked before anything is downloaded → the info, or null when there is nothing newer */
  function readInfo(text, cur) {
    let j; try { j = JSON.parse(text); } catch (e) { throw new Error('the release info could not be read'); }
    const code = +j.versionCode;
    if (!j || typeof j.version !== 'string' || !Number.isInteger(code) || code <= 0) throw new Error('the release info is incomplete');
    if (code <= +cur.code) return null;
    if (typeof j.url !== 'string' || !/^https:\/\/github\.com\//.test(j.url)) throw new Error('the release points outside GitHub');
    if (j.sha256 != null && !/^[0-9a-f]{64}$/i.test(j.sha256)) throw new Error('the release checksum is malformed');
    return { version: j.version, versionCode: code, url: j.url, sha256: (j.sha256 || '').toLowerCase(), size: +j.size || 0, notes: j.notes || '', current: cur.name };
  }

  /* Android's update, one at a time: idle → found → downloading → ready (verified) → the installer */
  const A = { info: null, state: 'idle', progress: null, later: '', pendingInstall: false, dlg: null, task: null };
  const mb = n => n ? (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB' : '';
  async function androidCheck() {
    const U = plugin('SBUpdate'), cur = await U.version();
    let text;
    try { text = (await U.info({ url: ANDROID_INFO })).text; }
    catch (e) { if (e && e.code === 'NO_RELEASE') return null; throw e; }
    const info = readInfo(text, cur);
    if (info && (!A.info || A.info.versionCode !== info.versionCode)) { A.info = info; A.state = 'found'; A.progress = null; }
    return info;
  }
  /** download (or reuse the verified download) → resolves when it is ready; one download at a time */
  function androidDownload() {
    if (A.state === 'ready') return Promise.resolve();
    if (A.task) return A.task;
    const U = plugin('SBUpdate'), i = A.info;
    A.state = 'downloading'; A.progress = 0; paint();
    let sub = null;
    A.task = (async () => {
      try {
        sub = await U.addListener('progress', p => { A.progress = p.total ? p.loaded / p.total : null; paint(); });
        await U.download({ url: i.url, versionCode: i.versionCode, sha256: i.sha256, size: i.size });
        A.state = 'ready'; A.progress = 1;
      } catch (e) { A.state = 'found'; A.progress = null; throw e; }
      finally { A.task = null; if (sub) quiet(sub.remove()); paint(); }
    })();
    return A.task;
  }
  async function androidInstall() {
    try { await plugin('SBUpdate').install({ versionCode: A.info.versionCode }); A.pendingInstall = false; if (A.dlg) A.dlg.close(); }
    catch (e) {
      if (e && e.code === 'PERMISSION') { A.pendingInstall = true; toast('Allow “Install unknown apps” for StudioBindahh, then come back — the update continues by itself.'); }
      else if (e && (e.code === 'VERIFY' || e.code === 'MISSING')) { A.state = 'found'; paint(); toast('The update could not be checked, so it will be downloaded again: ' + (e.message || e), true); }
      else toast('Could not open the installer: ' + (e && e.message || e), true);
    }
  }
  /** the update dialog (one at a time): download with progress, or install a verified download */
  function androidOffer() {
    if (A.dlg || !A.info) return;
    const i = A.info, bar = h('div', { class: 'upd-bar' }, h('i')), msg = h('div', { class: 'small muted', style: { marginTop: '8px' } });
    const go = h('button', { class: 'btn primary' });
    A.paint = () => {
      const ready = A.state === 'ready', dl = A.state === 'downloading';
      bar.hidden = !dl && !ready; bar.firstChild.style.width = Math.round((ready ? 1 : A.progress || 0.03) * 100) + '%';
      msg.textContent = ready ? 'Downloaded and checked. Android will ask you to confirm the install.' : dl ? (A.progress == null ? 'Downloading…' : `Downloading… ${Math.round(A.progress * 100)}%`) : (i.size ? `Download size ${mb(i.size)}.` : '');
      go.textContent = ready ? 'Install now' : dl ? 'Downloading…' : 'Download & install'; go.disabled = dl;
    };
    go.onclick = async () => {
      if (A.state === 'ready') return androidInstall();
      try { await androidDownload(); await androidInstall(); } catch (e) { toast('Update failed: ' + (e && e.message || e), true); }
    };
    A.dlg = modal({ title: 'An update is ready', onClose: () => { A.dlg = null; A.paint = null; if (A.state !== 'downloading') A.later = String(i.versionCode); },
      body: h('div', {},
        h('p', { style: { marginTop: 0 } }, h('b', {}, `StudioBindahh ${i.version}`), ` is available — you have ${i.current || 'an older version'}.`),
        i.notes ? h('div', { class: 'small', style: { whiteSpace: 'pre-wrap', background: 'var(--surface2)', padding: '8px 10px', borderRadius: '3px', maxHeight: '30vh', overflow: 'auto' } }, i.notes) : null,
        h('p', { class: 'small muted', style: { marginBottom: 0 } }, 'Your projects stay on this tablet.'), bar, msg),
      buttons: [{ label: 'Later' }] });
    A.dlg.box.querySelector('.modal-f').append(go);
    A.paint();
  }
  const paint = () => { if (A.paint) A.paint(); };
  /** show the dialog when nothing else needs the screen (no other dialog, nothing live or presenting) */
  function offerWhenFree(manual) {
    if (manual || (!document.querySelector('body > .overlay, body > .present, body > .sbs') && !(Device._awake && Device._awake.size))) return androidOffer();
    setTimeout(() => offerWhenFree(false), 30e3);
  }
  /** at launch, on coming back, or from Settings: check, fetch on Wi-Fi, then offer */
  async function androidRun(manual) {
    const info = await androidCheck();
    if (!info) return false;
    if (!manual && A.later === String(info.versionCode)) return true;   // "Later" lasts until the app is next opened
    if (A.state !== 'ready' && !manual) {
      const net = await plugin('SBUpdate').network().catch(() => ({ online: true, metered: true }));
      if (net.online && !net.metered) { try { await androidDownload(); } catch (e) { /* offered below; downloading again from the dialog */ } }
    }
    offerWhenFree(manual);
    return true;
  }

  /* Windows: the Tauri updater checks the signature itself */
  async function windowsRun(manual) {
    const U = window.__TAURI__.updater; if (!U) throw new Error('The updater is not available in this build.');
    const u = await U.check(); if (!u) return false;
    const bar = h('div', { class: 'upd-bar', hidden: true }, h('i')), msg = h('div', { class: 'small muted', style: { marginTop: '8px' } });
    let busy = false;
    modal({ title: 'An update is ready', body: h('div', {},
      h('p', { style: { marginTop: 0 } }, h('b', {}, `StudioBindahh ${u.version}`), ` is available — you have ${u.currentVersion || 'an older version'}.`),
      u.body ? h('div', { class: 'small', style: { whiteSpace: 'pre-wrap', background: 'var(--surface2)', padding: '8px 10px', borderRadius: '3px', maxHeight: '30vh', overflow: 'auto' } }, u.body) : null,
      h('p', { class: 'small muted', style: { marginBottom: 0 } }, 'StudioBindahh closes, updates and opens again. Your projects stay on this PC.'), bar, msg),
    buttons: [{ label: 'Later' }, { label: 'Update now', primary: true, onClick: () => {
      if (busy) return false; busy = true; bar.hidden = false; msg.textContent = 'Downloading the update…';
      let total = 0, got = 0;
      u.downloadAndInstall(e => { if (e.event === 'Started') total = e.data.contentLength || 0; if (e.event === 'Progress') { got += e.data.chunkLength; if (total) bar.firstChild.style.width = Math.round(got / total * 100) + '%'; } })
        .then(() => { msg.textContent = 'Installing…'; return window.__TAURI__.process.relaunch(); })
        .catch(e => { busy = false; bar.hidden = true; msg.textContent = ''; toast('Update failed: ' + (e && e.message || e), true); });
      return false;
    } }] });
    return true;
  }

  /** "Check for updates" (manual = say so when there is nothing new, and offer at once) */
  async function checkNow(manual = true) {
    if (!kind()) return;
    try {
      localStorage.setItem(CHECKED, String(Date.now()));
      const found = kind() === 'android' ? await androidRun(manual) : await windowsRun(manual);
      if (!found && manual) toast(`You have the latest version (${await version()}).`);
    } catch (e) {
      if (!manual) return;   // a quiet check never interrupts
      const m = String(e && e.message || e);
      if (/valid release JSON|no release/i.test(m)) toast(`No update has been published yet — you have ${await version()}.`);
      else toast('Could not check for updates: ' + m, true);
    }
  }
  /** every launch (unless it checked minutes ago), and on coming back to the app after a while */
  function autoCheck() {
    if (!kind()) return;
    const last = () => +localStorage.getItem(CHECKED) || 0;
    if (Date.now() - last() > SOON) setTimeout(() => checkNow(false), 4000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (A.pendingInstall && A.state === 'ready') return androidInstall();   // back from allowing installs
      if (Date.now() - last() > AGAIN) checkNow(false);
    });
  }

  /** once at start-up, after Device.init */
  function init() {
    if (cap()) {
      quiet(plugin('SBUpdate').cleanup());   // downloads of versions that are now installed
      window.SBBack = back;
      trackNav(); addEventListener('hashchange', trackNav);
      bars();
      try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(bars, 0)); } catch (e) { }
      new MutationObserver(() => fullscreen(!!document.querySelector('body > .present'))).observe(document.body, { childList: true });
    }
    autoCheck();
  }
  return { kind, save, printPage, active: () => !!kind(), version, checkNow, autoCheck, init, keepAwake, fullscreen, bars, lanScan, scanQr, alertPermission, alert, RELEASES, _readInfo: readInfo };
})();
