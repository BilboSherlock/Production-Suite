'use strict';
/* ===================================================================
   OBS Studio — the connection (ObsLink). Talks obs-websocket 5 to OBS:
   connects and signs in, keeps the state (ObsModel) up to date from
   OBS's events and a reading every two seconds, reconnects when the
   link drops, and sends commands (record, stream, scenes, mute,
   chapters). No DOM: the socket, storage and timers are passed in, so
   tests drive it with fakes. The app's one connection is OBS (js/obs.js).

   Settings stay on this device (storage key 'sb-obs'), never in a
   project: { url, password (only when remember), remember, auto, link,
   chapters, scenes }.

   Listeners: on(fn) → fn(kind, data), kind:
     'state'   something the panel shows changed — redraw
     'tick'    a new reading (timecodes, performance) — update numbers in place
     'meters'  audio levels (about 20 a second) — update the meters in place
     'note'    something happened worth logging: { kind, msg, tone, state, path, scene }
   =================================================================== */

class ObsLink {
  /**
   * deps: WS (the WebSocket class), storage ({ getItem, setItem }), hash ({ sha256, b64 }),
   * now(), timers ({ setTimeout, clearTimeout, setInterval, clearInterval }), page ({ protocol })
   */
  constructor(deps = {}) {
    this._d = Object.assign({ now: () => Date.now(), timers: { setTimeout: (f, t) => setTimeout(f, t), clearTimeout: t => clearTimeout(t), setInterval: (f, t) => setInterval(f, t), clearInterval: t => clearInterval(t) }, page: { protocol: 'http:' } }, deps);
    this.S = ObsModel.blank(); this.W = ObsWatch.blank();   // W: the feed monitor (js/models/obswatch.model.js)
    this._subs = new Set(); this._pending = new Map(); this._seq = 0; this._ws = null; this._poll = 0; this._retry = 0; this._tries = 0; this._manual = false; this._shape = ''; this._miss = 0;
    this.cfg = this._load();
  }

  /* ---------- settings (this device only) ---------- */
  /** watch: monitor the picture and sound; notify: tell this device (vibrate, and a notification when the app is in the background);
      sound: beep too; still: scenes that are meant to be still (never called frozen) */
  static get DEFAULTS() { return { url: ObsModel.DEFAULT_URL, password: '', remember: false, auto: true, link: true, chapters: true, scenes: true, watch: true, notify: true, sound: false, still: [] }; }
  _load() { try { return Object.assign(ObsLink.DEFAULTS, JSON.parse(this._d.storage.getItem('sb-obs') || '{}')); } catch (e) { return ObsLink.DEFAULTS; } }
  /** save settings; the password is kept only when "remember" is on, otherwise just for this visit */
  setCfg(patch) {
    Object.assign(this.cfg, patch); if ('url' in patch) this.cfg.url = ObsModel.normUrl(this.cfg.url) || this.cfg.url;
    const save = Object.assign({}, this.cfg); if (!save.remember) save.password = '';
    try { this._d.storage.setItem('sb-obs', JSON.stringify(save)); } catch (e) { }
    this._emit('state');
  }
  /** set up before (an address was saved, or the user connected once) */
  get configured() { try { return !!this._d.storage.getItem('sb-obs'); } catch (e) { return false; } }

  /* ---------- listeners ---------- */
  on(fn) { this._subs.add(fn); return () => this._subs.delete(fn); }
  _emit(kind, data) { this._subs.forEach(f => { try { f(kind, data); } catch (e) { console.error(e); } }); }
  _changed() { const al = [...this.alerts(), ...this.watchAlerts().map(a => [a[0], a[2]])]; const s = ObsModel.shape(this.S, al); if (s !== this._shape) { this._shape = s; this._emit('state'); } else this._emit('tick'); }

  /* ---------- what the desk reads ---------- */
  get ready() { return this.S.status === 'ready'; }
  get recording() { return this.ready && this.S.rec.active; }
  recMs() { return ObsModel.recMs(this.S, this._d.now()); }
  streamMs() { return ObsModel.streamMs(this.S, this._d.now()); }
  /** the recording's timecode now ('H:MM:SS'), or '' when OBS isn't recording */
  get tc() { return this.recording ? ObsModel.fmtTc(this.recMs()) : ''; }
  alerts(o) { return ObsModel.alerts(this.S, this._d.now(), o); }
  get audio() { return ObsModel.audio(this.S); }
  /** why it can't connect from this page, or '' */
  get blockedReason() { return ObsModel.blocked(ObsModel.normUrl(this.cfg.url), this._d.page.protocol) ? 'This page is served over https, so the browser won’t let it reach OBS on another computer. Use the StudioBindahh app, open this page from the same computer as OBS, or run OBS on this one.' : ''; }

