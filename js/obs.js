'use strict';
/* ===================================================================
   OBS Studio — VIEW. The app's one connection to OBS (OBS), the OBS
   panel on every live desk, its settings dialog, and the hooks that
   let a desk follow OBS (ObsDesk): record / pause / wrap, chapters and
   timecodes on markers, camera cuts as scene switches, alerts.
   Rules: js/models/obs.model.js; the connection: js/viewmodels/obs.vm.js.
   =================================================================== */

const OBS = new ObsLink({ WS: typeof WebSocket !== 'undefined' ? WebSocket : null, storage: localStorage, hash: { sha256: SBC.sha256, b64: SBC.b64 }, page: { protocol: location.protocol } });

/* problems that matter wherever you are in the app */
OBS.on((k, d) => { if (k === 'note' && d.tone === 'crit') toast(d.msg, true); });
/* the tablet woke, the app came back to the front, or the Wi-Fi came back: check the link now
   rather than waiting for the next retry (a sleeping tablet's connection can be dead without knowing) */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') OBS.resume(); });
addEventListener('online', () => OBS.resume());

/* ---------- the program picture ----------
   OBS draws a snapshot of the program on request (GetSourceScreenshot). With a picture on screen the
   app asks about four times a second at 640 px; otherwise, while monitoring, once a second at 192 px
   — enough to tell black, flat, frozen and dropouts (ObsWatch). One snapshot at a time, never queued. */
const ObsFeed = {
  src: '', at: 0, _t: 0, _busy: false, _grid: null, _cv: null,
  /** the one <img> that shows the program, reused across redraws so it never flashes */
  node: (() => { const i = document.createElement('img'); i.className = 'obs-pgm'; i.alt = 'OBS program picture'; i.decoding = 'async'; return i; })(),
  get big() { return ObsFeed.node.isConnected && !document.hidden; },
  get wanted() { return OBS.ready && (ObsFeed.big || OBS.cfg.watch); },
  kick() { if (!ObsFeed._t && !ObsFeed._busy) ObsFeed._loop(); },
  async _loop() {
    ObsFeed._t = 0; if (!ObsFeed.wanted) { ObsFeed._grid = null; return; }
    ObsFeed._busy = true; const t0 = Date.now(), big = ObsFeed.big;
    try {
      const src = await OBS.snapshot(null, big ? 640 : 192, big ? 65 : 45);
      if (src) { ObsFeed.src = src; ObsFeed.at = Date.now(); if (ObsFeed.node.src !== src) ObsFeed.node.src = src; if (OBS.cfg.watch) await ObsFeed._measure(src); }
    } catch (e) { /* a snapshot that fails is just skipped */ }
    ObsFeed._busy = false;
    ObsFeed._t = setTimeout(() => ObsFeed._loop(), Math.max(60, (big ? 250 : 1000) - (Date.now() - t0)));
  },
  /** brightness, contrast and change, from a 64 × 36 copy */
  async _measure(src) {
    const img = new Image(); img.src = src; await img.decode();
    const c = ObsFeed._cv || (ObsFeed._cv = Object.assign(document.createElement('canvas'), { width: 64, height: 36 })), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, 64, 36);
    const m = ObsWatch.measure(g.getImageData(0, 0, 64, 36).data, ObsFeed._grid); ObsFeed._grid = m.grid;
    OBS.frame({ luma: m.luma, spread: m.spread, diff: m.diff });
  },
};
OBS.on(k => { if (k === 'state') ObsFeed.kick(); });
document.addEventListener('visibilitychange', () => ObsFeed.kick());

/* ---------- telling the person ----------
   Each new problem (worst ones: 'crit' and 'warn') is told once: a message on screen, a buzz, a
   beep if asked for, and a notification when the app is in the background. The same problem isn't
   told again for a minute after it clears, so a flickering one doesn't nag. */
