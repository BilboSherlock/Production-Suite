'use strict';
/* ===================================================================
   OBS Studio — MODEL
   The obs-websocket 5 protocol (built into OBS 28 and later: Tools →
   WebSocket Server Settings) and what the desk knows about OBS: the
   connection, recording and streaming, scenes, audio inputs with their
   levels, performance, and the alerts worth raising during a session.
   Pure functions: no DOM, no WebSocket, no Store. The connection itself
   is ObsLink (js/viewmodels/obs.vm.js). See js/mvvm.js.

   State S = {
     status: 'off' | 'connecting' | 'ready' | 'lost' | 'error', error, version: { obs, ws },
     scene, preview, scenes: [names, top of OBS's list first],
     inputs: [{ name, kind, mic, muted, db, peak, loudAt, clipAt }],
     rec: { active, paused, ms, at (when ms was read), bytes, rate (bytes/s), path },
     stream: { active, reconnecting, ms, at, congestion },
     stats: { cpu, mem, fps, disk (MB), renderPct, outputPct (dropped frames, last ~10 s), samples },
     files: [{ path, at }], noChapters, connectedAt }
   =================================================================== */

const ObsModel = (() => {
  const OP = { HELLO: 0, IDENTIFY: 1, IDENTIFIED: 2, REIDENTIFY: 3, EVENT: 5, REQUEST: 6, RESPONSE: 7 };
  /** event subscriptions: general, scenes, inputs, outputs, and the high-volume input meters */
  const SUB = { general: 1, scenes: 4, inputs: 8, outputs: 64, meters: 1 << 16 };
  const SUBS = SUB.general | SUB.scenes | SUB.inputs | SUB.outputs | SUB.meters;
  const DEFAULT_URL = 'ws://localhost:4455';
  /** why OBS closed the connection (WebSocketCloseCode) */
  const CLOSE = {
    4009: 'OBS refused the password. Check it under Tools → WebSocket Server Settings → Show Connect Info.',
    4010: 'This OBS is too old. OBS 28 or later is needed (it has the WebSocket server built in).',
    4011: 'OBS ended the connection.', 4012: 'OBS does not support something this app asked for.',
  };
  const MIC = /input_capture|^wasapi_input|^coreaudio_input|^pulse_input|^alsa_input|^jack_input/;
  const NOW = 'OBS_WEBSOCKET_OUTPUT_';

  /* ---------- the address ---------- */
  /** 'localhost:4455', '192.168.1.20', 'ws://…' → a WebSocket address, or '' when it isn't one */
  function normUrl(s) {
    s = String(s || '').trim(); if (!s) return DEFAULT_URL;
    s = s.replace(/^http(s?):\/\//i, 'ws$1://'); if (!/^wss?:\/\//i.test(s)) s = 'ws://' + s;
    const m = s.match(/^(wss?):\/\/(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d{1,5}))?\/?$/i);
    if (!m || (m[3] && +m[3] > 65535)) return '';
    return `${m[1].toLowerCase()}://${m[2].toLowerCase()}:${m[3] || 4455}`;
  }
  /**
   * OBS's Show Connect Info QR code: 'obsws://192.168.1.20:4455/password' (no password part when
   * authentication is off) → { url, password }, or null when it isn't one.
   */
  function parseConnect(text) {
    const m = String(text || '').trim().match(/^obsws:\/\/(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d{1,5}))?(?:\/(.*))?$/i);
    if (!m) return null;
    const url = normUrl(`ws://${m[1]}:${m[2] || 4455}`); if (!url) return null;
    let password = m[3] || ''; try { password = decodeURIComponent(password); } catch (e) { }
    return { url, password };
  }
  const hostOf = url => (url.match(/^wss?:\/\/(\[[^\]]+\]|[^:/]+)/i) || [])[1] || '';
  const isLocal = url => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/i.test(hostOf(url));
  /**
   * A secure (https) page may not open an unencrypted ws:// connection to another machine — the
   * browser blocks it as mixed content. localhost is allowed. → whether this one would be blocked.
   */
  const blocked = (url, pageProtocol) => pageProtocol === 'https:' && /^ws:/i.test(url) && !isLocal(url);

  /* ---------- the handshake ---------- */
  const utf8 = s => new TextEncoder().encode(s);
  /**
   * The authentication string: base64(sha256(base64(sha256(password + salt)) + challenge)).
   * H = { sha256(bytes) → bytes, b64(bytes) → string }
   */
  function auth(password, salt, challenge, H) {
    const secret = H.b64(H.sha256(utf8(password + salt)));
    return H.b64(H.sha256(utf8(secret + challenge)));
  }
  /** the Identify message for OBS's Hello, or null when OBS wants a password and there is none */
  function identify(hello, password, H) {
    const d = { rpcVersion: 1, eventSubscriptions: SUBS }, a = hello && hello.authentication;
    if (a) { if (!password) return null; d.authentication = auth(password, a.salt, a.challenge, H); }
    return { op: OP.IDENTIFY, d };
  }
  const request = (requestType, requestId, requestData) => ({ op: OP.REQUEST, d: requestData ? { requestType, requestId, requestData } : { requestType, requestId } });

  /* ---------- state ---------- */
  const blank = () => ({ status: 'off', error: '', version: null, scene: '', preview: '', scenes: [], inputs: [],
    rec: { active: false, paused: false, ms: 0, at: 0, bytes: 0, bAt: 0, rate: 0, path: '' }, stream: { active: false, reconnecting: false, ms: 0, at: 0, congestion: 0 },
    stats: { cpu: 0, mem: 0, fps: 0, disk: null, renderPct: 0, outputPct: 0, samples: [] }, video: null, files: [], noChapters: false, connectedAt: 0 });
  /** keep what was learned, forget the live readings (on a new connection) */
  function reset(S) { const keep = { files: S.files }; Object.assign(S, blank(), keep); return S; }
  /** OBS lists scenes bottom first (sceneIndex 0 is the bottom of its Scenes dock) → names, top first */
  const sceneNames = list => [...(list || [])].sort((a, b) => (b.sceneIndex || 0) - (a.sceneIndex || 0)).map(s => s.sceneName);
  const inputOf = (S, name) => S.inputs.find(i => i.name === name);
  /** 'H:MM:SS' from milliseconds */
  const fmtTc = ms => { const s = Math.max(0, Math.floor((ms || 0) / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  /** megabytes free → '12.4 GB' */
  const fmtDisk = mb => mb == null ? '—' : mb >= 1024 ? `${(mb / 1024).toFixed(mb >= 10240 ? 0 : 1)} GB` : `${Math.round(mb)} MB`;
  /** the recording's length now, counting on from the last reading */
  const recMs = (S, now) => !S.rec.active ? 0 : S.rec.ms + (S.rec.paused || !S.rec.at ? 0 : Math.max(0, now - S.rec.at));
  const streamMs = (S, now) => !S.stream.active ? 0 : S.stream.ms + (S.stream.at ? Math.max(0, now - S.stream.at) : 0);
  /** minutes of recording the free disk space holds at the current bit rate (null when unknown) */
  const diskMinutes = S => S.stats.disk == null || !S.rec.rate ? null : Math.floor(S.stats.disk * 1048576 / S.rec.rate / 60);

  /* ---------- responses ---------- */
  /** fold a request's response into the state */
  function onResponse(S, type, d, now) {
    d = d || {};
    if (type === 'GetVersion') S.version = { obs: d.obsVersion || '', ws: d.obsWebSocketVersion || '' };
    else if (type === 'GetSceneList') { S.scenes = sceneNames(d.scenes); S.scene = d.currentProgramSceneName || S.scene; S.preview = d.currentPreviewSceneName || ''; }
    else if (type === 'GetInputList') S.inputs = (d.inputs || []).map(i => { const old = inputOf(S, i.inputName) || {}; return { name: i.inputName, kind: i.inputKind || i.unversionedInputKind || '', mic: MIC.test(i.inputKind || ''), muted: !!old.muted, db: old.db ?? -100, peak: old.peak ?? -100, loudAt: old.loudAt || now, clipAt: old.clipAt || 0, metered: !!old.metered }; });
    else if (type === 'GetRecordStatus') {
      const r = S.rec, bytes = d.outputBytes || 0;
      if (d.outputActive && r.active && r.bAt && bytes > r.bytes && now > r.bAt) { const rate = (bytes - r.bytes) / ((now - r.bAt) / 1000); r.rate = r.rate ? r.rate * 0.7 + rate * 0.3 : rate; }
      Object.assign(r, { active: !!d.outputActive, paused: !!d.outputPaused, ms: d.outputDuration || 0, at: now, bytes, bAt: now }); if (!r.active) r.rate = r.bAt = 0;
    } else if (type === 'GetStreamStatus') Object.assign(S.stream, { active: !!d.outputActive, reconnecting: !!d.outputReconnecting, ms: d.outputDuration || 0, at: now, congestion: d.outputCongestion || 0 });
    else if (type === 'GetStats') stats(S, d, now);
    else if (type === 'GetVideoSettings') S.video = { fps: d.fpsDenominator ? d.fpsNumerator / d.fpsDenominator : 0, w: d.baseWidth || 0, h: d.baseHeight || 0 };
  }
  /** performance, with dropped frames worked out over the last ~10 seconds */
  function stats(S, d, now) {
    const st = S.stats, smp = { t: now, rs: d.renderSkippedFrames || 0, rt: d.renderTotalFrames || 0, os: d.outputSkippedFrames || 0, ot: d.outputTotalFrames || 0 };
    st.samples = st.samples.filter(x => now - x.t <= 10000 && x.rt <= smp.rt && x.ot <= smp.ot); st.samples.push(smp);
    const a = st.samples[0], pct = (s, t) => t > 0 ? Math.round(s / t * 1000) / 10 : 0;
    Object.assign(st, { cpu: Math.round((d.cpuUsage || 0) * 10) / 10, mem: Math.round(d.memoryUsage || 0), fps: Math.round((d.activeFps || 0) * 10) / 10,
      disk: d.availableDiskSpace == null ? null : d.availableDiskSpace, renderPct: pct(smp.rs - a.rs, smp.rt - a.rt), outputPct: pct(smp.os - a.os, smp.ot - a.ot) });
  }

  /* ---------- events ---------- */
  /**
   * Fold an event into the state → what happened that is worth noting:
   * [{ kind: 'rec' | 'stream' | 'scene' | 'file' | 'exit' | 'refresh', state, msg, tone: '' | 'warn' | 'crit', path, scene }]
   * ('refresh': scenes or inputs changed — ask OBS for the lists again)
   */
  function onEvent(S, type, d, now) {
    d = d || {}; const out = [], st = String(d.outputState || '').replace(NOW, '');
    switch (type) {
      case 'CurrentProgramSceneChanged': if (d.sceneName !== S.scene) { S.scene = d.sceneName; out.push({ kind: 'scene', scene: d.sceneName, msg: `OBS scene: ${d.sceneName}` }); } break;
      case 'CurrentPreviewSceneChanged': S.preview = d.sceneName || ''; break;
      case 'SceneListChanged': S.scenes = sceneNames(d.scenes); break;
      case 'SceneCreated': case 'SceneRemoved': case 'SceneNameChanged': case 'InputCreated': case 'InputRemoved': case 'InputNameChanged': out.push({ kind: 'refresh' }); break;
      case 'InputMuteStateChanged': { const i = inputOf(S, d.inputName); if (i) i.muted = !!d.inputMuted; break; }
      case 'InputVolumeMeters': meters(S, d.inputs, now); break;
      case 'RecordStateChanged': {
        const r = S.rec;
        if (st === 'STARTED') { Object.assign(r, { active: true, paused: false, ms: 0, at: now, bytes: 0, bAt: 0, rate: 0, path: d.outputPath || '' }); out.push({ kind: 'rec', state: 'started', msg: 'OBS started recording' }); }
        else if (st === 'PAUSED') { r.ms = recMs(S, now); r.at = now; r.paused = true; out.push({ kind: 'rec', state: 'paused', msg: 'OBS paused the recording' }); }
        else if (st === 'RESUMED') { r.at = now; r.paused = false; out.push({ kind: 'rec', state: 'resumed', msg: 'OBS resumed recording' }); }
        else if (st === 'STOPPED') {
          const len = recMs(S, now); Object.assign(r, { active: false, paused: false, ms: 0, at: now, rate: 0 });
          const path = d.outputPath || r.path || '';
          out.push({ kind: 'rec', state: 'stopped', msg: `OBS stopped recording${len ? ` after ${fmtTc(len)}` : ''}${path ? ` — saved ${path}` : ''}` });
          if (path) { S.files.unshift({ path, at: now }); S.files.length = Math.min(S.files.length, 20); out.push({ kind: 'file', path, msg: `Recording saved: ${path}` }); }
          r.path = '';
        }
        break;
      }
      case 'RecordFileChanged': if (d.newOutputPath) { const old = S.rec.path; S.rec.path = d.newOutputPath; if (old) { S.files.unshift({ path: old, at: now }); out.push({ kind: 'file', path: old, msg: `Recording split — saved ${old}` }); } } break;
      case 'StreamStateChanged': {
        const s = S.stream;
        if (st === 'STARTED') { Object.assign(s, { active: true, reconnecting: false, ms: 0, at: now }); out.push({ kind: 'stream', state: 'started', msg: 'OBS went live (streaming)' }); }
        else if (st === 'STOPPED') { s.active = false; s.reconnecting = false; out.push({ kind: 'stream', state: 'stopped', msg: 'OBS stopped streaming' }); }
        else if (st === 'RECONNECTING') { s.reconnecting = true; out.push({ kind: 'stream', state: 'reconnecting', tone: 'crit', msg: 'OBS lost the stream connection — reconnecting' }); }
        else if (st === 'RECONNECTED') { s.reconnecting = false; out.push({ kind: 'stream', state: 'reconnected', msg: 'OBS stream reconnected' }); }
        break;
      }
      case 'ExitStarted': out.push({ kind: 'exit', tone: S.rec.active || S.stream.active ? 'crit' : 'warn', msg: 'OBS is closing' }); break;
    }
    return out;
  }
  const toDb = mul => mul > 0 ? Math.max(-100, 20 * Math.log10(mul)) : -100;
  /** InputVolumeMeters: the loudest channel of each input, its peak, and when it was last heard / last clipped */
  function meters(S, list, now) {
    (list || []).forEach(m => {
      const i = inputOf(S, m.inputName); if (!i) return;
      const ch = m.inputLevelsMul || []; let mag = 0, pk = 0;
      ch.forEach(c => { mag = Math.max(mag, c[0] || 0); pk = Math.max(pk, c[1] || 0); });
      i.metered = ch.length > 0; i.db = toDb(mag); i.peak = toDb(pk); i.zero = ch.length > 0 && mag === 0;
      if (i.db > -50) i.loudAt = now;
      if (i.peak > -1) i.clipAt = now;
    });
  }
  /** the inputs worth showing in the audio panel: everything with a meter, mics first */
  const audio = S => S.inputs.filter(i => i.metered || i.mic).sort((a, b) => (b.mic - a.mic));

  /* ---------- alerts ---------- */
  /**
   * What the desk should warn about now → [[tone ('crit' | 'warn'), message, action key?]]
   * o = { appRecording: the desk's clock is running and the desk follows OBS }
   */
  function alerts(S, now, o = {}) {
    const out = [], st = S.stats, rec = S.rec.active && !S.rec.paused;
    if (S.status === 'lost') out.push(['crit', S.rec.active || o.appRecording ? 'Lost the connection to OBS while recording — reconnecting. OBS keeps recording on its own.' : 'Lost the connection to OBS — reconnecting…', 'obsRetry']);
    if (S.status !== 'ready') return out;
    if (o.appRecording && !S.rec.active) out.push(['crit', 'The desk is recording but OBS is not.', 'obsRecord']);
    else if (o.appRecording && S.rec.paused) out.push(['warn', 'The desk is recording but OBS is paused.', 'obsResume']);
    if (S.stream.reconnecting) out.push(['crit', 'OBS lost the stream connection and is reconnecting.']);
    if ((S.stream.active || S.rec.active) && st.outputPct >= 1) out.push([st.outputPct >= 5 ? 'crit' : 'warn', `OBS is dropping ${st.outputPct}% of frames (network or encoder can’t keep up).`]);
    if (st.renderPct >= 1) out.push([st.renderPct >= 5 ? 'crit' : 'warn', `OBS is skipping ${st.renderPct}% of frames while drawing (the graphics card is overloaded).`]);
    if (st.cpu >= 90) out.push(['warn', `OBS is using ${Math.round(st.cpu)}% CPU.`]);
    const mins = diskMinutes(S);
    if (S.rec.active && mins != null && mins < 30) out.push([mins < 10 ? 'crit' : 'warn', `Recording disk: about ${mins} min left (${fmtDisk(st.disk)} free).`]);
    else if (st.disk != null && st.disk < 2048) out.push([st.disk < 512 ? 'crit' : 'warn', `OBS’s recording disk has only ${fmtDisk(st.disk)} free.`]);
    if (rec) audio(S).filter(i => i.mic).forEach(i => {
      if (i.muted) out.push(['warn', `“${i.name}” is muted in OBS.`, 'obsUnmute:' + i.name]);
      else if (i.metered && now - i.loudAt > 20000) out.push(['warn', `“${i.name}” has been silent for ${Math.round((now - i.loudAt) / 1000)} s.`]);
      if (now - i.clipAt < 3000) out.push(['warn', `“${i.name}” is clipping — turn the gain down.`]);
    });
    return out;
  }

  /* ---------- matching the desk to OBS ---------- */
  /** the OBS scene for a camera or segment name: exact (any case), then one that starts with it or contains it */
  function sceneFor(scenes, name) {
    const n = String(name || '').trim().toLowerCase(); if (!n) return '';
    return scenes.find(s => s.toLowerCase() === n) || scenes.find(s => s.toLowerCase().startsWith(n)) || scenes.find(s => s.toLowerCase().includes(n)) || '';
  }
  /** the camera a scene stands for (the reverse of sceneFor) */
  const cameraFor = (cams, scene) => (cams || []).find(c => sceneFor([scene], c.name)) || null;
  /** a chapter name OBS will take: one line, at most 100 characters */
  const chapterName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Chapter';
  /** a signature of what the panel draws, so it is redrawn only when that changes (not on every reading) */
  const shape = (S, al) => JSON.stringify([S.status, S.error, S.scene, S.scenes, S.inputs.map(i => [i.name, i.muted, i.metered]), S.rec.active, S.rec.paused, S.stream.active, S.stream.reconnecting, S.files.length, S.noChapters, al]);

  return { OP, SUB, SUBS, DEFAULT_URL, CLOSE, normUrl, parseConnect, hostOf, isLocal, blocked, auth, identify, request, blank, reset, sceneNames, fmtTc, fmtDisk, recMs, streamMs, diskMinutes,
    onResponse, onEvent, toDb, audio, alerts, sceneFor, cameraFor, chapterName, shape };
})();
