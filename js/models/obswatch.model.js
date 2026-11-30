'use strict';
/* ===================================================================
   OBS feed monitor — MODEL. Watches what OBS is putting out and flags
   problems before anyone notices on the recording:

   Picture (from small snapshots of the program, about once a second):
     black          no picture at all
     flat           one flat colour (a source lost its signal)
     frozen         the picture hasn't moved (a camera or capture froze)
     dropouts       the picture keeps blacking out for a moment
     slow           OBS is drawing fewer frames a second than it should
   Sound (from OBS's audio meters, about 20 times a second):
     no audio       nothing from any source
     quiet          a mic that is talking, but far too low
     cutting        a source that keeps dropping to dead silence mid-sound
   (muted, silent and clipping mics are ObsModel.alerts.)

   The view measures each snapshot (brightness, contrast, how much it
   changed) and passes the numbers in; this file is pure: no DOM, no
   canvas, no timers. Scenes marked "still" (slides, a logo, a BRB card)
   are never called frozen.
   =================================================================== */

const ObsWatch = (() => {
  const T = {
    blackLuma: 0.045, blackSpread: 0.035,   // average brightness / contrast (0–1) below which it's black
    flatSpread: 0.012,                       // contrast below which it's one flat colour
    still: 0.0008,                           // change between snapshots below which nothing moved (a live camera's noise alone is more)
    blackSec: 3, flatSec: 4, freezeSec: 8, freezeCrit: 20,
    dropMs: 2500, drops: 2, dropWin: 30000,
    quietDb: -30, talkDb: -50, quietSec: 20,
    noAudioDb: -60, noAudioSec: 10,
    cutFrom: -45, cuts: 3, cutWin: 30000,
  };
  const blank = () => ({ v: { at: 0, scene: '', changed: 0, blackAt: 0, flatAt: 0, lit: false, drops: [], frames: 0 }, a: {}, since: 0 });
  /** start watching afresh (a new connection) */
  const reset = (W, now) => Object.assign(W, blank(), { since: now });

  /* ---------- picture ---------- */
  /**
   * One snapshot of the program, measured by the view:
   * f = { luma (average brightness 0–1), spread (contrast 0–1), diff (average change from the last snapshot 0–1, null for the first), scene }
   */
  function frame(W, f, now) {
    const v = W.v;
    if (f.scene !== v.scene || f.diff == null || f.diff > T.still || !v.frames) { v.changed = now; v.scene = f.scene; }
    const black = f.luma < T.blackLuma && f.spread < T.blackSpread, flat = !black && f.spread < T.flatSpread;
    if (black) { if (!v.blackAt) v.blackAt = now; }
    else { if (v.blackAt && v.lit && now - v.blackAt <= T.dropMs) v.drops.push(now); v.blackAt = 0; v.lit = true; }
    v.flatAt = flat ? v.flatAt || now : 0;
    v.drops = v.drops.filter(t => now - t <= T.dropWin);
    v.at = now; v.frames++;
  }

  /* ---------- sound ---------- */
  /** after each meter reading: S.inputs = [{ name, metered, muted, db, peak, zero (exactly silent) }] */
  function audio(W, inputs, now) {
    inputs.forEach(i => {
      if (!i.metered) return;
      const a = W.a[i.name] || (W.a[i.name] = { hist: [], cuts: [], soundAt: 0, zero: false });
      const last = a.hist[a.hist.length - 1];
      if (!last || now - last.t >= 200) { a.hist.push({ t: now, db: i.db }); while (a.hist.length && now - a.hist[0].t > 30000) a.hist.shift(); }
      else if (i.db > last.db) last.db = i.db;
      /* a cut: straight from sound to digital silence (a real pause fades into the room's hiss instead) */
      if (!i.muted && i.zero && !a.zero && now - a.soundAt <= 400) a.cuts.push(now);
      if (i.db > T.cutFrom) a.soundAt = now;
      a.zero = !!i.zero;
      a.cuts = a.cuts.filter(t => now - t <= T.cutWin);
    });
  }
  const loudest = (a, now, sec) => a.hist.filter(x => now - x.t <= sec * 1000).reduce((m, x) => Math.max(m, x.db), -100);
  const covers = (a, now, sec) => a.hist.length && now - a.hist[0].t >= sec * 1000 - 400;

  /* ---------- alerts ---------- */
  /**
   * What's wrong now → [[tone, message, key]], key stable while the problem lasts (for notifying once).
   * S: OBS's state (ObsModel). o = { still: [scene names that are meant to be still], picture: snapshots are coming in }
   * Off air (not recording or streaming) problems still show, as 'tip', and aren't worth a notification.
   */
  function alerts(W, S, now, o = {}) {
    if (S.status !== 'ready') return [];
    const out = [], onAir = S.rec.active && !S.rec.paused || S.stream.active, tone = t => onAir ? t : 'tip', v = W.v;
    const fresh = o.picture && v.at && now - v.at < 5000, still = (o.still || []).includes(v.scene);
    if (fresh && !still) {
      if (v.blackAt && now - v.blackAt >= T.blackSec * 1000) out.push([tone('crit'), 'The program picture is black — no camera or source is showing.', 'v:black']);
      else if (v.flatAt && now - v.flatAt >= T.flatSec * 1000) out.push([tone('crit'), 'The program picture is one flat colour — a source may have lost its signal.', 'v:flat']);
      else if (now - v.changed >= T.freezeSec * 1000) out.push([tone(now - v.changed >= T.freezeCrit * 1000 ? 'crit' : 'warn'), `The picture hasn’t moved for ${T.freezeSec}+ s — a frozen camera or capture? If “${v.scene}” is meant to be still, mark it as a still scene.`, 'v:frozen']);
      if (v.drops.length >= T.drops) out.push([tone('warn'), `The picture blacked out ${v.drops.length} times in the last 30 s — check the camera and its cable.`, 'v:drops']);
    }
    const want = S.video && S.video.fps, fps = S.stats.fps;
    if (want && fps > 0 && fps < want * 0.9) out.push([tone('warn'), `OBS is running at ${Math.round(fps)} fps instead of ${Math.round(want)} — the computer can’t keep up.`, 'v:slow']);

    const live = S.inputs.filter(i => i.metered && !i.muted), A = i => W.a[i.name];
    if (live.length && now - W.since >= T.noAudioSec * 1000 && live.every(i => A(i) && covers(A(i), now, T.noAudioSec) && loudest(A(i), now, T.noAudioSec) < T.noAudioDb))
      out.push([tone('crit'), `No sound from OBS for ${T.noAudioSec}+ s — check the mics and audio interface.`, 'a:none']);
    else live.forEach(i => {
      const a = A(i); if (!a) return;
      if (a.cuts.length >= T.cuts) out.push([tone('warn'), `“${i.name}” keeps cutting out (${a.cuts.length} times in 30 s) — check its cable or wireless pack.`, 'a:cut:' + i.name]);
      if (i.mic && covers(a, now, T.quietSec)) {
        const top = loudest(a, now, T.quietSec);
        if (top > T.talkDb && top < T.quietDb) out.push([tone('warn'), `“${i.name}” is quiet — it peaks at ${Math.round(top)} dB. Turn its gain up.`, 'a:quiet:' + i.name]);
      }
    });
    return out;
  }

  /* ---------- snapshots ---------- */
  /**
   * Measure a snapshot from its pixels (RGBA, as a canvas gives them), against the last one's grid.
   * → { luma, spread, diff, grid } (grid: brightness of each pixel, for the next comparison)
   */
  function measure(px, prev) {
    const n = px.length / 4, grid = new Float32Array(n); let sum = 0, sq = 0, d = 0;
    for (let i = 0; i < n; i++) { const y = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255; grid[i] = y; sum += y; sq += y * y; if (prev && prev.length === n) d += Math.abs(y - prev[i]); }
    const luma = sum / n, spread = Math.sqrt(Math.max(0, sq / n - luma * luma));
    return { luma, spread, diff: prev && prev.length === n ? d / n : null, grid };
  }

  return { T, blank, reset, frame, audio, alerts, measure };
})();