const ObsAlarm = {
  _on: new Set(), _told: new Map(),
  list() {
    const base = OBS.alerts().map(([tone, msg]) => [tone, msg, 'obs:' + msg.replace(/\d+/g, '#')]);
    return OBS.ready ? base.concat(OBS.watchAlerts()) : base;
  },
  check() {
    const now = Date.now(), cur = new Set();
    for (const [tone, msg, key] of ObsAlarm.list()) {
      if (tone !== 'crit' && tone !== 'warn') continue;
      cur.add(key);
      if (ObsAlarm._on.has(key)) continue;
      ObsAlarm._on.add(key);
      if (now - (ObsAlarm._told.get(key) || 0) > 60000) { ObsAlarm._told.set(key, now); ObsAlarm.tell(tone, msg, key); }
    }
    for (const k of ObsAlarm._on) if (!cur.has(k)) { ObsAlarm._on.delete(k); ObsAlarm._told.set(k, now); }
  },
  tell(tone, msg, key) {
    if (!OBS.cfg.notify) return;
    /* the lost-connection and stream messages are already shown when they happen */
    if (!/^(Lost the connection|OBS lost the stream)/.test(msg)) toast('OBS: ' + msg, tone === 'crit');
    const bg = document.hidden, title = tone === 'crit' ? 'OBS problem' : 'OBS warning';
    if (!(typeof Native === 'object' && Native.alert(title, msg, { tag: key, notify: bg }))) {
      if (bg && typeof Notification !== 'undefined' && Notification.permission === 'granted') { try { new Notification(title, { body: msg, tag: key }); } catch (e) { } }
      if (navigator.vibrate) navigator.vibrate([180, 120, 180]);
    }
    if (OBS.cfg.sound) ObsAlarm.beep(tone === 'crit');
  },
  /** ask to show notifications (when alerts are switched on) */
  async permission() {
    if (typeof Native === 'object' && (await Native.alertPermission()) !== null) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) { } }
  },
  beep(urgent) {
    try {
      const A = ObsAlarm._ac || (ObsAlarm._ac = new (window.AudioContext || window.webkitAudioContext)()), t = A.currentTime;
      [0, urgent ? 0.22 : null].filter(x => x !== null).forEach(d => {
        const o = A.createOscillator(), g = A.createGain(); o.frequency.value = urgent ? 1046 : 784; o.connect(g); g.connect(A.destination);
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.18);
        o.start(t + d); o.stop(t + d + 0.2);
      });
    } catch (e) { }
  },
};
setInterval(ObsAlarm.check, 1000);

