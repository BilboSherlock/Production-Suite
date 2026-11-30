'use strict';
/* OBS Studio: the obs-websocket protocol model and the connection (with a fake socket and fake timers) */

test('obs: addresses, and what a secure page may reach', () => {
  const M = ObsModel;
  eq([M.normUrl(''), M.normUrl('localhost'), M.normUrl('192.168.1.20:4460'), M.normUrl('http://Studio-PC'), M.normUrl('wss://obs.local:443/')],
    ['ws://localhost:4455', 'ws://localhost:4455', 'ws://192.168.1.20:4460', 'ws://studio-pc:4455', 'wss://obs.local:443']);
  eq([M.normUrl('not a host!'), M.normUrl('ws://x:99999')], ['', '']);
  eq([M.blocked('ws://192.168.1.20:4455', 'https:'), M.blocked('ws://localhost:4455', 'https:'), M.blocked('ws://192.168.1.20:4455', 'http:'), M.blocked('wss://obs.local:443', 'https:')], [true, false, false, false]);
});

test('obs: sign-in string and Identify', () => {
  const M = ObsModel, seen = [];
  /* a stand-in hash that records its input, so the order of the steps is checked: sha256(pw + salt), then sha256(secret + challenge) */
  const H = { sha256: b => { const s = new TextDecoder().decode(b); seen.push(s); return new TextEncoder().encode(`#${s.length}`); }, b64: b => `[${new TextDecoder().decode(b)}]` };
  eq(M.auth('pw', 'SALT', 'CH', H), '[#6]'); eq(seen, ['pwSALT', '[#6]CH']);
  eq(M.identify({ rpcVersion: 1 }, '', H), { op: 1, d: { rpcVersion: 1, eventSubscriptions: M.SUBS } }, 'no password needed');
  eq(M.identify({ authentication: { salt: 's', challenge: 'c' } }, '', H), null, 'needs one');
  eq(M.identify({ authentication: { salt: 's', challenge: 'c' } }, 'x', H).d.authentication.startsWith('['), true);
  eq(M.SUBS & M.SUB.meters, M.SUB.meters);
});

test('obs: responses, recording events, files and timecodes', () => {
  const M = ObsModel, S = M.blank();
  M.onResponse(S, 'GetSceneList', { currentProgramSceneName: 'Wide', scenes: [{ sceneName: 'Bottom', sceneIndex: 0 }, { sceneName: 'Wide', sceneIndex: 2 }, { sceneName: 'Close', sceneIndex: 1 }] }, 0);
  eq([S.scenes, S.scene], [['Wide', 'Close', 'Bottom'], 'Wide'], 'top of OBS’s list first');
  M.onResponse(S, 'GetInputList', { inputs: [{ inputName: 'Mic 1', inputKind: 'wasapi_input_capture' }, { inputName: 'Desktop', inputKind: 'wasapi_output_capture' }, { inputName: 'Cam', inputKind: 'dshow_input' }] }, 0);
  eq(S.inputs.map(i => [i.name, i.mic]), [['Mic 1', true], ['Desktop', false], ['Cam', false]]);
  let n = M.onEvent(S, 'RecordStateChanged', { outputActive: true, outputState: 'OBS_WEBSOCKET_OUTPUT_STARTED', outputPath: 'C:/rec/a.mkv' }, 1000);
  eq([n[0].state, S.rec.active, M.recMs(S, 4500), M.fmtTc(M.recMs(S, 3725000))], ['started', true, 3500, '1:02:04']);
  M.onEvent(S, 'RecordStateChanged', { outputState: 'OBS_WEBSOCKET_OUTPUT_PAUSED' }, 5000);
  eq([S.rec.paused, M.recMs(S, 9000)], [true, 4000], 'the clock stops while paused');
  M.onEvent(S, 'RecordStateChanged', { outputState: 'OBS_WEBSOCKET_OUTPUT_RESUMED' }, 9000); eq(M.recMs(S, 10000), 5000);
  M.onResponse(S, 'GetRecordStatus', { outputActive: true, outputDuration: 6000, outputBytes: 1000000 }, 11000);
  M.onResponse(S, 'GetRecordStatus', { outputActive: true, outputDuration: 8000, outputBytes: 3000000 }, 13000);
  eq(S.rec.rate, 1000000, 'bytes per second from two readings');
  M.onResponse(S, 'GetStats', { availableDiskSpace: 1200 }, 13000); eq(M.diskMinutes(S), 20);
  n = M.onEvent(S, 'RecordStateChanged', { outputActive: false, outputState: 'OBS_WEBSOCKET_OUTPUT_STOPPED', outputPath: 'C:/rec/a.mkv' }, 14000);
  eq([n.map(x => x.kind), S.files[0].path, S.rec.active], [['rec', 'file'], 'C:/rec/a.mkv', false]);
  eq(M.onEvent(S, 'SceneCreated', {}, 0)[0].kind, 'refresh');
  eq([M.onEvent(S, 'CurrentProgramSceneChanged', { sceneName: 'Close' }, 0)[0].scene, M.onEvent(S, 'CurrentProgramSceneChanged', { sceneName: 'Close' }, 0).length], ['Close', 0]);
  eq(M.onEvent(S, 'StreamStateChanged', { outputState: 'OBS_WEBSOCKET_OUTPUT_RECONNECTING' }, 0)[0].tone, 'crit');
});

