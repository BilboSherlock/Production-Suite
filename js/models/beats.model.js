'use strict';
/* ===================================================================
   Beat board — MODEL
   A free-form canvas of story beats (P.beats): cards placed anywhere
   { id, title, text, color, x, y, sceneId } and arrows between them
   { id, a, b, label } (cause → effect, set-up → pay-off). A beat can be
   sent to the script, which makes it a scene (its text becomes the
   scene's synopsis) and remembers the link. Beat-sheet templates lay
   out a structure's beats as starter cards. Pure functions: no DOM,
   no Store, no UI state. See js/mvvm.js.
   =================================================================== */

const BeatsModel = (() => {
  const W = 220, H = 132, GAP = 28;            // a card's size on the canvas, and the spacing a tidy-up uses
  const COLORS = ['', '#e5484d', '#f76b15', '#ca8a04', '#30a46c', '#0091ff', '#6e56cf', '#d6409f'];
  const FIELDS = ['title', 'text', 'color'];
  function ensure(P) { const b = P.beats = P.beats || {}; if (!Array.isArray(b.items)) b.items = []; if (!Array.isArray(b.links)) b.links = []; return b; }
  const items = P => ensure(P).items;
  const links = P => ensure(P).links;
  const find = (P, id) => items(P).find(b => b.id === id) || null;
  const round = n => Math.round(+n || 0);

  /** a new beat at (x, y) → the beat */
  function add(P, o = {}) {
    const b = { id: newId(), title: String(o.title || ''), text: String(o.text || ''), color: COLORS.includes(o.color) ? o.color : '', x: round(o.x), y: round(o.y), sceneId: '' };
    items(P).push(b); return b;
  }
  /** change a beat's title, text or colour → whether it changed */
  function update(P, id, patch) {
    const b = find(P, id); if (!b) return false; let ch = false;
    for (const k of FIELDS) if (k in patch) { const v = String(patch[k] ?? ''); if (k === 'color' && !COLORS.includes(v)) continue; if (b[k] !== v) { b[k] = v; ch = true; } }
    return ch;
  }
  function move(P, id, x, y) { const b = find(P, id); if (!b) return false; b.x = round(x); b.y = round(y); return true; }
  /** remove a beat and its arrows */
  function remove(P, id) {
    const B = ensure(P), n = B.items.length; B.items = B.items.filter(b => b.id !== id); B.links = B.links.filter(l => l.a !== id && l.b !== id);
    return B.items.length !== n;
  }
  /** a copy of a beat, just below and to the right of it → the copy */
  function duplicate(P, id) { const b = find(P, id); return b ? add(P, { title: b.title, text: b.text, color: b.color, x: b.x + 24, y: b.y + 24 }) : null; }

  /* ---------- arrows ---------- */
  /** an arrow from beat a to beat b → the arrow, or null (itself, unknown, or already there in either direction) */
  function link(P, a, b, label = '') {
    if (a === b || !find(P, a) || !find(P, b)) return null;
    if (links(P).some(l => (l.a === a && l.b === b) || (l.a === b && l.b === a))) return null;
    const l = { id: newId(), a, b, label: String(label || '') }; links(P).push(l); return l;
  }
  function unlink(P, id) { const B = ensure(P), n = B.links.length; B.links = B.links.filter(l => l.id !== id); return B.links.length !== n; }
  function setLinkLabel(P, id, label) { const l = links(P).find(x => x.id === id); if (!l) return false; l.label = String(label || ''); return true; }

  /* ---------- layout ---------- */
  /** the area the beats cover → { x, y, w, h } (an empty board → a card-sized area at 0,0) */
  function bounds(P) {
    const l = items(P); if (!l.length) return { x: 0, y: 0, w: W, h: H };
    const x0 = Math.min(...l.map(b => b.x)), y0 = Math.min(...l.map(b => b.y)), x1 = Math.max(...l.map(b => b.x + W)), y1 = Math.max(...l.map(b => b.y + H));
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  /** where a new beat goes: to the right of the right-most beat on the top row of the board */
  function nextSpot(P) { const l = items(P); if (!l.length) return { x: 40, y: 40 }; const top = Math.min(...l.map(b => b.y)), row = l.filter(b => b.y < top + H); return { x: Math.max(...row.map(b => b.x)) + W + GAP, y: top }; }
  /** tidy: keep the reading order (top-to-bottom rows, then left-to-right) and snap into a grid `cols` wide */
  function tidy(P, cols = 5) {
    const l = [...items(P)].sort((a, b) => (Math.round(a.y / H) - Math.round(b.y / H)) || (a.x - b.x));
    l.forEach((b, i) => { b.x = 40 + (i % cols) * (W + GAP); b.y = 40 + Math.floor(i / cols) * (H + GAP + 20); });
    return l.length > 0;
  }
  /** the beats in reading order (rows, then left to right) */
  const ordered = P => [...items(P)].sort((a, b) => (Math.round(a.y / H) - Math.round(b.y / H)) || (a.x - b.x));
  /**
   * A beat-sheet template (a structure's beats from CardsModel.STRUCTURES) laid out as starter cards in rows of `cols`,
   * below whatever is on the board → the new beats
   */
  function fromTemplate(P, struct, cols = 5) {
    if (!struct || !Array.isArray(struct.beats)) return [];
    const y0 = items(P).length ? bounds(P).y + bounds(P).h + 80 : 40, made = [];
    struct.beats.forEach(([name, pc], i) => made.push(add(P, { title: name, text: '', color: '', x: 40 + (i % cols) * (W + GAP), y: y0 + Math.floor(i / cols) * (H + GAP + 20) })));
    made.forEach((b, i) => { if (i) link(P, made[i - 1].id, b.id); });
    return made;
  }

  /* ---------- to the script ---------- */
  /**
   * Make a beat a scene: a heading (the title in capitals, or a placeholder) and an empty line, at block index `at`
   * (default: the end); the beat's text becomes the scene's synopsis → the heading block, or null
   * fx: newBlock(P, type) → block;  defType(mode) → the first line's type
   */
  function toScene(P, id, at, fx) {
    const b = find(P, id); if (!b) return null;
    const head = fx.newBlock(P, 'scene'), line = fx.newBlock(P, fx.defType(P.mode));
    head.text = (b.title || '').toUpperCase();
    P.blocks.splice(at == null ? P.blocks.length : at, 0, head, line);
    P.sceneMeta = P.sceneMeta || {}; const m = P.sceneMeta[head.id] = P.sceneMeta[head.id] || {};
    if (b.text) m.synopsis = b.text; if (b.color) m.color = b.color;
    b.sceneId = head.id;
    return head;
  }
  /** forget scene links whose scene is gone (sceneIds: the scenes that still exist) */
  function prune(P, sceneIds) { let n = 0; items(P).forEach(b => { if (b.sceneId && !sceneIds.has(b.sceneId)) { b.sceneId = ''; n++; } }); return n; }

  return { W, H, GAP, COLORS, ensure, items, links, find, add, update, move, remove, duplicate, link, unlink, setLinkLabel, bounds, nextSpot, tidy, ordered, fromTemplate, toScene, prune };
})();
