'use strict';
/* ===================================================================
   Native shells — the same app running as a Windows program (Tauri)
   or an Android app (Capacitor) instead of in a browser. See native/.
   In a browser every check here is false and nothing changes.
   - saving a file: a real "Save as…" dialog (Windows) or the share
     sheet — Drive, Files, email… (Android), where a browser downloads
   - printing: the Android print service (Windows prints as a browser does)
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
  return { kind, save, printPage, active: () => !!kind() };
})();