test('obs: meters, dropped frames and alerts', () => {
  const M = ObsModel, S = M.blank(); S.status = 'ready';
  M.onResponse(S, 'GetInputList', { inputs: [{ inputName: 'Mic 1', inputKind: 'wasapi_input_capture' }, { inputName: 'Music', inputKind: 'ffmpeg_source' }] }, 0);
  M.onEvent(S, 'InputVolumeMeters', { inputs: [{ inputName: 'Mic 1', inputLevelsMul: [[0.1, 0.2, 0.2], [0.05, 0.5, 0.5]] }, { inputName: 'Music', inputLevelsMul: [] }] }, 1000);
  const mic = S.inputs[0]; eq([Math.round(mic.db), Math.round(mic.peak), mic.loudAt, M.audio(S).map(i => i.name)], [-20, -6, 1000, ['Mic 1']]);
  eq(M.toDb(0), -100);
  M.onResponse(S, 'GetStats', { renderSkippedFrames: 0, renderTotalFrames: 1000, outputSkippedFrames: 10, outputTotalFrames: 1000, cpuUsage: 12.34, availableDiskSpace: 500000 }, 0);
  M.onResponse(S, 'GetStats', { renderSkippedFrames: 0, renderTotalFrames: 1300, outputSkippedFrames: 25, outputTotalFrames: 1300, cpuUsage: 12.34, availableDiskSpace: 500000 }, 5000);
  eq([S.stats.outputPct, S.stats.renderPct, S.stats.cpu], [5, 0, 12.3], 'dropped frames over the last readings, not since OBS started');
  eq(M.alerts(S, 5000).length, 0, 'nothing is recording or streaming');
  M.onEvent(S, 'RecordStateChanged', { outputState: 'OBS_WEBSOCKET_OUTPUT_STARTED' }, 5000);
  eq(M.alerts(S, 5000).map(a => a[0]), ['crit'], 'frames dropping while recording');
  M.onResponse(S, 'GetStats', { renderTotalFrames: 2000, outputSkippedFrames: 25, outputTotalFrames: 2000, availableDiskSpace: 500000 }, 30000);
  eq(M.alerts(S, 30000).map(a => a[1]), ['“Mic 1” has been silent for 29 s.']);
  mic.muted = true; eq(M.alerts(S, 30000).map(a => a[2]), ['obsUnmute:Mic 1']);
  mic.muted = false; mic.loudAt = 30000; eq(M.alerts(S, 30000, { appRecording: true }).length, 0);
  S.rec.active = false; eq(M.alerts(S, 30000, { appRecording: true })[0][2], 'obsRecord', 'the desk records but OBS does not');
  S.status = 'lost'; eq(M.alerts(S, 30000).map(a => a[0]), ['crit']);
});