  /* ---------- connecting ---------- */
  /** connect (or reconnect) → resolves true once OBS has accepted us, false if it couldn't */
  connect(password) {
    if (password != null) this.cfg.password = password;
    const url = ObsModel.normUrl(this.cfg.url);
    this._close(false); this._manual = false;
    if (!url) return Promise.resolve(this._fail('That address doesn’t look right. It is usually ws://localhost:4455, or ws://<the OBS computer’s address>:4455.'));
    const why = this.blockedReason; if (why) return Promise.resolve(this._fail(why));
    ObsModel.reset(this.S); this.S.status = 'connecting'; this._emit('state');
    return new Promise(res => {
      let ws, opened = false;
      try { ws = new this._d.WS(url); } catch (e) { return res(this._fail('Couldn’t open a connection to ' + url)); }
      this._ws = ws; this._done = res;
      ws.onopen = () => { opened = true; };
      ws.onmessage = e => { if (ws === this._ws) this._message(e.data); };
      ws.onerror = () => { };
      ws.onclose = e => { if (ws !== this._ws) return; this._closed(e && e.code, opened); };
    });
  }
  /**
   * Is OBS at this address? Opens a connection, reads OBS's Hello and closes again, without signing in.
   * → { url, password (OBS wants one), ws (its obs-websocket version) }, or null within ms.
   */
  static probe(WS, url, ms = 2500) {
    return new Promise(res => {
      let ws, done = false;
      const fin = v => { if (done) return; done = true; clearTimeout(t); if (ws) { ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(1000); } catch (e) { } } res(v); };
      const t = setTimeout(() => fin(null), ms);
      try { ws = new WS(url); } catch (e) { return fin(null); }
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return fin(null); } fin(m && m.op === ObsModel.OP.HELLO ? { url, password: !!(m.d && m.d.authentication), ws: (m.d && m.d.obsWebSocketVersion) || '' } : null); };
      ws.onerror = ws.onclose = () => fin(null);
    });
  }
  /** disconnect on purpose: no reconnecting */
  disconnect() { this._manual = true; this._close(true); this.S.status = 'off'; this.S.error = ''; this._emit('state'); }
  _close(clear) {
    const T = this._d.timers; T.clearInterval(this._poll); T.clearTimeout(this._retry); this._poll = 0; this._retry = 0;
    const ws = this._ws; this._ws = null;
    if (ws) { ws.onclose = ws.onmessage = ws.onopen = ws.onerror = null; try { ws.close(1000); } catch (e) { } }
    this._pending.forEach(p => p.reject(new Error('Disconnected from OBS'))); this._pending.clear();
    if (clear) this._finish(false);
  }
  _finish(ok) { const f = this._done; this._done = null; if (f) f(ok); return ok; }
  _fail(msg) { this.S.status = 'error'; this.S.error = msg; this._emit('state'); return this._finish(false); }
  _closed(code, opened) {
    const wasReady = this.S.status === 'ready', T = this._d.timers;
    T.clearInterval(this._poll); this._poll = 0; this._ws = null;
    this._pending.forEach(p => p.reject(new Error('Disconnected from OBS'))); this._pending.clear();
    if (ObsModel.CLOSE[code] && code !== 4011) return this._fail(ObsModel.CLOSE[code]);
    if (this._manual) return;
    if (wasReady) {
      const rec = this.S.rec.active; this.S.status = 'lost';
      this._emit('note', { kind: 'lost', tone: 'crit', msg: rec ? 'Lost the connection to OBS while it was recording — reconnecting (OBS keeps recording)' : 'Lost the connection to OBS — reconnecting' });
      this._emit('state'); this._tries = 0; this._reconnect(); return;
    }
    if (this.S.status === 'lost') return this._reconnect();
    this._fail(opened ? 'OBS closed the connection.' : 'Couldn’t reach OBS. Is OBS open, with Tools → WebSocket Server Settings → “Enable WebSocket server” ticked, and is the address right?');
  }
  /** try again: 2 s, 4 s, 8 s… up to 30 s apart, while the link is meant to be up (now: straight away) */
  _reconnect(now) {
    const T = this._d.timers, wait = now ? 0 : Math.min(30000, 2000 * 2 ** Math.min(4, this._tries++));
    this._retry = T.setTimeout(() => {
      this._retry = 0; if (this._manual) return;
      const url = ObsModel.normUrl(this.cfg.url); let ws;
      try { ws = new this._d.WS(url); } catch (e) { return this._reconnect(); }
      this._ws = ws;
      ws.onmessage = e => { if (ws === this._ws) this._message(e.data); };
      ws.onerror = () => { };
      ws.onclose = e => { if (ws !== this._ws) return; this._closed(e && e.code, false); };
    }, wait);
  }

  /** the link went quiet (OBS's computer slept, the Wi-Fi dropped): treat it as lost and reconnect */
  _drop() {
    const ws = this._ws; if (!ws || this.S.status !== 'ready') return;
    ws.onclose = ws.onmessage = ws.onopen = ws.onerror = null; try { ws.close(); } catch (e) { }
    this._closed(1006, true);
  }
  /**
   * The device woke up or the app came back to the front. A link that was reconnecting tries again
   * now instead of waiting out its back-off; one that says it's connected is checked, since a
   * sleeping tablet's connection can be dead without knowing it.
   */
  resume() {
    if (this._manual) return;
    const T = this._d.timers, st = this.S.status;
    if (st === 'lost') {
      T.clearTimeout(this._retry); this._retry = 0; this._tries = 0;
      const w = this._ws; this._ws = null; if (w) { w.onclose = w.onmessage = w.onopen = w.onerror = null; try { w.close(); } catch (e) { } }
      this._reconnect(true);
    } else if (st === 'ready') {
      const ws = this._ws; let ok = false;
      const t = T.setTimeout(() => { if (!ok && ws === this._ws) this._drop(); }, 4000);
      this.call('GetVersion').then(() => { ok = true; T.clearTimeout(t); }, () => { });
    }
  }

  /* ---------- messages ---------- */
  _send(msg) { if (this._ws) this._ws.send(JSON.stringify(msg)); }
  _message(raw) {
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    const d = m.d || {}, O = ObsModel.OP;
    if (m.op === O.HELLO) {
      const id = ObsModel.identify(d, this.cfg.password, this._d.hash);
      if (!id) { this._manual = true; this._close(false); return this._fail('OBS wants a password. Find it under Tools → WebSocket Server Settings → Show Connect Info.'); }
      this.S.version = { obs: '', ws: d.obsWebSocketVersion || '' };
      this._send(id);
    } else if (m.op === O.IDENTIFIED) this._ready();
    else if (m.op === O.EVENT) this._event(d.eventType, d.eventData);
    else if (m.op === O.RESPONSE) {
      const p = this._pending.get(d.requestId); if (!p) return; this._pending.delete(d.requestId);
      const st = d.requestStatus || {};
      if (st.result) { ObsModel.onResponse(this.S, d.requestType, d.responseData, this._d.now()); p.resolve(d.responseData || {}); }
      else { const e = new Error(st.comment || `OBS couldn’t do that (${d.requestType}, code ${st.code})`); e.code = st.code; p.reject(e); }
    }
  }
  async _ready() {
    const S = this.S, was = S.status; S.status = 'ready'; S.error = ''; S.connectedAt = this._d.now(); this._tries = 0; ObsWatch.reset(this.W, this._d.now());
    if (was === 'lost') this._emit('note', { kind: 'back', msg: 'Reconnected to OBS' });
    this._finish(true);
    await this.refresh();
    if (was !== 'lost') this._emit('note', { kind: 'connected', msg: `Connected to OBS${S.version && S.version.obs ? ' ' + S.version.obs : ''}` });
    this._poll = this._d.timers.setInterval(() => this.read(), 2000);
    this._changed(); this._emit('state');
  }
  _event(type, data) {
    const notes = ObsModel.onEvent(this.S, type, data, this._d.now());
    if (type === 'InputVolumeMeters') { ObsWatch.audio(this.W, this.S.inputs, this._d.now()); return this._emit('meters'); }
    notes.forEach(n => { if (n.kind === 'refresh') this._refreshLists(); else this._emit('note', n); });
    if (type === 'RecordStateChanged' || type === 'StreamStateChanged') this.read();
    this._changed();
  }

  /* ---------- requests ---------- */
  /** send a request → resolves with OBS's answer, rejects with its reason */
  call(type, data) {
    if (!this._ws || this.S.status !== 'ready') return Promise.reject(new Error('Not connected to OBS'));
    const id = 'sb' + (++this._seq);
    return new Promise((resolve, reject) => {
      this._pending.set(id, { resolve, reject });
      this._d.timers.setTimeout(() => { if (this._pending.delete(id)) reject(new Error('OBS didn’t answer')); }, 8000);
      this._send(ObsModel.request(type, id, data));
    });
  }
  _try(type, data) { return this.call(type, data).catch(() => null); }
  /**
   * A snapshot of a scene or source as an image (OBS draws it at that width) → a data: URL, or null.
   * The program by default; quality 1–100.
   */
  async snapshot(source, width = 640, quality = 70) {
    const name = source || this.S.scene; if (!name) return null;
    const r = await this._try('GetSourceScreenshot', { sourceName: name, imageFormat: 'jpg', imageWidth: Math.round(width), imageCompressionQuality: quality });
    return r && r.imageData || null;
  }
  /** what the feed monitor is flagging now (ObsWatch.alerts) */
  watchAlerts() { return this.cfg.watch ? ObsWatch.alerts(this.W, this.S, this._d.now(), { still: this.cfg.still, picture: true }) : []; }
  /** a measured snapshot of the program (ObsWatch.frame), from the view */
  frame(f) { if (!this.ready) return; ObsWatch.frame(this.W, Object.assign({ scene: this.S.scene }, f), this._d.now()); this._changed(); }
  /** mark the scene as still or not (a still scene is never called frozen) */
  setStill(scene, on) { const l = new Set(this.cfg.still || []); on ? l.add(scene) : l.delete(scene); this.setCfg({ still: [...l] }); }
  /** everything, after connecting */
  async refresh() {
    await Promise.all([this._try('GetVersion'), this._try('GetVideoSettings'), this._refreshLists(true)]);
    await this.read();
  }
  async _refreshLists(quiet) {
    await Promise.all([this._try('GetSceneList'), this._try('GetInputList')]);
    await Promise.all(this.S.inputs.map(i => this.call('GetInputMute', { inputName: i.name }).then(r => { i.muted = !!r.inputMuted; }).catch(() => null)));
    if (!quiet) this._changed();
  }
  /** the regular reading: performance, recording and streaming */
  async read() {
    if (!this.ready) return;
    const ws = this._ws, [stats] = await Promise.all([this._try('GetStats'), this._try('GetRecordStatus'), this._try('GetStreamStatus')]);
    if (ws !== this._ws) return;
    /* OBS always answers GetStats; two readings in a row with no answer mean the link is dead */
    if (stats === null && this.ready) { if (++this._miss >= 2) { this._miss = 0; return this._drop(); } } else this._miss = 0;
    this._changed();
  }

  /* ---------- commands (each resolves true / false; a failure is reported as a note) ---------- */
  async _do(type, data, what) {
    try { await this.call(type, data); return true; }
    catch (e) { this._emit('note', { kind: 'error', tone: 'warn', msg: `OBS couldn’t ${what}: ${e.message}` }); return false; }
  }
  startRecord() { return this.S.rec.active ? Promise.resolve(true) : this._do('StartRecord', null, 'start recording'); }
  stopRecord() { return !this.S.rec.active ? Promise.resolve(true) : this._do('StopRecord', null, 'stop recording'); }
  pauseRecord() { return !this.S.rec.active || this.S.rec.paused ? Promise.resolve(true) : this._do('PauseRecord', null, 'pause the recording'); }
  resumeRecord() { return !this.S.rec.paused ? Promise.resolve(true) : this._do('ResumeRecord', null, 'resume the recording'); }
  startStream() { return this._do('StartStream', null, 'start streaming'); }
  stopStream() { return this._do('StopStream', null, 'stop streaming'); }
  setScene(name) { return this._do('SetCurrentProgramScene', { sceneName: name }, `switch to “${name}”`); }
  setMute(name, muted) { return this._do('SetInputMute', { inputName: name, inputMuted: !!muted }, `${muted ? 'mute' : 'unmute'} “${name}”`); }
  /** a chapter marker in the recording (OBS 30.2+, Hybrid MP4); quietly off once OBS says it can't */
  async chapter(name) {
    if (!this.recording || this.S.noChapters) return false;
    try { await this.call('CreateRecordChapter', { chapterName: ObsModel.chapterName(name) }); return true; }
    catch (e) { this.S.noChapters = true; this._emit('note', { kind: 'error', msg: 'OBS can’t add chapters to this recording (it needs OBS 30.2 or later, recording to Hybrid MP4) — markers keep their OBS timecode instead' }); this._changed(); return false; }
  }
}
