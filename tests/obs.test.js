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