test('obs: matching cameras and segments to scenes', () => {
  const M = ObsModel, sc = ['Cam A — Wide', 'Cam B', 'Screen share'];
  eq([M.sceneFor(sc, 'cam b'), M.sceneFor(sc, 'Cam A'), M.sceneFor(sc, 'screen'), M.sceneFor(sc, 'Drone'), M.sceneFor(sc, '')], ['Cam B', 'Cam A — Wide', 'Screen share', '', '']);
  eq(M.cameraFor([{ name: 'Cam A' }, { name: 'Cam B' }], 'Cam B').name, 'Cam B');
  eq([M.chapterName('  Started:\nIntro  '), M.chapterName(''), M.chapterName('x'.repeat(200)).length], ['Started: Intro', 'Chapter', 100]);
});

/* ---------- the connection, against a fake OBS ---------- */
function fakeObs({ password = '', fail = {} } = {}) {
  const sockets = [], timers = [], store = {};
  class WS {
    constructor(url) { this.url = url; this.sent = []; sockets.push(this); }
    send(s) {
      const m = JSON.parse(s); this.sent.push(m);
      if (m.op === 1) { if (password && m.d.authentication !== password + 'sc') return this.onclose({ code: 4009 }); return this.recv({ op: 2, d: { negotiatedRpcVersion: 1 } }); }
      if (m.op === 6) {
        if (this.silent) return;
        const t = m.d.requestType, data = { GetVersion: { obsVersion: '31.0.0' }, GetSceneList: { currentProgramSceneName: 'Wide', scenes: [{ sceneName: 'Wide', sceneIndex: 1 }, { sceneName: 'Close', sceneIndex: 0 }] },
          GetInputList: { inputs: [{ inputName: 'Mic', inputKind: 'wasapi_input_capture' }] }, GetInputMute: { inputMuted: false }, GetRecordStatus: { outputActive: false }, GetStreamStatus: { outputActive: false }, GetStats: { cpuUsage: 3 } }[t] || {};
        this.recv({ op: 7, d: { requestType: t, requestId: m.d.requestId, requestStatus: fail[t] ? { result: false, code: 501, comment: fail[t] } : { result: true, code: 100 }, responseData: data } });
      }
    }
    recv(m) { Promise.resolve().then(() => this.onmessage && this.onmessage({ data: JSON.stringify(m) })); }
    hello(auth) { this.recv({ op: 0, d: { obsWebSocketVersion: '5.5.0', rpcVersion: 1, authentication: auth ? { salt: 's', challenge: 'c' } : undefined } }); }
    close() { }
  }
  const T = { setTimeout: (f, t) => { timers.push({ f, t }); return timers.length; }, clearTimeout: () => { }, setInterval: () => 1, clearInterval: () => { } };
  const link = new ObsLink({ WS, storage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, hash: { sha256: b => b, b64: b => new TextDecoder().decode(b) }, timers: T, now: () => 1000 });
  return { link, sockets, timers, store };
}
const flush = () => new Promise(r => setTimeout(r, 0));

test('obs link: connects, reads OBS, records, and keeps the password off the disk', async () => {
  const { link, sockets, store } = fakeObs(), notes = [];
  link.on((k, d) => { if (k === 'note') notes.push(d.kind); });
  link.setCfg({ url: 'localhost', password: 'secret', remember: false });
  eq([link.cfg.url, JSON.parse(store['sb-obs']).password], ['ws://localhost:4455', ''], 'not remembered → not saved');
  const p = link.connect(); eq(link.S.status, 'connecting');
  sockets[0].hello(false); eq(await p, true);
  await flush(); await flush();
  eq([link.S.status, link.S.version.obs, link.S.scenes, link.S.inputs[0].name, notes.includes('connected')], ['ready', '31.0.0', ['Wide', 'Close'], 'Mic', true]);
  eq(await link.startRecord(), true); eq(sockets[0].sent.some(m => m.d.requestType === 'StartRecord'), true);
  eq(await link.chapter('Intro'), false, 'not recording yet (OBS has not said so)');
  link.S.rec.active = true; link.S.rec.at = 1000;
  eq(await link.chapter('Intro'), true);
  link.setCfg({ remember: true }); eq(JSON.parse(store['sb-obs']).password, 'secret');
});

