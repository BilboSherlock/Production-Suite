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
      dirty: list => Store.touchEpisodes(list),
    }, opts.fx || {});
    this.uiState('show', { tab: 'board', q: '', season: 0, kind: '', month: '', gq: '', gstatus: '', iq: '', istatus: 'Open', qq: '', qtag: '' });
  }
  /** screen state, read live: another ShowVM (the header's switcher) may have replaced the object */
  get f() { return this._ui.show; }
  get S() { return this.P.show; }
  get cur() { return ShowModel.cur(this.P); }
  get tab() { return ['board', 'list', 'calendar', 'guests', 'deals', 'ideas', 'library', 'hosts', 'bin'].includes(this.f.tab) ? this.f.tab : 'board'; }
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
  /** a new episode → it (opened). o: { kind, season, title, release }; from: 'format' (the open episode's), 'blank' or a template id */
  add(o = {}, from = 'format') {
    const e = this.commit(P => from && from !== 'format' && from !== true && from !== 'blank' ? ShowBook.fromTemplate(P.show, from, o, this._fx.blank, this._fx.now())
      : ShowModel.add(P.show, o, this._fx.blank, from && from !== 'blank' ? ShowModel.cur(P) : null, this._fx.now()));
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
  /* ---------- show records (js/models/showbook.model.js) ---------- */
  /** a change that may reach episodes other than the open one: fn returns those episodes (or an object with .episodes) */
  _rec(fn, quiet) { let r; this.commit(P => { r = fn(P.show); }, { quiet }); const eps = Array.isArray(r) ? r : r && r.episodes; if (eps) this._fx.dirty(eps); return r; }
  /** episodes not recorded yet, to book or place into → [episode] */
  get upcoming() { const rec = ShowModel.STAGES.indexOf('Recorded'); return this.all.filter(e => ShowModel.STAGES.indexOf(e.status) < rec); }
  get guestRows() { return ShowBook.guestRows(this.S, { q: this.f.gq, status: this.f.gstatus }); }
  /** episode guests with a name who are not on the guest list yet → how many */
  get unlisted() { const ids = new Set(this.S.guests.map(g => g.id)); return this.all.reduce((n, e) => n + e.data.podcast.guests.filter(g => g.name && g.name !== 'Guest Name' && !ids.has(g.showGuestId)).length, 0); }
  guestOf(id) { return this.S.guests.find(g => g.id === id) || null; }
  appearancesOf(id) { return ShowBook.appearances(this.S, id); }
  addGuest(o) { return this.commit(P => ShowBook.addGuest(P.show, o, this._fx.now())); }
  setGuest(id, k, v) { return this.commit(P => ShowBook.setGuest(P.show, id, k, v), { quiet: k !== 'status' }); }
  removeGuest(id) { return this._rec(S => ShowBook.removeGuest(S, id)); }
  /** book a show guest onto an episode → the episode's guest entry */
  book(id, eid) { const e = this.episode(eid); let g; this._rec(S => { g = ShowBook.book(S, id, e); return [e]; }); return g; }
  collectGuests() { return this._rec(S => ShowBook.collect(S, this._fx.now())); }
  pushProfile(id) { return this._rec(S => ShowBook.pushProfile(S, id)); }
  /** sponsor deals → [{ d, st }] */
  get dealRows() { return this.S.deals.map(d => ({ d, st: ShowBook.dealStats(this.S, d, this.today) })); }
  get dealTotals() { return ShowBook.dealTotals(this.S, this.today); }
  dealOf(id) { return this.S.deals.find(d => d.id === id) || null; }
  readsOf(id) { return ShowBook.reads(this.S, id); }
  addDeal(o) { return this.commit(P => ShowBook.addDeal(P.show, o, this._fx.now())); }
  setDeal(id, k, v) { return this.commit(P => ShowBook.setDeal(P.show, id, k, v), { quiet: !['reads', 'rate', 'start', 'end', 'invoiced', 'slot', 'duration'].includes(k) }); }
  removeDeal(id) { return this._rec(S => ShowBook.removeDeal(S, id)); }
  place(id, eid) { const e = this.episode(eid); let s; this._rec(S => { s = ShowBook.place(S, id, e); return [e]; }); return s; }
  markInvoiced(id) { return this.commit(P => ShowBook.invoiced(P.show, id)); }
  /** ideas backlog */
  get ideaList() { return ShowBook.ideas(this.S, { q: this.f.iq, status: this.f.istatus }); }
  get openIdeas() { return ShowBook.ideas(this.S, { status: 'Open' }); }
  get parked() { return ShowBook.parked(this.S); }
  addIdea(o) { return this.commit(P => ShowBook.addIdea(P.show, o, this._fx.now())); }
  setIdea(id, k, v) { return this.commit(P => ShowBook.setIdea(P.show, id, k, v), { quiet: ['title', 'notes'].includes(k) }); }
  removeIdea(id) { return this.commit(P => ShowBook.removeIdea(P.show, id)); }
  useIdea(id, eid) { const e = this.episode(eid); let s; this._rec(S => { s = ShowBook.useIdea(S, id, e); return [e]; }); return s; }
  keepParked(eid, segId) { const e = this.episode(eid); let i; this._rec(S => { i = ShowBook.keepParked(S, e, segId, this._fx.now()); return [e]; }); return i; }
  dismissParked(eid, segId) { const e = this.episode(eid); return this._rec(() => { ShowBook.dismissParked(e, segId); return [e]; }); }
  /** segment library & templates */
  get segments() { return this.S.segments; }
  get templates() { return this.S.templates; }
  saveSegment(seg) { return this.commit(P => ShowBook.saveSegment(P.show, seg)); }
  setSegment(id, k, v) { return this.commit(P => ShowBook.setSegment(P.show, id, k, v), { quiet: true }); }
  removeSegment(id) { return this.commit(P => ShowBook.removeSegment(P.show, id)); }
  insertSegment(id) { return this.commit(P => ShowBook.insertSegment(P.show, id, ShowModel.cur(P).data.podcast)); }
  saveTemplate(name, eid) { const e = eid ? this.episode(eid) : this.cur; return this.commit(P => ShowBook.saveTemplate(P.show, e, name, this._fx.now())); }
  setTemplate(id, k, v) { return this.commit(P => ShowBook.setTemplate(P.show, id, k, v), { quiet: true }); }
  removeTemplate(id) { return this.commit(P => ShowBook.removeTemplate(P.show, id)); }
  /** question bank */
  questionList(f = {}) { return ShowBook.questions(this.S, f); }
  get questionTags() { return ShowBook.questionTags(this.S); }
  addQuestion(text, tags) { return this.commit(P => ShowBook.addQuestion(P.show, text, tags)); }
  bankQuestions(text, tags) { return this.commit(P => ShowBook.bankQuestions(P.show, text, tags)); }
  setQuestion(id, k, v) { return this.commit(P => ShowBook.setQuestion(P.show, id, k, v), { quiet: true }); }
  removeQuestion(id) { return this.commit(P => ShowBook.removeQuestion(P.show, id)); }
  /** a bank question onto a guest of the open episode */
  askHere(id, guestId) { return this.commit(P => ShowBook.ask(P.show, id, ShowModel.cur(P).data.podcast.guests.find(g => g.id === guestId))); }
  /** an episode's publish checklist → { done, total } (js/models/podpost.model.js) */
  publishOf(e) {
    const d = { podcast: e.data.podcast, live: e.data.live }, pd = PodPost.ensure(Object.assign({}, PodcastModel.read(d)));
    return PodPost.progress(pd, { title: e.title, release: e.release, chapters: PodPost.chapters(pd, PodLiveModel.read(d).markers).list });
  }
  /* the open episode, from its own tabs */
  bookHere(id) { return this.book(id, this.cur.id); }
  adoptGuest(egId) { return this.commit(P => ShowBook.adopt(P.show, ShowModel.cur(P), egId, this._fx.now())); }
  placeHere(id) { return this.place(id, this.cur.id); }
  adoptRead(spId) { return this.commit(P => ShowBook.adoptRead(P.show, ShowModel.cur(P), spId, this._fx.now())); }
  useIdeaHere(id) { return this.useIdea(id, this.cur.id); }

  /** copy the linked projects in as episodes → how many episodes were added */
  combine(ids) { const src = this.linked.filter(p => ids.includes(p.id)).map(p => JSON.parse(JSON.stringify(p))); return this.commit(P => ShowModel.combine(P, src, this._fx.blank, this._fx.now())); }
}
