'use strict';
/* ===================================================================
   Shows & episodes — VIEW MODEL. No DOM. See js/mvvm.js.
   The Episodes page (pipeline board, list, release calendar, hosts, bin)
   and the episode switcher. Rules: js/models/show.model.js.
   =================================================================== */

class ShowVM extends ViewModel {
  /**
   * @param {object} [opts]  see ViewModel; plus opts.fx:
   *   blank() → fresh episode sections;  now() → ms;  today() → YYYY-MM-DD;
   *   remember(pid, epId) — keep the open episode on this device;  projects() → { id: project }
   */
  constructor(opts = {}) {
    super(opts);
    this._fx = Object.assign({
      blank: () => epBlank(this.P.mode), now: () => Date.now(), today: () => localISODate(),
      remember: (pid, id) => { try { localStorage.setItem('sb-ep:' + pid, id); } catch (e) { } }, projects: () => Store.projects,
    }, opts.fx || {});
    this.uiState('show', { tab: 'board', q: '', season: 0, kind: '', month: '' });
  }
  /** screen state, read live: another ShowVM (the header's switcher) may have replaced the object */
  get f() { return this._ui.show; }
  get S() { return this.P.show; }
  get cur() { return ShowModel.cur(this.P); }
  get tab() { return ['board', 'list', 'calendar', 'hosts', 'bin'].includes(this.f.tab) ? this.f.tab : 'board'; }
  get today() { return this._fx.today(); }
  get month() { return /^\d{4}-\d{2}$/.test(this.f.month) ? this.f.month : this.today.slice(0, 7); }
  get filter() { return { q: this.f.q, season: this.S.numbering === 'seasons' ? this.f.season : 0, kind: this.f.kind }; }

  /* ---------- what the view shows ---------- */
  code(e) { return ShowModel.code(this.S, e); }
  label(e) { return ShowModel.label(this.S, e); }
  get all() { return ShowModel.order(this.S); }
  get board() { return ShowModel.board(this.S, this.filter); }
  /** the list → [{ e, code, hosts, guests, mins }] */
  get rows() {
    return ShowModel.list(this.S, this.filter).map(e => {
      const L = ShowModel.lineup(this.S, e), pd = PodcastModel.read({ podcast: e.data.podcast });
      return { e, code: this.code(e), hosts: L.hosts, guests: L.guests, mins: Math.round(PodcastModel.isFree(pd) ? (pd.target || 0) : PodcastModel.plannedMin(pd)) };
    });
  }
  get countText() { const n = ShowModel.live(this.S).length, m = ShowModel.list(this.S, this.filter).length; return m === n ? `${n} episode${n === 1 ? '' : 's'}` : `${m} of ${n}`; }
  get stats() { return ShowModel.stats(this.S); }
  get plan() { return ShowModel.plan(this.S, this.today); }
  get calendar() { return ShowModel.month(this.S, this.month); }
  get seasons() { return ShowModel.seasons(this.S); }
  get roster() { return this.S.roster; }
  get bin() { return ShowModel.bin(this.S); }
  episode(id) { return ShowModel.find(this.S, id); }
  lineup(e) { return ShowModel.lineup(this.S, e); }
  hostsOf(e) { return ShowModel.hostsOf(this.S, e); }
  /** how many episodes a host is on */
  appearances(hostId) { return ShowModel.live(this.S).filter(e => ShowModel.hostsOf(this.S, e).some(h => h.id === hostId)).length; }
  /** people in Cast & guests not on the roster yet → [{ id, name }] */
  get castNotOnRoster() { const on = new Set(this.S.roster.map(h => h.personId).filter(Boolean)); return (this.P.people || []).filter(p => p.name && !on.has(p.id)).map(p => ({ id: p.id, name: p.name, role: p.role })); }
  /** other podcast projects in the same series (made before shows), to combine into this one */
  get linked() { const sid = this.P.series && this.P.series.id; return sid ? Object.values(this._fx.projects()).filter(p => p !== this.P && p.mode === this.P.mode && p.series && p.series.id === sid && !(this.S.combined || []).includes(p.id)) : []; }

  /* ---------- screen state ---------- */
  setTab(t) { this.setUi('show', { tab: t }); }
  setFilter(patch) { this.setUi('show', patch); }
  shiftMonth(k) { this.setUi('show', { month: k ? ShowModel.shiftMonth(this.month, k) : '' }); }

  /* ---------- commands ---------- */
  /** open an episode on this device (not a change to the show) → true */
  select(id) { if (!ShowModel.select(this.P, id)) return false; this._fx.remember(this.P.id, id); this.notify(); return true; }
  /** a new episode → it (opened). o: { kind, season, title, release }; fromFormat: start from the open episode's format */
  add(o = {}, fromFormat = true) {
    const e = this.commit(P => ShowModel.add(P.show, o, this._fx.blank, fromFormat ? ShowModel.cur(P) : null, this._fx.now()));
    this.select(e.id); return e;
  }
  set(id, k, v) { const e = this.episode(id); return this.commit(() => ShowModel.update(e, k, v), { quiet: ['title', 'summary'].includes(k) }); }
  /** move an episode one stage along the pipeline (k = 1 or -1) */
  step(id, k) { const e = this.episode(id), i = ShowModel.STAGES.indexOf(e.status) + k; return i >= 0 && i < ShowModel.STAGES.length ? this.set(id, 'status', ShowModel.STAGES[i]) : false; }
  duplicate(id) { return this.commit(P => ShowModel.duplicate(P.show, id, this._fx.now())); }
  remove(id) { return this.commit(P => ShowModel.remove(P.show, id, this._fx.now())); }
  restore(id) { return this.commit(P => ShowModel.restore(P.show, id)); }
  emptyBin() { return this.commit(P => ShowModel.purge(P.show, this._fx.now(), true)); }
  renumber(season) { return this.commit(P => ShowModel.renumber(P.show, season)); }
  setNumbering(v) { return this.commit(P => ShowModel.setNumbering(P.show, v)); }
  setCadence(d) { return this.commit(P => ShowModel.setCadence(P.show, d)); }
  addHost(o) { return this.commit(P => ShowModel.addHost(P.show, o)); }
  setHost(id, k, v) { return this.commit(P => ShowModel.setHost(P.show, id, k, v), { quiet: k === 'name' }); }
  removeHost(id) { return this.commit(P => ShowModel.removeHost(P.show, id)); }
  setOnEpisode(id, hostId, on) { const e = this.episode(id); return this.commit(P => ShowModel.setOnEpisode(P.show, e, hostId, on)); }
  followRegulars(id) { const e = this.episode(id); return this.commit(() => ShowModel.followRegulars(e)); }
  /** copy the linked projects in as episodes → how many episodes were added */
  combine(ids) { const src = this.linked.filter(p => ids.includes(p.id)).map(p => JSON.parse(JSON.stringify(p))); return this.commit(P => ShowModel.combine(P, src, this._fx.blank, this._fx.now())); }
}