test('obs link: wrong password, missing password, refusals, and reconnecting', async () => {
  let f = fakeObs();
  let p = f.link.connect(); f.sockets[0].hello(true); eq([await p, /password/.test(f.link.S.error)], [false, true], 'OBS asks for a password we don’t have');
  f = fakeObs({ password: 'right' }); f.link.setCfg({ password: 'wrong' });
  p = f.link.connect(); f.sockets[0].hello(true); await flush(); await flush();
  eq([await p, f.link.S.status, /refused the password/.test(f.link.S.error)], [false, 'error', true]);
  f = fakeObs({ fail: { CreateRecordChapter: 'Not Hybrid MP4' } }); p = f.link.connect(); f.sockets[0].hello(false); await p; await flush(); await flush();
  f.link.S.rec.active = true;
  eq([await f.link.chapter('A'), f.link.S.noChapters, await f.link.chapter('B')], [false, true, false], 'asks once, then stops');
  /* the link drops while ready → 'lost', then a retry after 2 s that gets back in */
  const lost = []; f.link.on((k, d) => { if (k === 'note') lost.push(d.kind); });
  f.sockets[0].onclose({ code: 1006 });
  eq([f.link.S.status, lost[0], f.timers[f.timers.length - 1].t], ['lost', 'lost', 2000]);
  f.timers[f.timers.length - 1].f(); eq(f.sockets.length, 2);
  f.sockets[1].hello(false); await flush(); await flush(); await flush();
  eq([f.link.S.status, lost.includes('back')], ['ready', true]);
  f.link.disconnect(); eq(f.link.S.status, 'off');
  eq((await f.link.call('GetStats').catch(e => e.message)), 'Not connected to OBS');
});