const ObsDesk = {
  /** marker kinds that become chapters in the recording */
  CHAPTERS: new Set(['segment', 'marker', 'custom', 'quote', 'tangent']),
  /** a desk opened: connect if this device is set up to */
  autoConnect() { if (OBS.cfg.auto && OBS.configured && ['off', 'error'].includes(OBS.S.status) && !OBS.blockedReason) OBS.connect(); },

  /* ---------- the desk follows OBS ---------- */
  /** the desk's Record / Pause → OBS ('recording' | 'paused') */
  follow(state) {
    if (!OBS.ready || !OBS.cfg.link) return;
    if (state === 'recording') OBS.S.rec.active ? OBS.resumeRecord() : OBS.startRecord();
    else if (state === 'paused') OBS.pauseRecord();
  },
  /** the desk wrapped: stop OBS recording */
  wrap() { if (OBS.ready && OBS.cfg.link) OBS.stopRecord(); },
  /** before wrapping: stop OBS and wait (up to 8 s) until it has saved the file → its path, or '' */
  stopAndWait() {
    if (!OBS.ready || !OBS.cfg.link || !OBS.S.rec.active) return Promise.resolve('');
    return new Promise(res => {
      let done = false; const fin = p => { if (done) return; done = true; off(); clearTimeout(t); res(p || ''); };
      const off = OBS.on((k, x) => { if (k === 'note' && x.kind === 'file') fin(x.path); else if (k === 'note' && x.kind === 'rec' && x.state === 'stopped') setTimeout(() => fin(''), 300); });
      const t = setTimeout(() => fin(''), 8000);
      OBS.stopRecord().then(ok => { if (!ok) fin(''); });
    });
  },
  /** new markers: stamp OBS's timecode on them and add chapters to the recording */
  markers(list) {
    if (!OBS.recording) return; const tc = OBS.tc;
    list.forEach(m => { m.obs = tc; if (OBS.cfg.chapters && ObsDesk.CHAPTERS.has(m.kind)) OBS.chapter(m.label.replace(/^Started: /, '')); });
  },
  /** the director cut to a camera: switch OBS to the scene of the same name */
  cam(c) { if (!OBS.ready || !OBS.cfg.scenes) return; const s = ObsModel.sceneFor(OBS.S.scenes, c.name); if (s && s !== OBS.S.scene) OBS.setScene(s); },
  /** OBS's alerts in the desk's format; appRecording: the desk's clock is running */
  alerts(appRecording) {
    const act = { obsRetry: ['Reconnect', () => OBS.connect()], obsRecord: ['Record in OBS', () => OBS.startRecord()], obsResume: ['Resume OBS', () => OBS.resumeRecord()] };
    const base = OBS.alerts({ appRecording: !!appRecording && OBS.cfg.link }).map(([tone, msg, a]) => {
      const un = a && a.startsWith('obsUnmute:') ? a.slice(10) : null, x = un ? ['Unmute', () => OBS.setMute(un, false)] : act[a];
      return [tone, msg, x ? { label: x[0], fn: x[1] } : null];
    });
    /* the feed monitor: picture and sound problems */
    const scene = OBS.W.v.scene;
    return base.concat(OBS.watchAlerts().map(([tone, msg, key]) => [tone, msg, key === 'v:frozen' && scene ? { label: 'It’s a still scene', fn: () => { OBS.setStill(scene, true); toast(`“${scene}” won’t be called frozen`); } } : null]));
  },
  /** what's worth writing in the desk's activity log */
  LOGGED: new Set(['rec', 'stream', 'file', 'exit', 'lost', 'back', 'connected', 'error']),

  /* ---------- live numbers, updated in place (no redraw) ---------- */
  tick() {
    const S = OBS.S, set = (id, t) => { const e = document.getElementById(id); if (e && e.textContent !== t) e.textContent = t; };
    set('obsRecTc', S.rec.active ? ObsModel.fmtTc(OBS.recMs()) : 'Not recording');
    set('obsStrTc', S.stream.active ? ObsModel.fmtTc(OBS.streamMs()) : 'Off air');
    set('obsTileV', S.rec.active ? ObsModel.fmtTc(OBS.recMs()) : ObsDesk.statusWord());
    set('obsStats', ObsDesk.statsText());
  },
  meters() {
    document.querySelectorAll('.obs-in[data-in]').forEach(row => {
      const i = OBS.S.inputs.find(x => x.name === row.dataset.in); if (!i) return;
      const pct = v => Math.max(0, Math.min(100, (v + 60) / 60 * 100)) + '%';
      row.querySelector('.obs-lv').style.width = pct(i.db); row.querySelector('.obs-pk').style.left = pct(i.peak);
      row.classList.toggle('clip', Date.now() - i.clipAt < 1500);
    });
  },
  statusWord() { return { off: 'Not connected', connecting: 'Connecting…', ready: 'Connected', lost: 'Reconnecting…', error: 'Not connected' }[OBS.S.status]; },
  statsText() {
    const st = OBS.S.stats, mins = ObsModel.diskMinutes(OBS.S);
    return [`CPU ${Math.round(st.cpu)}%`, `${st.fps || 0} fps`, `dropped ${st.outputPct}%`, st.renderPct ? `lagged ${st.renderPct}%` : null, `disk ${ObsModel.fmtDisk(st.disk)}${mins != null ? ` (~${mins >= 120 ? Math.round(mins / 60) + ' h' : mins + ' min'})` : ''}`].filter(Boolean).join(' · ');
  },
  /** a header tile for a desk */
  tile(onClick) {
    const S = OBS.S, rec = S.rec.active;
    if (S.status === 'off' && !OBS.configured) return null;
    const tone = S.status === 'lost' || S.stream.reconnecting ? 'bad' : rec && !S.rec.paused ? 'bad' : S.status === 'ready' ? 'good' : 'muted';
    const sub = rec ? (S.rec.paused ? 'paused' : S.stream.active ? 'recording · live' : 'recording') : S.stream.active ? 'streaming' : S.status === 'ready' ? S.scene : S.error ? 'see the OBS panel' : '';
    return h('div', Object.assign({ class: `ld-tile obs-tile t-${tone}${rec && !S.rec.paused ? ' rec' : ''}${onClick ? ' go' : ''}`, 'data-key': 'obs-tile', title: onClick ? 'OBS: picture, recording, scenes and sound' : null }, onClick ? ldGo(onClick) : {}), h('span', { class: 'ld-l' }, 'OBS'),
      h('b', { class: 'ld-v mono', id: 'obsTileV' }, rec ? ObsModel.fmtTc(OBS.recMs()) : ObsDesk.statusWord()), sub ? h('span', { class: 'ld-s' }, sub) : null);
  },

  /**
   * Hook a desk up: redraw on changes, update numbers in place, and pass what happens in OBS to the desk.
   * d = { redraw(), log(msg, tone) (activity log), onRec(state) (OBS started / paused / resumed / stopped),
   *       onScene(name), onFile(path) } → cleanup
   */
  attach(d) {
    ObsDesk.autoConnect();
    return OBS.on((k, x) => {
      if (k === 'state') return d.redraw();
      if (k === 'tick') return ObsDesk.tick();
      if (k === 'meters') return ObsDesk.meters();
      if (k !== 'note') return;
      if (x.kind === 'rec' && d.onRec) d.onRec(x.state);
      if (x.kind === 'scene' && d.onScene) d.onScene(x.scene);
      if (x.kind === 'file' && d.onFile) d.onFile(x.path);
      if (ObsDesk.LOGGED.has(x.kind) && x.kind !== 'file' && d.log) d.log(x.msg, x.tone);
    });
  },

  /* ---------- the settings dialog ---------- */
  settings() {
    const c = OBS.cfg;
    const url = h('input', { class: 'inp', value: c.url, placeholder: ObsModel.DEFAULT_URL, spellcheck: false });
    const pw = h('input', { class: 'inp', type: 'password', value: c.password, placeholder: 'From Show Connect Info in OBS', autocomplete: 'off' });
    const box = (k, label, hint) => h('label', { class: 'ld-check obs-opt' }, h('input', { type: 'checkbox', checked: !!c[k], 'data-k': k }), h('span', {}, h('b', {}, label), hint ? h('span', { class: 'small muted' }, hint) : null));
    const opts = h('div', { class: 'obs-opts' },
      box('remember', 'Remember the password on this device', 'Kept only in this browser or app, never in a project or a backup.'),
      box('auto', 'Connect when a live desk opens'),
      box('link', 'Record, pause and wrap together', 'The desk’s Record / Pause / Wrap drive OBS, and OBS’s own buttons move the desk’s clock.'),
      box('chapters', 'Chapters in the recording', 'Segments and markers become chapters (OBS 30.2 or later, recording to Hybrid MP4). Markers always get the OBS timecode.'),
      box('scenes', 'Switch scenes with the cameras', 'Cutting to a camera on the desk switches OBS to the scene of the same name, and cuts made in OBS are logged as camera switches.'),
      h('div', { class: 'obs-opt-h' }, 'Monitoring'),
      box('watch', 'Watch the picture and sound', 'Flags a black, frozen or flat picture, dropouts, low frame rate, no sound, quiet mics and sound that cuts out — while recording or streaming.'),
      box('notify', 'Alert this device', 'A buzz and a message on screen; a notification when the app is in the background.'),
      box('sound', 'Beep on alerts'),
      (c.still || []).length ? h('div', { class: 'small muted' }, 'Still scenes (never called frozen): ', c.still.map(n => h('button', { class: 'chip', type: 'button', title: 'Watch this scene for freezes again', onclick: e => { OBS.setStill(n, false); e.currentTarget.remove(); } }, n, ' ×'))) : null);
    /* asking for notifications when they're switched on, while the person is here to answer */
    const nb = opts.querySelector('input[data-k="notify"]');
    nb.addEventListener('change', () => { if (nb.checked) ObsAlarm.permission(); });
    const warn = h('p', { class: 'ld-warn small', style: { display: 'none' } });
    const check = () => { const u = ObsModel.normUrl(url.value), b = u && ObsModel.blocked(u, location.protocol); warn.style.display = !u || b ? '' : 'none'; warn.textContent = !u ? 'That address doesn’t look right — e.g. ws://localhost:4455 or ws://192.168.1.20:4455.' : b ? 'This page is served over https, so the browser won’t let it reach OBS on another computer. Use the StudioBindahh app, or OBS on this computer.' : ''; };
    /* OBS's connect link (obsws://address:port/password), pasted or scanned, fills both fields */
    const takeLink = text => { const r = ObsModel.parseConnect(text); if (!r) return false; url.value = r.url; pw.value = r.password; check(); return true; };
    url.addEventListener('input', () => { if (/^obsws:/i.test(url.value.trim())) takeLink(url.value); check(); }); check();
    /* Find OBS: the app lists the computers on this Wi-Fi with OBS's port open, then asks each for OBS's hello */
    const canFind = typeof Native === 'object' && Native.kind() === 'android';
    const found = h('div', { class: 'obs-found', 'aria-live': 'polite' });
    const pick = (p, btn) => {
      url.value = p.url; check();
      found.querySelectorAll('.btn').forEach(b => b.classList.toggle('primary', b === btn));
      if (p.password && !pw.value) pw.focus();
    };
    const find = async () => {
      const port = +(ObsModel.normUrl(url.value) || ObsModel.DEFAULT_URL).split(':').pop() || 4455;
      findBtn.disabled = true; found.replaceChildren(h('p', { class: 'small muted' }, 'Searching this Wi-Fi for OBS…'));
      try {
        const r = await Native.lanScan(port);
        if (!r || r.error) return found.replaceChildren(h('p', { class: 'ld-warn small' }, (r && r.error) || 'Couldn’t search this network.'));
        const hits = (await Promise.all(r.hosts.map(x => ObsLink.probe(WebSocket, `ws://${x.ip}:${port}`).then(p => p && Object.assign(p, x))))).filter(Boolean);
        if (!hits.length) return found.replaceChildren(h('p', { class: 'ld-warn small' }, `No OBS found on this Wi-Fi (this tablet is ${r.ip}). Check that OBS is open with the WebSocket server enabled, that the computer is on the same Wi-Fi, and that its firewall allows OBS on private networks.`));
        found.replaceChildren(h('div', { class: 'obs-hits' }, hits.map(p => {
          const b = h('button', { class: 'btn sm', type: 'button', onclick: () => pick(p, b) }, icon('monitor', 13), h('span', {}, p.name ? `${p.name.replace(/\.(local|lan|home)$/i, '')} · ${p.ip}` : p.ip), p.password ? h('span', { class: 'small muted' }, 'password') : null);
          return b;
        })));
        if (hits.length === 1) pick(hits[0], found.querySelector('.btn'));
      } finally { findBtn.disabled = false; }
    };
    const findBtn = h('button', { class: 'btn sm', type: 'button', onclick: find }, icon('search', 13), 'Find OBS');
    const scan = async () => {
      try {
        const t = await Native.scanQr(); if (!t) return;
        if (takeLink(t)) { found.replaceChildren(h('p', { class: 'small', style: { color: 'var(--t-good, #1e8e54)' } }, `Got it — ${ObsModel.hostOf(url.value)}${pw.value ? ', with the password' : ''}. Tap Save & connect.`)); }
        else found.replaceChildren(h('p', { class: 'ld-warn small' }, 'That isn’t OBS’s connect code. In OBS: Tools → WebSocket Server Settings → Show Connect Info, and scan the QR code there.'));
      } catch (e) { found.replaceChildren(h('p', { class: 'ld-warn small' }, e.message || 'Couldn’t open the scanner.')); }
    };
    const scanBtn = h('button', { class: 'btn sm primary', type: 'button', onclick: scan }, icon('camera', 13), 'Scan OBS’s QR code');
    const save = () => { const patch = { url: url.value || ObsModel.DEFAULT_URL, password: pw.value }; opts.querySelectorAll('input[data-k]').forEach(i => { patch[i.dataset.k] = i.checked; }); OBS.setCfg(patch); };
    modal({ title: 'Connect to OBS Studio', body: h('div', { class: 'obs-set' },
      h('ol', { class: 'small muted obs-steps' }, h('li', {}, 'In OBS (28 or later): ', h('b', {}, 'Tools → WebSocket Server Settings'), ', tick ', h('b', {}, 'Enable WebSocket server'), '.'),
        h('li', {}, 'Click ', h('b', {}, 'Show Connect Info'), canFind ? ' and scan its QR code below — or copy the address and password. ' : ' for the address and password (or paste its “obsws://” link into Address). ', 'On the same computer the address is ', h('code', {}, 'ws://localhost:4455'), '.'),
        h('li', {}, 'From a tablet on the same Wi-Fi, use the OBS computer’s network address', canFind ? ' — or tap Find OBS below' : '', '. On Windows, allow OBS through the firewall when it asks (tick ', h('b', {}, 'Private networks'), '), and set the Wi-Fi to a ', h('b', {}, 'Private'), ' network.')),
      h('div', { class: 'field' }, h('label', { class: 'lbl' }, 'Address'), url), warn,
      canFind ? h('div', { class: 'obs-find' }, h('div', { class: 'row' }, scanBtn, findBtn, h('span', { class: 'small muted' }, 'Scan the code from Show Connect Info, or search this Wi-Fi.')), found) : null,
      h('div', { class: 'field' }, h('label', { class: 'lbl' }, 'Password'), pw), opts),
      buttons: [OBS.S.status === 'ready' || OBS.S.status === 'lost' ? { label: 'Disconnect', onClick: () => { OBS.disconnect(); } } : null, { label: 'Save', onClick: save },
        { label: 'Save & connect', primary: true, onClick: () => { save(); if (!ObsModel.normUrl(url.value)) return false; OBS.connect().then(ok => toast(ok ? 'Connected to OBS' : OBS.S.error || 'Couldn’t connect to OBS', !ok)); } }].filter(Boolean) });
  },
};

