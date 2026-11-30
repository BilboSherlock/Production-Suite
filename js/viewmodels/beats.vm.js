'use strict';
/* ===================================================================
   Beat board — VIEW MODEL. The beats and arrows, the selected beat,
   arrow-drawing mode and the canvas's pan and zoom.
   UI state: UI.beats { sel, linkFrom, x, y, z }. No DOM. See js/mvvm.js.
   =================================================================== */

class BeatsVM extends ViewModel {
  /**
   * @param {object} [opts]  see ViewModel; plus opts.fx (defaults use the app):
   *   scenes(P);  newBlock(P, type);  defType(mode)
   */
  constructor(opts = {}) {
    super(opts);
    this._fx = Object.assign({ scenes: P => getScenes(P), newBlock: (P, t) => ScriptModel.newBlock(P, t), defType: m => ScriptModel.defType(m) }, opts.fx || {});
    this.uiState('beats', { sel: '', linkFrom: '', x: 0, y: 0, z: 1 });
  }
  /** read live, so another instance (which re-creates UI.beats) never leaves this one with a stale copy */
  get ui() { return this._ui.beats; }
  get items() { return BeatsModel.items(this.P); }
  get links() { return BeatsModel.links(this.P); }
  get colors() { return BeatsModel.COLORS; }
  get structures() { return CardsModel.STRUCTURES; }
  get selected() { return BeatsModel.find(this.P, this.ui.sel); }
  get linkFrom() { return this.ui.linkFrom; }
  /** scene number and heading for beats that became scenes → Map(sceneId → { num, label }) */
  get sceneInfo() { const m = new Map(); this._fx.scenes(this.P).forEach(s => m.set(s.id, { num: s.num, label: s.label })); return m; }
  get view() { return { x: this.ui.x, y: this.ui.y, z: this.ui.z }; }

  /* ---------- UI ---------- */
  select(id) { if (this.ui.linkFrom && id && id !== this.ui.linkFrom) { const l = this.commit(P => BeatsModel.link(P, this.ui.linkFrom, id)); this.ui.linkFrom = ''; this.ui.sel = id; this.notify(); return l ? 'linked' : 'exists'; } this.ui.sel = id || ''; this.notify(); return 'selected'; }
  startLink(id) { this.ui.linkFrom = id; this.ui.sel = id; this.notify(); }
  cancelLink() { if (!this.ui.linkFrom) return; this.ui.linkFrom = ''; this.notify(); }
  /** pan / zoom (not redrawn: the view moves the canvas itself) */
  setView(x, y, z) { Object.assign(this.ui, { x: Math.round(x), y: Math.round(y), z: Math.max(.3, Math.min(2, z)) }); }

  /* ---------- commands ---------- */
  add(x, y) { const at = x == null ? BeatsModel.nextSpot(this.P) : { x, y }; const b = this.commit(P => BeatsModel.add(P, at)); this.ui.sel = b.id; this.notify(); return b; }
  update(id, patch, quiet = true) { return this.commit(P => BeatsModel.update(P, id, patch), { quiet }); }
  move(id, x, y) { return this.commit(P => BeatsModel.move(P, id, x, y), { quiet: true }); }
  /** a drag finished: record it and redraw the arrows */
  moved() { this.notify(); }
  duplicate(id) { const b = this.commit(P => BeatsModel.duplicate(P, id)); if (b) { this.ui.sel = b.id; this.notify(); } return b; }
  remove(id) { if (this.ui.sel === id) this.ui.sel = ''; return this.commit(P => BeatsModel.remove(P, id)); }
  unlink(id) { return this.commit(P => BeatsModel.unlink(P, id)); }
  setLinkLabel(id, v) { return this.commit(P => BeatsModel.setLinkLabel(P, id, v)); }
  tidy() { return this.commit(P => BeatsModel.tidy(P)); }
  template(k) { return this.commit(P => BeatsModel.fromTemplate(P, CardsModel.STRUCTURES[k])); }
  /** make a beat a scene at the end of the script → the heading block */
  toScene(id) { return this.commit(P => BeatsModel.toScene(P, id, null, this._fx)); }
  /** every beat not yet in the script, in reading order, becomes a scene → how many */
  allToScenes() { return this.commit(P => { let n = 0; BeatsModel.ordered(P).forEach(b => { if (!b.sceneId) { BeatsModel.toScene(P, b.id, null, this._fx); n++; } }); return n; }); }
  /** forget links to scenes that were deleted */
  prune() { const ids = new Set(this._fx.scenes(this.P).map(s => s.id)); if (BeatsModel.items(this.P).some(b => b.sceneId && !ids.has(b.sceneId))) this.commit(P => BeatsModel.prune(P, ids), { quiet: true }); }
}