test('obs link: waking up, a dead link, and finding OBS on the network', async () => {
  /* reconnecting when the tablet wakes: try now, not after the back-off */
  let f = fakeObs(), p = f.link.connect(); f.sockets[0].hello(false); await p; await flush(); await flush();
  f.sockets[0].onclose({ code: 1006 }); eq(f.link.S.status, 'lost');
  f.link.resume(); eq(f.timers[f.timers.length - 1].t, 0, 'retries straight away');
  f.timers[f.timers.length - 1].f(); f.sockets[1].hello(false); await flush(); await flush(); await flush();
  eq(f.link.S.status, 'ready');
  /* says it's connected but OBS has gone quiet: the wake-up check finds out */
  f.sockets[1].silent = true; f.link.resume();
  const check = f.timers.filter(x => x.t === 4000).pop(); eq(!!check, true); check.f();
  eq(f.link.S.status, 'lost', 'a dead link is treated as lost');
  /* the regular reading: two with no answer drop the link */
  f = fakeObs(); p = f.link.connect(); f.sockets[0].hello(false); await p; await flush(); await flush();
  f.sockets[0].silent = true;
  const r1 = f.link.read(); f.timers.filter(x => x.t === 8000).forEach(x => x.f()); await r1;
  eq(f.link.S.status, 'ready', 'one miss is forgiven');
  const r2 = f.link.read(); f.timers.filter(x => x.t === 8000).forEach(x => x.f()); await r2;
  eq(f.link.S.status, 'lost');
  /* disconnected on purpose: waking up doesn't reconnect */
  f.link.disconnect(); const n = f.sockets.length; f.link.resume(); eq([f.link.S.status, f.sockets.length], ['off', n]);
  /* probe: OBS's hello says whether it wants a password; anything else is not OBS */
  class PWS { constructor(url) { this.url = url; setTimeout(() => url.includes('.20') ? this.onmessage({ data: JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.5.0', authentication: { salt: 's', challenge: 'c' } } }) }) : url.includes('.21') ? this.onmessage({ data: 'hi' }) : this.onclose && this.onclose({}), 0); } close() { } }
  eq(await ObsLink.probe(PWS, 'ws://192.168.1.20:4455'), { url: 'ws://192.168.1.20:4455', password: true, ws: '5.5.0' });
  eq([await ObsLink.probe(PWS, 'ws://192.168.1.21:4455'), await ObsLink.probe(PWS, 'ws://192.168.1.22:4455')], [null, null]);
});

test('obs: connect QR code (obsws://)', () => {
  eq(ObsModel.parseConnect('obsws://192.168.1.20:4455/Ab3xYz'), { url: 'ws://192.168.1.20:4455', password: 'Ab3xYz' });
  eq(ObsModel.parseConnect('obsws://edit-pc.local:4460'), { url: 'ws://edit-pc.local:4460', password: '' });
  eq(ObsModel.parseConnect(' obsws://10.0.0.5/p%40ss '), { url: 'ws://10.0.0.5:4455', password: 'p@ss' });
  eq([ObsModel.parseConnect('https://obsproject.com'), ObsModel.parseConnect(''), ObsModel.parseConnect('obsws://bad host/x')], [null, null, null]);
});

test('obs watch: black, flat, frozen and dropping-out pictures', () => {
  const S = ObsModel.blank(); S.status = 'ready'; S.rec.active = true;
  const W = ObsWatch.blank(); ObsWatch.reset(W, 0);
  const keys = (now, o) => ObsWatch.alerts(W, S, now, Object.assign({ picture: true }, o)).map(a => a[0] + ' ' + a[2]);
  const live = { luma: 0.4, spread: 0.2, diff: 0.01, scene: 'Wide' }, black = { luma: 0.01, spread: 0.005, diff: 0.3, scene: 'Wide' };
  for (let t = 0; t <= 5000; t += 1000) ObsWatch.frame(W, live, t);
  eq(keys(5000), [], 'a moving picture is fine');
  for (let t = 6000; t <= 9000; t += 1000) ObsWatch.frame(W, black, t);
  eq(keys(9000), ['crit v:black'], 'black for 3 s');
  /* short blackouts: dropouts */
  ObsWatch.frame(W, live, 10000); ObsWatch.frame(W, black, 11000); ObsWatch.frame(W, live, 12000);
  eq(keys(12000), [], 'one short blackout (the long one was black, not a dropout)');
  ObsWatch.frame(W, black, 13000); ObsWatch.frame(W, live, 14000);
  eq(keys(14000), ['warn v:drops'], 'two short blackouts in 30 s');
  /* frozen: the same picture for 8 s, unless the scene is meant to be still; a cut counts as movement */
  const W2 = ObsWatch.reset(ObsWatch.blank(), 0), frozen = { luma: 0.4, spread: 0.2, diff: 0.0001, scene: 'Wide' };
  ObsWatch.frame(W2, live, 0); for (let t = 1000; t <= 9000; t += 1000) ObsWatch.frame(W2, frozen, t);
  const k2 = (now, o) => ObsWatch.alerts(W2, S, now, Object.assign({ picture: true }, o)).map(a => a[0] + ' ' + a[2]);
  eq(k2(9000), ['warn v:frozen']); eq(k2(9000, { still: ['Wide'] }), []);
  for (let t = 10000; t <= 21000; t += 1000) ObsWatch.frame(W2, frozen, t);
  eq(k2(21000), ['crit v:frozen'], 'frozen 20 s is critical');
  ObsWatch.frame(W2, Object.assign({}, frozen, { scene: 'Close' }), 22000); eq(k2(22000), [], 'cutting to another scene');
  /* flat colour, stale pictures, and off air */
  const W3 = ObsWatch.reset(ObsWatch.blank(), 0), flat = { luma: 0.3, spread: 0.002, diff: 0.05, scene: 'Cam' };
  for (let t = 0; t <= 5000; t += 1000) ObsWatch.frame(W3, flat, t);
  eq(ObsWatch.alerts(W3, S, 5000, { picture: true }).map(a => a[2]), ['v:flat']);
  eq(ObsWatch.alerts(W3, S, 12000, { picture: true }), [], 'no snapshots for a while: say nothing about the picture');
  S.rec.active = false; eq(ObsWatch.alerts(W3, S, 5000, { picture: true }).map(a => a[0]), ['tip'], 'off air: a tip, not an alarm');
});

test('obs watch: no sound, quiet mics, cutting out, slow frame rate', () => {
  const S = ObsModel.blank(); S.status = 'ready'; S.rec.active = true;
  const mic = { name: 'Host', mic: true, metered: true, muted: false, db: -100, peak: -100, zero: false }, desk = { name: 'Desk', mic: false, metered: true, muted: false, db: -100, peak: -100, zero: false };
  S.inputs = [mic, desk];
  const run = (W, from, to, f) => { for (let t = from; t <= to; t += 50) { f(t); ObsWatch.audio(W, S.inputs, t); } };
  /* nothing at all for 10 s */
  let W = ObsWatch.reset(ObsWatch.blank(), 0);
  run(W, 0, 11000, () => { mic.db = -95; desk.db = -100; });
  eq(ObsWatch.alerts(W, S, 11000).map(a => a[2]), ['a:none']);
  /* talking, but low: peaks around -38 dB */
  W = ObsWatch.reset(ObsWatch.blank(), 0);
  run(W, 0, 21000, t => { mic.db = t % 1000 < 500 ? -38 : -56; desk.db = -20; });
  eq(ObsWatch.alerts(W, S, 21000).map(a => a[2]), ['a:quiet:Host']);
  /* healthy levels: nothing */
  W = ObsWatch.reset(ObsWatch.blank(), 0);
  run(W, 0, 21000, t => { mic.db = t % 1000 < 500 ? -18 : -55; mic.zero = false; });
  eq(ObsWatch.alerts(W, S, 21000), []);
  /* sound that drops straight to digital silence, three times */
  W = ObsWatch.reset(ObsWatch.blank(), 0);
  run(W, 0, 12000, t => { const cut = [3000, 6000, 9000].some(c => t >= c && t < c + 300); mic.zero = cut; mic.db = cut ? -100 : -20; });
  eq(ObsWatch.alerts(W, S, 12000).map(a => a[2]), ['a:cut:Host']);
  /* a muted mic going silent is not a cut */
  W = ObsWatch.reset(ObsWatch.blank(), 0); mic.muted = true;
  run(W, 0, 12000, t => { const cut = [3000, 6000, 9000].some(c => t >= c && t < c + 300); mic.zero = cut; mic.db = cut ? -100 : -20; });
  eq(W.a.Host.cuts.length, 0); mic.muted = false;
  /* frame rate */
  S.video = { fps: 30 }; S.stats.fps = 24;
  eq(ObsWatch.alerts(ObsWatch.reset(ObsWatch.blank(), 0), S, 0).map(a => a[2]), ['v:slow']);
});

test('obs watch: measuring a snapshot', () => {
  const px = (n, f) => { const a = new Uint8ClampedArray(n * 4); for (let i = 0; i < n; i++) { const v = f(i); a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = v; a[i * 4 + 3] = 255; } return a; };
  const black = ObsWatch.measure(px(100, () => 0));
  eq([black.luma, black.spread, black.diff], [0, 0, null]);
  const grey = ObsWatch.measure(px(100, i => i % 2 ? 255 : 0), black.grid);
  eq([Math.round(grey.luma * 100), Math.round(grey.spread * 100), Math.round(grey.diff * 100)], [50, 50, 50]);
});
