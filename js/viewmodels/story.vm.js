'use strict';
/* ===================================================================
   Story & treatment — VIEW MODEL. The development fields, the
   outline and treatment built from the scenes, and writing goals.
   UI state: UI.storyTab ('develop' | 'outline' | 'treatment' | 'goals').
   No DOM. See js/mvvm.js.
   =================================================================== */

class StoryVM extends ViewModel {
  /**
   * @param {object} [opts]  see ViewModel; plus opts.fx (defaults use the app):
   *   scenes(P);  words(P) → the script's word count;  today() → 'YYYY-MM-DD'
   */
  constructor(opts = {}) {
    super(opts);
    this._fx = Object.assign({ scenes: P => getScenes(P), words: P => ScriptModel.stats(P).words, today: () => StoryModel.dayKey() }, opts.fx || {});
  }
  static TABS = [['develop', 'Development', 'book'], ['outline', 'Outline', 'rows'], ['treatment', 'Treatment', 'file'], ['goals', 'Goals & sprints', 'target']];
  get tab() { const t = this._ui.storyTab; return StoryVM.TABS.some(x => x[0] === t) ? t : 'develop'; }
  setTab(t) { this._ui.storyTab = t; this.notify(); }

  get fields() { return StoryModel.FIELDS.map(([k, label, hint, rows]) => ({ k, label, hint, rows, value: StoryModel.get(this.P, k), words: StoryModel.words(StoryModel.get(this.P, k)) })); }
  get completeness() { return StoryModel.completeness(this.P); }
  get scenes() { return this._fx.scenes(this.P); }
  get outline() { return StoryModel.outline(this.P, this.scenes); }
  get treatment() { return StoryModel.treatment(this.P, this.scenes); }
  get treatmentText() { return StoryModel.treatmentText(this.treatment); }
  get intro() { return StoryModel.ensure(this.P).treatmentIntro || ''; }

  /* ---------- goals ---------- */
  /** record today's word count (quietly: it is bookkeeping, not an edit to redraw for) → whether it changed */
  markToday() { const P = this.P, w = this._fx.words(P), day = this._fx.today(); if (!StoryModel.markDay(P, w, day)) return false; this._store.touch(); return true; }
  get today() { return this._fx.today(); }
  get progress() { return StoryModel.progress(this.P, this.today); }
  get streak() { return StoryModel.streak(this.P, this.today); }
  get history() { return StoryModel.history(this.P, this.today, 14); }
  get goal() { return StoryModel.wr(this.P).goal; }
  get sprints() { return [...StoryModel.wr(this.P).sprints].reverse(); }
  get sprintStats() { return StoryModel.sprintStats(this.P); }
  get words() { return this._fx.words(this.P); }

  /* ---------- commands ---------- */
  /** typing: quiet */
  set(k, v) { return this.commit(P => StoryModel.set(P, k, v), { quiet: true }); }
  setIntro(v) { return this.commit(P => StoryModel.set(P, 'treatmentIntro', v), { quiet: true }); }
  setSynopsis(sceneId, v) { return this.commit(P => CardsModel.setSynopsis(P, sceneId, v), { quiet: true }); }
  setGoal(n) { return this.commit(P => StoryModel.setGoal(P, n)); }
  addSprint(s) { return this.commit(P => StoryModel.addSprint(P, s)); }
}
