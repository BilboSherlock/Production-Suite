'use strict';
/* ===================================================================
   Characters — VIEW MODEL. The roster with script numbers, the open
   profile, the relationship map and the dialogue chart.
   UI state: UI.chars { tab: 'profiles' | 'map' | 'stats', sel }.
   No DOM. See js/mvvm.js.
   =================================================================== */

class CharactersVM extends ViewModel {
  /** @param {object} [opts]  see ViewModel; plus opts.fx (defaults use the app): scenes(P) */
  constructor(opts = {}) {
    super(opts);
    this._fx = Object.assign({ scenes: P => getScenes(P) }, opts.fx || {});
    this.uiState('chars', { tab: 'profiles', sel: '' });
  }
  /** read live, so another instance (which re-creates UI.chars) never leaves this one with a stale copy */
  get ui() { return this._ui.chars; }
  get tab() { return this.ui.tab; }
  setTab(t) { this.setUi('chars', { tab: t }); }
  get roster() { return CharactersModel.roster(this.P); }
  get rels() { return CharactersModel.rels(this.P); }
  get profiles() { return CharactersModel.list(this.P); }
  get roles() { return CharactersModel.ROLES; }
  get fields() { return CharactersModel.FIELDS; }
  get kinds() { return CharactersModel.REL_KINDS; }
  /** the open profile (the first one when none is chosen) */
  get selected() { const P = this.P; return CharactersModel.find(P, this.ui.sel) || (this.roster.find(r => r.profile) || {}).profile || null; }
  select(id) { this.setUi('chars', { sel: id }); }
  /** the open profile's numbers, relationships and scene partners */
  get detail() {
    const c = this.selected; if (!c) return null; const r = this.roster.find(x => x.id === c.id);
    return { c, stats: r, rels: CharactersModel.relsOf(this.P, c.id), partners: CharactersModel.sharedScenes(this.P, c.name, this._fx.scenes(this.P)).slice(0, 8) };
  }
  /** speaking characters in the script without a profile yet */
  get missing() { const P = this.P; return [...CharactersModel.stats(P.blocks).keys()].filter(n => !CharactersModel.byName(P, n)); }

  /* ---------- commands ---------- */
  /** a profile for everyone who speaks (and places on the map) → how many were added */
  syncFromScript() { const names = this.missing; if (!names.length) return 0; return this.commit(P => { const n = CharactersModel.sync(P, names); CharactersModel.autoPlace(P); return n; }); }
  add(name) { const c = this.commit(P => { const x = CharactersModel.add(P, name); CharactersModel.autoPlace(P); return x; }); if (c) this.select(c.id); return c; }
  /** typing: quiet; a choice (role, colour, picture): redraw */
  update(id, patch, quiet = true) { return this.commit(P => CharactersModel.update(P, id, patch), { quiet }); }
  remove(id) { if (this.ui.sel === id) this.ui.sel = ''; return this.commit(P => CharactersModel.remove(P, id)); }
  place(id, x, y) { return this.commit(P => CharactersModel.place(P, id, x, y), { quiet: true }); }
  placed() { this.notify(); }
  relate(a, b, kind, label) { return this.commit(P => CharactersModel.relate(P, a, b, kind, label)); }
  updateRel(id, patch) { return this.commit(P => CharactersModel.updateRel(P, id, patch)); }
  unrelate(id) { return this.commit(P => CharactersModel.unrelate(P, id)); }
  /** lay the map out again in a circle, most dialogue at the top */
  arrange() { const order = this.roster.filter(r => r.id).map(r => r.id); return this.commit(P => CharactersModel.circle(P, order)); }
}