/**
 * OBS's controls, connected or not: the program picture, recording and streaming with their
 * buttons, scenes, audio with live meters and mute, performance, and the files OBS saved.
 * Shared by the live desk's OBS panel and the OBS remote (#/obs). o = { remote, picture (show it) }
 */
function obsControls(o = {}) {
  const S = OBS.S, st = S.status, rec = S.rec, ready = st === 'ready';
  const confirmStream = async on => { if (await confirmBox(on ? 'Go live? OBS starts streaming to the service set in its Settings → Stream.' : 'End the stream? Viewers will see it end.', on ? 'Go live' : 'End stream', on ? 'Start streaming' : 'Stop streaming')) on ? OBS.startStream() : OBS.stopStream(); };
  if (!ready) return [
    h('p', { class: 'ld-empty' }, st === 'connecting' ? `Connecting to ${OBS.cfg.url}…` : st === 'lost' ? 'The connection dropped. Trying again… (OBS keeps recording on its own.)' : 'Watch and control OBS Studio — on this computer or another one on the same Wi-Fi: the live picture, recording, streaming, scenes and mics, with alerts when something goes wrong.'),
    S.error ? h('p', { class: 'ld-warn small' }, S.error) : null,
    h('div', { class: 'ld-row' }, st === 'connecting' ? null : h('button', { class: 'btn sm primary', onclick: () => OBS.configured ? OBS.connect() : ObsDesk.settings() }, icon('broadcast', 13), st === 'lost' ? 'Reconnect now' : 'Connect'),
      h('button', { class: 'btn sm ghost', onclick: () => ObsDesk.settings() }, icon('settings', 13), 'Settings'), st === 'lost' || st === 'connecting' ? h('button', { class: 'btn sm ghost', onclick: () => OBS.disconnect() }, 'Stop') : null)];
  const aud = OBS.audio, still = (OBS.cfg.still || []).includes(S.scene), probs = OBS.watchAlerts().filter(a => a[2].startsWith('v:'));
  const onAir = rec.active && !rec.paused ? 'rec' : S.stream.active ? 'live' : '';
  const view = o.picture ? h('figure', { class: 'obs-view' + (probs.some(a => a[0] === 'crit') ? ' bad' : probs.length ? ' warn' : ''), 'data-key': 'obs-view' },
    ObsFeed.node,
    h('figcaption', { class: 'obs-cap' },
      h('span', { class: 'obs-tag' + (onAir ? ' on' : '') }, onAir === 'rec' ? 'REC' : onAir === 'live' ? 'LIVE' : 'PROGRAM'), h('b', { class: 'clip' }, S.scene || '—'), h('span', { class: 'grow' }),
      OBS.cfg.watch ? h('span', { class: 'obs-watch' + (probs.length ? ' bad' : ''), title: probs.length ? probs.map(a => a[1]).join('\n') : 'Watching the picture for black, frozen and flat frames' }, icon(probs.length ? 'alert' : 'check', 12), probs.length ? 'Check picture' : 'Picture OK') : null,
      S.scene ? h('button', { class: 'obs-still' + (still ? ' on' : ''), title: still ? 'This scene is meant to be still (never called frozen). Tap to watch it again.' : 'Mark this scene as meant to be still (slides, a logo) so it isn’t called frozen', 'aria-pressed': String(still), onclick: () => OBS.setStill(S.scene, !still) }, still ? 'Still scene' : 'Still?') : null)) : null;
  const outs = h('div', { class: 'obs-outs' },
    h('div', { class: 'obs-out' + (rec.active ? rec.paused ? ' paused' : ' on' : '') }, h('i', { class: 'obs-dot' }), h('span', { class: 'ld-l' }, 'Record'), h('b', { class: 'mono', id: 'obsRecTc' }, rec.active ? ObsModel.fmtTc(OBS.recMs()) : 'Not recording'),
      h('span', { class: 'grow' }),
      rec.active ? h('button', { class: 'btn sm', title: rec.paused ? 'Resume recording in OBS' : 'Pause recording in OBS', 'aria-label': rec.paused ? 'Resume recording' : 'Pause recording', onclick: () => rec.paused ? OBS.resumeRecord() : OBS.pauseRecord() }, icon(rec.paused ? 'play' : 'pause', 12)) : null,
      h('button', { class: 'btn sm' + (rec.active ? ' danger' : ' primary'), onclick: async () => { if (rec.active && !(await confirmBox('Stop recording in OBS? It saves the file.', 'Stop recording', 'Stop OBS recording'))) return; rec.active ? OBS.stopRecord() : OBS.startRecord(); } }, rec.active ? 'Stop' : 'Record')),
    h('div', { class: 'obs-out' + (S.stream.active ? S.stream.reconnecting ? ' paused' : ' on live' : '') }, h('i', { class: 'obs-dot' }), h('span', { class: 'ld-l' }, 'Stream'), h('b', { class: 'mono', id: 'obsStrTc' }, S.stream.active ? ObsModel.fmtTc(OBS.streamMs()) : 'Off air'),
      h('span', { class: 'grow' }), h('button', { class: 'btn sm' + (S.stream.active ? ' danger' : ''), onclick: () => confirmStream(!S.stream.active) }, S.stream.active ? 'End' : 'Go live')));
  const scenes = S.scenes.length ? [h('div', { class: 'ld-ctx-l' }, 'Scenes'), h('div', { class: 'obs-scenes' }, S.scenes.map(n => h('button', { class: 'btn sm' + (n === S.scene ? ' primary' : ''), title: n === S.scene ? 'On program now' : 'Switch OBS to this scene', 'aria-pressed': String(n === S.scene), onclick: () => OBS.setScene(n) }, n)))] : null;
  const audio = aud.length ? [h('div', { class: 'ld-ctx-l' }, 'Audio'), h('div', { class: 'obs-aud' }, aud.map(i => h('div', { class: 'obs-in' + (i.muted ? ' muted' : ''), 'data-in': i.name, 'data-key': 'in:' + i.name },
    h('button', { class: 'icon-btn' + (i.muted ? ' danger' : ''), title: i.muted ? `Unmute ${i.name}` : `Mute ${i.name}`, 'aria-label': i.muted ? `Unmute ${i.name}` : `Mute ${i.name}`, onclick: () => OBS.setMute(i.name, !i.muted) }, icon(i.muted ? 'micoff' : 'mic', 15)),
    h('span', { class: 'obs-n', title: i.name }, i.name), h('div', { class: 'obs-m' }, h('i', { class: 'obs-lv' }), h('i', { class: 'obs-pk' })))))] : null;
  const stats = h('div', { class: 'ld-meta obs-stats', id: 'obsStats' }, ObsDesk.statsText());
  const files = S.files.length ? [h('div', { class: 'ld-ctx-l' }, 'Saved by OBS'), S.files.slice(0, 3).map(f => h('div', { class: 'obs-file' }, h('span', { class: 'mono small', title: f.path }, f.path.split(/[\\/]/).pop()), h('span', { class: 'grow' }), ibtn('copy', 'Copy the file path', () => { navigator.clipboard.writeText(f.path); toast('Path copied'); })))] : null;
  if (o.remote) return h('div', { class: 'obsr-grid' }, h('div', { class: 'obsr-a' }, view, scenes), h('div', { class: 'obsr-b' }, outs, audio, stats, files));
  return [view, outs, scenes, audio, stats, files,
    h('div', { class: 'ld-row obs-foot' }, h('span', { class: 'ld-meta' }, `OBS ${(S.version && S.version.obs) || ''} · ${OBS.cfg.url.replace(/^wss?:\/\//, '')}${OBS.cfg.link ? ' · follows the desk' : ''}`), h('span', { class: 'grow' }),
      h('button', { class: 'btn sm ghost', onclick: () => ObsDesk.settings() }, icon('settings', 13), 'Settings'))];
}

