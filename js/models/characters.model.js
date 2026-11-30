'use strict';
/* ===================================================================
   Characters — MODEL
   A writer's profile for every character (P.characters.list):
   { id, name (as cued in the script, in capitals), role, age, desc,
   want, need, flaw, ghost (backstory / wound), arc, voice, notes, img,
   color, x, y (place on the relationship map) } and the relationships
   between them (P.characters.rels: { id, a, b, kind, label }).
   Script statistics (speeches, words, scenes, first and last
   appearance) are worked out from the script, never stored.
   Pure functions: no DOM, no Store, no UI state. See js/mvvm.js.
   =================================================================== */

const CharactersModel = (() => {
  const ROLES = ['Protagonist', 'Antagonist', 'Deuteragonist', 'Love interest', 'Mentor', 'Ally', 'Foil', 'Supporting', 'Minor'];
  /** [key, label, hint] — the profile's writing fields */
  const FIELDS = [
    ['desc', 'Description', 'How they appear on the page when we first meet them.'],
    ['want', 'Want', 'The outer goal they chase.'],
    ['need', 'Need', 'What they actually need — often the opposite.'],
    ['flaw', 'Flaw', 'What stands in their own way.'],
    ['ghost', 'Backstory / wound', 'The past that shaped them.'],
    ['arc', 'Arc', 'Who they are at the start → who they become.'],
    ['voice', 'Voice', 'How they talk: rhythm, vocabulary, verbal tics.'],
    ['notes', 'Notes', ''],
  ];
  const TEXT = ['role', 'age', 'img', 'color', ...FIELDS.map(f => f[0])];
  /** [key, label, colour] */
  const REL_KINDS = [['family', 'Family', '#e8830c'], ['romance', 'Romance', '#d6409f'], ['friend', 'Friends', '#30a46c'], ['rival', 'Rivals / enemies', '#e5484d'],
    ['work', 'Work', '#0091ff'], ['mentor', 'Mentor / student', '#6e56cf'], ['other', 'Other', '#8a8f98']];
  const kindOf = k => REL_KINDS.find(r => r[0] === k) || REL_KINDS[REL_KINDS.length - 1];
  /** a cue as a name: capitals, without (V.O.), (CONT'D) or the dual-dialogue caret */
  const key = t => String(t || '').toUpperCase().replace(/\s*\(.*?\)\s*/g, ' ').replace(/\^/g, '').replace(/\s+/g, ' ').trim();

  function ensure(P) { const c = P.characters = P.characters || {}; if (!Array.isArray(c.list)) c.list = []; if (!Array.isArray(c.rels)) c.rels = []; return c; }
  const list = P => ensure(P).list;
  const rels = P => ensure(P).rels;
  const find = (P, id) => list(P).find(c => c.id === id) || null;
  const byName = (P, name) => { const k = key(name); return list(P).find(c => key(c.name) === k) || null; };
  const blank = name => ({ id: newId(), name: key(name), role: '', age: '', img: '', color: '', x: null, y: null, ...Object.fromEntries(FIELDS.map(f => [f[0], ''])) });

  /** a profile for a character (or the existing one) → the profile */
  function add(P, name) { const k = key(name); if (!k) return null; return byName(P, k) || (list(P).push(blank(k)), list(P)[list(P).length - 1]); }
  /** make sure every character who speaks in the script has a profile → how many were added */
  function sync(P, names) { let n = 0; names.forEach(nm => { if (key(nm) && !byName(P, nm)) { add(P, nm); n++; } }); return n; }
  function update(P, id, patch) {
    const c = find(P, id); if (!c) return false; let ch = false;
    for (const k of TEXT) if (k in patch) { const v = String(patch[k] ?? ''); if (k === 'role' && v && !ROLES.includes(v)) continue; if (c[k] !== v) { c[k] = v; ch = true; } }
    if ('name' in patch) { const v = key(patch.name); if (v && v !== c.name && !byName(P, v)) { c.name = v; ch = true; } }
    return ch;
  }
  /** remove a profile and its relationships (the character stays in the script) */
  function remove(P, id) { const C = ensure(P), n = C.list.length; C.list = C.list.filter(c => c.id !== id); C.rels = C.rels.filter(r => r.a !== id && r.b !== id); return C.list.length !== n; }
  function place(P, id, x, y) { const c = find(P, id); if (!c) return false; c.x = Math.round(+x || 0); c.y = Math.round(+y || 0); return true; }

  /* ---------- relationships ---------- */
  /** a relationship between two characters → it, or null (itself, unknown, or the pair is already linked) */
  function relate(P, a, b, kind = 'other', label = '') {
    if (a === b || !find(P, a) || !find(P, b)) return null;
    if (rels(P).some(r => (r.a === a && r.b === b) || (r.a === b && r.b === a))) return null;
    const r = { id: newId(), a, b, kind: kindOf(kind)[0], label: String(label || '') }; rels(P).push(r); return r;
  }
  function updateRel(P, id, patch) {
    const r = rels(P).find(x => x.id === id); if (!r) return false;
    if ('kind' in patch) r.kind = kindOf(patch.kind)[0]; if ('label' in patch) r.label = String(patch.label || ''); return true;
  }
  function unrelate(P, id) { const C = ensure(P), n = C.rels.length; C.rels = C.rels.filter(r => r.id !== id); return C.rels.length !== n; }
  /** a character's relationships → [{ rel, other }] */
  const relsOf = (P, id) => rels(P).filter(r => r.a === id || r.b === id).map(r => ({ rel: r, other: find(P, r.a === id ? r.b : r.a) })).filter(x => x.other);

  /* ---------- the script's numbers ---------- */
  /**
   * Who speaks, how much and where, from the script's blocks → Map(name → { speeches, words, scenes: [scene numbers], first, last })
   * Scenes are numbered in order; dialogue counts toward the last character cue.
   */
  function stats(blocks) {
    const out = new Map(); let scene = 0, cur = null;
    const of = n => out.get(n) || (out.set(n, { speeches: 0, words: 0, scenes: [], first: 0, last: 0 }), out.get(n));
    for (const b of blocks || []) {
      if (b.type === 'scene') { scene++; cur = null; continue; }
      if (b.type === 'character') {
        const n = key(b.text); cur = n || null; if (!n) continue;
        const s = of(n); s.speeches++; if (scene && s.scenes[s.scenes.length - 1] !== scene) s.scenes.push(scene);
        if (!s.first) s.first = scene || 1; s.last = scene || 1; continue;
      }
      if (b.type === 'dialogue' && cur) { const t = String(b.text || '').trim(); if (t) of(cur).words += t.split(/\s+/).length; continue; }
      if (b.type !== 'paren') cur = null;
    }
    return out;
  }
  /**
   * The cast list for the screen: every profile plus every speaking character, with their numbers,
   * most dialogue first → [{ id|null, name, profile|null, speeches, words, scenes, first, last, share }]
   */
  function roster(P) {
    const st = stats(P.blocks), total = [...st.values()].reduce((t, s) => t + s.words, 0) || 1, seen = new Set(), out = [];
    list(P).forEach(c => { const s = st.get(key(c.name)) || { speeches: 0, words: 0, scenes: [], first: 0, last: 0 }; seen.add(key(c.name)); out.push({ id: c.id, name: c.name, profile: c, ...s, share: Math.round(s.words / total * 1000) / 10 }); });
    st.forEach((s, n) => { if (!seen.has(n)) out.push({ id: null, name: n, profile: null, ...s, share: Math.round(s.words / total * 1000) / 10 }); });
    return out.sort((a, b) => b.words - a.words || b.speeches - a.speeches || a.name.localeCompare(b.name));
  }
  /** characters who share scenes with this one, most shared first → [{ name, scenes }] */
  function sharedScenes(P, name, scenes) {
    const k = key(name), cnt = new Map();
    scenes.forEach(s => { const names = [...(s.chars ? s.chars.keys() : [])].map(key); if (!names.includes(k)) return; names.forEach(n => { if (n !== k) cnt.set(n, (cnt.get(n) || 0) + 1); }); });
    return [...cnt].map(([n, c]) => ({ name: n, scenes: c })).sort((a, b) => b.scenes - a.scenes || a.name.localeCompare(b.name));
  }
  /** places on the map for profiles that have none: round a circle around (cx, cy) */
  function autoPlace(P, cx = 450, cy = 300, r = 220) {
    const l = list(P), todo = l.filter(c => c.x == null || c.y == null); if (!todo.length) return false;
    l.forEach((c, i) => { if (c.x == null || c.y == null) { const a = (i / l.length) * Math.PI * 2 - Math.PI / 2; c.x = Math.round(cx + r * Math.cos(a)); c.y = Math.round(cy + r * Math.sin(a)); } });
    return true;
  }
  /** lay every profile out on a circle again (most dialogue at the top) */
  function circle(P, order, cx = 450, cy = 300, r = 220) { const l = order.map(id => find(P, id)).filter(Boolean); l.forEach((c, i) => { const a = (i / l.length) * Math.PI * 2 - Math.PI / 2; c.x = Math.round(cx + r * Math.cos(a)); c.y = Math.round(cy + r * Math.sin(a)); }); return l.length > 0; }

  return { ROLES, FIELDS, TEXT, REL_KINDS, kindOf, key, ensure, list, rels, find, byName, add, sync, update, remove, place, relate, updateRel, unrelate, relsOf, stats, roster, sharedScenes, autoPlace, circle };
})();
