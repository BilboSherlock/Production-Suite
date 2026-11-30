'use strict';
/* ===================================================================
   Story & treatment — MODEL
   The story-development documents a writer keeps beside the script
   (P.story): logline (kept in P.meta.logline, so the pitch deck shares
   it), premise, theme, genre, tone, comparables, audience and a
   one-page synopsis; the treatment and outline, built from the scenes'
   synopses; and writing goals (P.writing, kept apart so that this
   bookkeeping is never an undo step) — a daily word target, a log of
   words per day ({ 'YYYY-MM-DD': { start, end } }) and finished sprints.
   Pure functions: no DOM, no Store, no UI state. See js/mvvm.js.
   =================================================================== */

const StoryModel = (() => {
  /** [key, label, hint, rows] — the development fields, in the order a pitch document reads */
  const FIELDS = [
    ['logline', 'Logline', 'One sentence: who wants what, what stands in their way, and what is at stake.', 2],
    ['premise', 'Premise', 'The “what if…?” the story explores.', 2],
    ['theme', 'Theme', 'What the story is really about — the question it argues.', 2],
    ['genre', 'Genre', 'e.g. Psychological thriller, Coming-of-age drama', 1],
    ['tone', 'Tone', 'e.g. Wry, warm, unsettling', 1],
    ['comps', 'Comparables', 'Two or three titles it sits beside: “X meets Y”.', 1],
    ['audience', 'Audience', 'Who it is for, and where it lives (festival, streamer, stage…).', 1],
    ['synopsis', 'Synopsis', 'The whole story, beginning to end, in about a page.', 10],
  ];
  const KEYS = FIELDS.map(f => f[0]);
  const blank = () => ({ premise: '', theme: '', genre: '', tone: '', comps: '', audience: '', synopsis: '', treatmentIntro: '' });
  /** the story record, created and completed on first use */
  function ensure(P) { P.story = Object.assign(blank(), P.story || {}); return P.story; }
  /** the goals record → { goal, log, sprints } */
  function wr(P) { const w = P.writing = Object.assign({ goal: 1000, log: {}, sprints: [] }, P.writing || {}); if (!w.log || typeof w.log !== 'object') w.log = {}; if (!Array.isArray(w.sprints)) w.sprints = []; return w; }
  const get = (P, k) => k === 'logline' ? ((P.meta && P.meta.logline) || '') : (ensure(P)[k] || '');
  function set(P, k, v) {
    v = String(v ?? '');
    if (k === 'logline') { P.meta = P.meta || {}; P.meta.logline = v; return true; }
    if (!KEYS.includes(k) && k !== 'treatmentIntro') return false;
    ensure(P)[k] = v; return true;
  }
  const words = t => { t = String(t || '').trim(); return t ? t.split(/\s+/).length : 0; };
  /** how complete the development pack is → { done, total, missing: [labels] } */
  function completeness(P) {
    const missing = FIELDS.filter(([k]) => !get(P, k).trim()).map(f => f[1]);
    return { done: FIELDS.length - missing.length, total: FIELDS.length, missing };
  }

  /* ---------- treatment and outline (from the scenes) ---------- */
  /**
   * The outline, grouped by act → [{ act, scenes: [{ id, num, heading, synopsis, chars: [] }] }]
   * scenes: getScenes(P) (num, label, act, chars: Set); synopsis from P.sceneMeta
   */
  function outline(P, scenes) {
    const out = []; let cur = null;
    scenes.forEach(s => {
      const act = s.act || '';
      if (!cur || cur.act !== act) { cur = { act, scenes: [] }; out.push(cur); }
      cur.scenes.push({ id: s.id, num: s.num, heading: s.label || '', synopsis: ((P.sceneMeta || {})[s.id] || {}).synopsis || '', chars: s.chars ? [...s.chars.keys()] : [] });
    });
    return out;
  }
  /**
   * The treatment: prose built from the synopses, one paragraph per scene that has one,
   * under its act → { title, logline, intro, acts: [{ act, paras: [] }], missing: number of scenes with no synopsis }
   */
  function treatment(P, scenes) {
    const acts = outline(P, scenes).map(g => ({ act: g.act, paras: g.scenes.filter(s => s.synopsis.trim()).map(s => s.synopsis.trim()) })).filter(g => g.paras.length);
    return { title: P.title || 'Untitled', logline: get(P, 'logline'), intro: ensure(P).treatmentIntro || '', acts, missing: scenes.filter(s => !(((P.sceneMeta || {})[s.id] || {}).synopsis || '').trim()).length };
  }
  /** the treatment as plain text, for copying or a .txt download */
  function treatmentText(T) {
    const lines = [T.title.toUpperCase(), ''];
    if (T.logline) lines.push(T.logline, '');
    if (T.intro) lines.push(T.intro, '');
    T.acts.forEach(a => { if (a.act) lines.push(a.act.toUpperCase(), ''); a.paras.forEach(p => lines.push(p, '')); });
    return lines.join('\n').trim() + '\n';
  }

  /* ---------- writing goals ---------- */
  /** a local date as 'YYYY-MM-DD' */
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDays = (key, n) => { const [y, m, d] = key.split('-').map(Number), x = new Date(y, m - 1, d + n); return dayKey(x); };
  function setGoal(P, n) { n = Math.round(+n); if (!(n > 0) || n > 100000) return false; wr(P).goal = n; return true; }
  /**
   * Record the script's word count for a day: the first count of the day is its starting point.
   * → whether anything changed
   */
  function markDay(P, total, day) {
    const log = wr(P).log, e = log[day];
    if (!e) { log[day] = { start: total, end: total }; return true; }
    if (e.end === total) return false;
    e.end = total; if (total < e.start) e.start = Math.min(e.start, total);   // a cut never counts against the day
    return true;
  }
  /** words written on a day (never negative) */
  const written = (P, day) => { const e = wr(P).log[day]; return e ? Math.max(0, e.end - e.start) : 0; };
  /** today → { words, goal, pct, met } */
  function progress(P, day) { const g = wr(P).goal || 1000, w = written(P, day); return { words: w, goal: g, pct: Math.min(100, Math.round(w / g * 100)), met: w >= g }; }
  /** the run of days, ending today (or yesterday, if today isn't met yet), that met the goal */
  function streak(P, day) {
    const g = wr(P).goal || 1000; let d = written(P, day) >= g ? day : addDays(day, -1), n = 0;
    while (written(P, d) >= g) { n++; d = addDays(d, -1); }
    return n;
  }
  /** the last n days, oldest first → [{ day, words, met }] */
  function history(P, day, n = 14) { const g = wr(P).goal || 1000, out = []; for (let i = n - 1; i >= 0; i--) { const d = addDays(day, -i), w = written(P, d); out.push({ day: d, words: w, met: w >= g }); } return out; }
  /** a finished sprint → the record kept (the last 50) */
  function addSprint(P, { at, mins, words: w }) {
    const s = { at: +at || 0, mins: Math.max(1, Math.round(+mins || 0)), words: Math.max(0, Math.round(+w || 0)) }, list = wr(P).sprints;
    list.push(s); if (list.length > 50) list.splice(0, list.length - 50);
    return s;
  }
  /** sprint pace: words per minute, the best sprint and the total → { count, wpm, best } */
  function sprintStats(P) {
    const l = wr(P).sprints, mins = l.reduce((t, s) => t + s.mins, 0), w = l.reduce((t, s) => t + s.words, 0);
    return { count: l.length, wpm: mins ? Math.round(w / mins * 10) / 10 : 0, best: l.reduce((b, s) => Math.max(b, s.words), 0) };
  }

  return { FIELDS, KEYS, blank, ensure, wr, get, set, words, completeness, outline, treatment, treatmentText,
    dayKey, addDays, setGoal, markDay, written, progress, streak, history, addSprint, sprintStats };
})();