/** The OBS panel on a live desk. cx: the desk's shared-panel context (key, redraw). */
function ldObs(cx) {
  const S = OBS.S, st = S.status, rec = S.rec, ready = st === 'ready';
  const tone = st === 'lost' || S.stream.reconnecting ? 'bad' : rec.active && !rec.paused ? 'bad' : ready ? 'good' : st === 'error' ? 'warn' : '';
  const hint = ready ? (rec.active ? `${rec.paused ? 'paused' : 'recording'} · ${S.scene}` : S.stream.active ? `live · ${S.scene}` : S.scene || 'connected') : ObsDesk.statusWord().toLowerCase();
  const picKey = cx.key + ':obs:pic', pic = LD.open(picKey, true);
  const tools = ready ? [h('button', { class: 'btn sm ghost', 'aria-pressed': String(pic), title: pic ? 'Hide the live picture' : 'Show OBS’s live picture', onclick: () => { LD.setOpen(picKey, !pic); cx.redraw(); } }, icon('monitor', 13), pic ? 'Hide picture' : 'Picture')] : null;
  const panel = ldPanel(cx.key + ':obs', { title: 'OBS Studio', ico: 'broadcast', tone, open: ready || st === 'lost', hint, tools, count: rec.active ? (rec.paused ? 'II' : 'REC') : S.stream.active ? 'LIVE' : '', body: () => obsControls({ picture: pic }) }, cx.redraw);
  requestAnimationFrame(() => { ObsDesk.meters(); ObsFeed.kick(); });
  return panel;
}

/**
 * The OBS remote (#/obs): OBS's controls on their own page, sized for a tablet's touch, so a tablet
 * on the same Wi-Fi works as a control surface for OBS on a PC without opening a project or a desk.
 * Keeps the screen on while it is open.
 */
function renderObsRemote() {
  const app = $('#app'); app.innerHTML = ''; app.style.display = 'block'; app.style.overflow = 'auto';
  const head = h('div', { class: 'obsr-head' }), body = h('div', { class: 'obsr-body' });
  const draw = () => {
    const S = OBS.S, st = S.status, rec = S.rec;
    const tone = st === 'lost' || S.stream.reconnecting ? 'bad' : rec.active && !rec.paused ? 'rec' : st === 'ready' ? 'good' : st === 'error' ? 'warn' : '';
    morph(head, [
      h('span', { class: 'obsr-dot t-' + (tone || 'muted') }),
      h('div', { class: 'obsr-who' }, h('b', {}, ObsDesk.statusWord()), h('span', { class: 'small muted' }, OBS.configured || st !== 'off' ? `${(S.version && S.version.obs) ? 'OBS ' + S.version.obs + ' · ' : ''}${OBS.cfg.url.replace(/^wss?:\/\//, '')}` : 'Not set up yet')),
      h('span', { class: 'grow' }),
      st === 'ready' || st === 'lost' ? h('button', { class: 'btn sm ghost', onclick: () => OBS.disconnect() }, 'Disconnect') : null,
      h('button', { class: 'btn sm', onclick: () => ObsDesk.settings() }, icon('settings', 14), 'Connection')]);
    morph(body, [ldAlerts(ObsDesk.alerts(false), draw), obsControls({ remote: true, picture: true })]);
    ObsDesk.meters(); ObsFeed.kick();
  };
  app.append(h('div', { class: 'home-top' }, h('a', { class: 'logo', href: '#/', style: { padding: 0 } }, h('span', { class: 'mark' }, icon('film', 18)), 'StudioBindahh'), h('span', { class: 'grow' }), h('a', { class: 'btn sm', href: '#/' }, icon('home', 15), 'All projects'), themeBtn()),
    h('div', { class: 'page obsr' }, h('div', { class: 'page-h' }, h('div', {}, h('h2', {}, 'OBS remote'), h('div', { class: 'muted small', style: { marginTop: '3px' } }, 'Run OBS Studio from here — on this computer, or on a PC on the same Wi-Fi: the live picture, recording, streaming, scenes and mics, with alerts when the picture or sound goes wrong.'))),
      head, body));
  draw();
  const off = OBS.on(k => { if (k === 'state') draw(); else if (k === 'tick') ObsDesk.tick(); else if (k === 'meters') ObsDesk.meters(); });
  if (OBS.configured && ['off', 'error'].includes(OBS.S.status) && !OBS.blockedReason && !OBS._manual) OBS.connect();
  else if (!OBS.configured) ObsDesk.settings();
  if (OBS.cfg.notify) ObsAlarm.permission();
  Device.awake('obs', true);
  Router.cleanup = () => { off(); Device.awake('obs', false); };
}
