'use strict';
/* ===================================================================
   Podcast planner — VIEW MODEL
   The episode planner's tabs: rundown (or freeflow topics), cameras &
   set for a filmed show, guest prep, sponsor reads, studio gear, and
   show notes & chapters. What each tab shows, and every change the
   producer can make. No DOM.
   =================================================================== */

class PodcastVM extends ViewModel {
  /**
   * @param {object} [opts] see ViewModel; plus
   *   fx   app helpers, replaceable in tests: nDays(P), audioKit() (starter gear items), gearCats(), gearStatuses(),
   *        budgetCats() ({ gear category: budget category }), series(P) ("Show · S1E4" or ''), markers(P) (the saved recording's markers)
   */
  constructor(opts = {}) {
    super(opts);
    this._fx = Object.assign({
      nDays: P => (P.days || []).length,
      audioKit: () => starterPodcastGear(),
      gearCats: () => PODCAST_GEAR_CATS, gearStatuses: () => PODCAST_GEAR_STATUS, budgetCats: () => PODCAST_GEAR_BUDGET,
      series: P => P.series ? `${P.series.name} · ${epCode(P.series)}` : '',
      markers: P => PodLiveModel.read(P).markers,
      episode: P => P.show ? ShowModel.cur(P) : null,
      hosts: P => P.show ? ShowModel.hostsOf(P.show, ShowModel.cur(P)) : [],
      now: () => Date.now(),
    }, opts.fx || {});
    this.gearUi = this.uiState('podGear', { q: '', status: '' });
  }
  /** the plan, read only */
  get pd() { return PodcastModel.read(this.P); }
  /** change the plan: fn(pd, P); quiet = save without redrawing (typing) */
  _do(fn, quiet = false) { return this.commit(P => fn(PodPost.ensure(PodcastModel.ensure(P)), P), { quiet }); }
  /** the plan with the post sections filled in, read only */
  get post() { return PodPost.ensure(Object.assign({}, this.pd)); }

  /* ---------- the show ---------- */
  get isFree() { return PodcastModel.isFree(this.pd); }
  get isVideo() { return PodcastModel.isVideo(this.pd); }
  get format() { return this.pd.format; }
  get medium() { return this.pd.medium; }
  get target() { return this.pd.target; }
  get summary() { return PodcastModel.summary(this.pd); }
  get formats() { return PodcastModel.FORMATS; }
  get media() { return PodcastModel.MEDIA; }
  setFormat(k) { this._do(pd => PodcastModel.setFormat(pd, k)); }
  setMedium(k) { this._do(pd => { PodcastModel.setMedium(pd, k); if (k === 'video' && !pd.video.cameras.length) PodcastModel.starterCameras(pd); }); if (k !== 'video' && this.tab === 'video') this.setTab('rundown'); }
  setTarget(m) { this._do(pd => PodcastModel.setTarget(pd, m)); }

  /* ---------- tabs ---------- */
  get tabs() {
    const pd = this.pd;
    return [['rundown', this.isFree ? `Topics & clock (${PodcastModel.active(pd).length})` : 'Rundown & clock'], ...(this.isVideo ? [['video', `Cameras & set (${pd.video.cameras.length})`]] : []),
      ['guests', `Guest prep (${pd.guests.length})`], ['sponsors', `Sponsor reads (${pd.sponsors.length})`], ['gear', `Gear & ${this.isVideo ? 'cameras' : 'mics'} (${pd.gear.length})`], ['notes', 'Show notes & chapters'],
      ['post', 'Post-production'], ['publish', `Publish ${this.publishProgress.done}/${this.publishProgress.total}`]];
  }
  get tab() { const t = this._ui.podTab || 'rundown'; return this.tabs.some(([k]) => k === t) ? t : 'rundown'; }
  setTab(k) { this._ui.podTab = k; this.notify(); }

  /* ---------- rundown / topics ---------- */
  get rundown() { return this.pd.rundown; }
  /** each segment with its planned start (minutes) */
  get rows() { const tm = PodLiveModel.timing(this.rundown).rows; return this.rundown.map((s, i) => ({ seg: s, idx: i, start: tm[i].start, last: i === this.rundown.length - 1 })); }
  get plannedMin() { return PodcastModel.plannedMin(this.pd); }
  get runLength() { return PodcastModel.runLength(this.pd); }
  /** freeflow: topics grouped by priority */
  get groups() { return PodcastModel.byPriority(this.pd); }
  /** freeflow: minutes of must-cover topics beyond the target */
  get overBooked() { return PodcastModel.overBooked(this.pd); }
  get templates() { return PodcastModel.templates(); }
  get guests() { return this.pd.guests; }
  get sponsors() { return this.pd.sponsors; }
  addSegment(o) { return this._do(pd => PodcastModel.addSegment(pd, o)); }
  useTemplate(key) { return this._do(pd => PodcastModel.applyTemplate(pd, key)); }
  /** change a segment field; text fields are saved quietly, the rest redraw */
  setSeg(id, k, v) { const quiet = !['dur', 'status', 'priority', 'guestId', 'sponsorId'].includes(k); return this._do(pd => { const s = pd.rundown.find(x => x.id === id); return !!s && PodcastModel.updateSegment(s, k, v); }, quiet); }
  moveSeg(i, d) { return this._do(pd => PodcastModel.moveSegment(pd, i, d)); }
  removeSeg(id) { return this._do(pd => PodcastModel.removeSegment(pd, id)); }
  get rundownText() { return PodcastModel.rundownText(this.P, this.pd); }
  get rundownCsv() { return PodcastModel.rundownCsv(this.pd); }

  /* ---------- guests & sponsors ---------- */
  addGuest() { return this._do(pd => PodcastModel.addGuest(pd)); }
  setGuest(id, k, v) { return this._do(pd => { const g = pd.guests.find(x => x.id === id); return !!g && PodcastModel.updateGuest(g, k, v); }, k !== 'release'); }
  removeGuest(id) { this._do(pd => PodcastModel.removeGuest(pd, id)); }
  get guestsDigest() { return PodcastModel.guestsDigest(this.pd); }
  addSponsor() { return this._do(pd => PodcastModel.addSponsor(pd)); }
  setSponsor(id, k, v) { return this._do(pd => { const s = pd.sponsors.find(x => x.id === id); return !!s && PodcastModel.updateSponsor(s, k, v); }, !['recorded', 'slot', 'duration'].includes(k)); }
  removeSponsor(id) { this._do(pd => PodcastModel.removeSponsor(pd, id)); }
  get sponsorsText() { return PodcastModel.sponsorsText(this.pd); }

  /* ---------- cameras & set ---------- */
  get video() { return this.pd.video; }
  get cameras() { return this.pd.video.cameras; }
  addCamera() { return this._do(pd => PodcastModel.addCamera(pd)); }
  setCamera(id, k, v) { return this._do(pd => { const c = pd.video.cameras.find(x => x.id === id); return !!c && PodcastModel.updateCamera(c, k, v); }, k !== 'shot'); }
  removeCamera(id) { this._do(pd => PodcastModel.removeCamera(pd, id)); }
  setVideo(k, v) { return this._do(pd => PodcastModel.updateVideo(pd, k, v), !['aspect', 'iso', 'clips'].includes(k)); }
  get cameraText() { return PodcastModel.cameraText(this.P, this.pd); }
  /** segments with on-screen graphics (for the graphics list) */
  get graphics() { return this.rundown.filter(s => s.status !== 'Cut' && s.gfx).map(s => ({ seg: s, items: s.gfx.split('\n').filter(Boolean) })); }

  /* ---------- gear ---------- */
  get nDays() { return this._fx.nDays(this.P); }
  get gearCats() { return this._fx.gearCats(); }
  get gearStatuses() { return this._fx.gearStatuses(); }
  get gear() { return this.pd.gear; }
  get gearFilter() { return this.gearUi; }
  setGearFilter(patch) { this.setUi('podGear', patch); }
  /** the filtered gear, by category: [{ cat, items }] */
  get gearGroups() { const rows = PodcastModel.filterGear(this.gear, this.gearUi.q, this.gearUi.status); return this.gearCats.map(cat => ({ cat, items: rows.filter(g => g.cat === cat) })).filter(g => g.items.length); }
  get gearStats() { return PodcastModel.gearStats(this.pd, this.nDays); }
  gearCost(g) { return PodcastModel.gearCost(g, this.nDays); }
  gearDays(g) { return PodcastModel.gearDays(g, this.nDays); }
  get gearSources() { return ['Owned', ...new Set(this.gear.map(g => g.source).filter(x => x && x !== 'Owned'))]; }
  addGear(cat) { return this._do(pd => PodcastModel.addGear(pd, cat)); }
  /** typing in the gear table: saved quietly; the status redraws */
  setGear(id, k, v) { return this._do(pd => { const g = pd.gear.find(x => x.id === id); return !!g && PodcastModel.updateGear(g, k, v); }, k !== 'status'); }
  duplicateGear(id) { this._do(pd => PodcastModel.duplicateGear(pd, id)); }
  removeGear(id) { this._do(pd => PodcastModel.removeGear(pd, id)); }
  /** add the audio or the video starter kit; returns how many items */
  addKit(kind) { return this._do(pd => PodcastModel.addKit(pd, kind === 'video' ? PodcastModel.videoKit() : this._fx.audioKit())); }
  /** budget lines for rented gear; returns how many (0 = nothing with a day rate) */
  toBudget() { return this.gear.some(g => (+g.rate || 0) > 0) ? this._do((pd, P) => PodcastModel.syncBudget(P, pd, this._fx.budgetCats(), this.nDays)) : 0; }
  get packRows() { return PodcastModel.packRows(this.pd, this.gearCats); }
  get rentals() { return PodcastModel.rentals(this.pd, this.nDays); }
  get gearCsv() { return PodcastModel.gearCsv(this.pd, this.nDays); }

  /* ---------- show notes ---------- */
  get notes() { return this.pd.notes; }
  /** typing in the notes: saved quietly (the view refreshes the preview itself) */
  setNote(k, v) { if (!PodcastModel.NOTE_FIELDS.includes(k)) return false; this._do(pd => { pd.notes[k] = v; }, true); return true; }
  get markers() { return this._fx.markers(this.P) || []; }
  /** chapters: from the recording when it has segment markers, else from the plan — { source, list } */
  get chapters() { return PodPost.chapters(this.post, this.markers); }
  get chapterText() { return PodcastModel.chapterText(this.chapters.list); }
  get chapterProblems() { return PodPost.chapterProblems(this.chapters.list, this.isVideo); }
  editChapters() { this._do(pd => PodPost.editChapters(pd, this.markers)); }
  resetChapters() { this._do(pd => PodPost.resetChapters(pd)); }
  addChapter(sec, title) { this._do(pd => { PodPost.editChapters(pd, this.markers); PodPost.addChapter(pd, sec, title); }); }
  setChapter(i, k, v) { return this._do(pd => PodPost.setChapter(pd, i, k, v), k === 'title'); }
  removeChapter(i) { this._do(pd => PodPost.removeChapter(pd, i)); }
  /** chapters from the transcript's timings, to edit → how many */
  chaptersFromTranscript() { return this._do(pd => { const L = PodPost.chaptersFromTranscript(pd.transcript); if (L.length) pd.chapters = L; return L.length; }); }
  /** the clip list, and clips marked while recording that aren't on it */
  get clips() { return this.post.clips; }
  get clipSuggestions() { return PodPost.suggestions(this.post, this.markers); }
  get clipText() { return PodPost.clipText(this.clips); }
  addClip(o) { return this._do(pd => PodPost.addClip(pd, o)); }
  addSuggested() { return this._do(pd => PodPost.suggestions(pd, this.markers).map(c => PodPost.addClip(pd, c)).length); }
  setClip(id, k, v) { return this._do(pd => PodPost.setClip(pd, id, k, v), ['label', 'notes'].includes(k)); }
  removeClip(id) { this._do(pd => PodPost.removeClip(pd, id)); }
  clipWords(c) { return PodPost.clipWords(this.post.transcript, c); }

  /* ---------- post-production: guest kit, tracks, transcript (js/models/podpost.model.js) ---------- */
  get episode() { return this._fx.episode(this.P); }
  get hostNames() { return this._fx.hosts(this.P).map(x => x.name).filter(Boolean); }
  /** the note for a remote guest; o: { questions } */
  guestKit(id, o = {}) {
    const pd = this.pd, g = pd.guests.find(x => x.id === id), e = this.episode; if (!g) return '';
    return PodPost.guestKit(pd, g, { show: this.P.show ? this.P.title : '', episode: e ? ShowModel.label(this.P.show, e) : this.P.title, date: e ? e.recorded : '', time: o.time || '',
      hosts: this.hostNames, length: this.runLength, topics: PodPost.guestTopics(pd, g), questions: !!o.questions });
  }
  /** the kit went out today */
  kitSent(id, date) { return this._do(pd => { const g = pd.guests.find(x => x.id === id); if (!g) return false; g.kitSent = date; return true; }); }
  get tracks() { return this.post.tracks; }
  get trackStats() { return PodPost.trackStats(this.post); }
  addTrack(o) { return this._do(pd => PodPost.addTrack(pd, o)); }
  setTrack(id, k, v) { return this._do(pd => PodPost.setTrack(pd, id, k, v), !['status', 'role'].includes(k)); }
  removeTrack(id) { this._do(pd => PodPost.removeTrack(pd, id)); }
  /** a track for each host, guest and camera not on the sheet → how many */
  fillTracks() { const hosts = this._fx.hosts(this.P).filter(x => x.name).map(x => ({ who: x.name, role: /co/i.test(x.role || '') ? 'Co-host' : 'Host' })); return this._do(pd => PodPost.fillTracks(pd, hosts).length); }
  get editNotes() { return PodPost.editNotes(this.markers); }
  get trackSheet() { return PodPost.trackSheet(this.episodeTitle, this.post, this.markers); }
  get trackCsv() { return PodPost.csv(this.post); }
  get episodeTitle() { const e = this.episode; return e ? ShowModel.label(this.P.show, e) : this.P.title; }
  get transcript() { return this.post.transcript; }
  /** text or subtitles → how many lines (0 = nothing readable) */
  importTranscript(text, name) { const L = PodPost.parseTranscript(text); if (!L.length) return 0; this._do(pd => PodPost.setTranscript(pd, L, name, this._fx.now())); return L.length; }
  clearTranscript() { this._do(pd => { pd.transcript = null; }); }
  get speakers() { return PodPost.speakers(this.transcript); }
  renameSpeaker(from, to) { return this._do(pd => PodPost.renameSpeaker(pd.transcript, from, to)); }
  setLine(id, k, v) { return this._do(pd => PodPost.setLine(pd.transcript, id, k, v), k === 'text'); }
  get talkTime() { return PodPost.talkTime(this.transcript); }
  searchTranscript(q) { return PodPost.search(this.transcript, q); }
  transcriptText(o) { return PodPost.transcriptText(this.transcript, Object.assign({ title: this.episodeTitle }, o)); }
  get srt() { return PodPost.srt(this.transcript); }
  clipFromLine(id) { const c = PodPost.clipFromLine(this.transcript, id); return c ? this.addClip(c) : null; }
  chapterAtLine(id) { const l = (this.transcript.lines || []).find(x => x.id === id); if (!l || l.t == null) return false; this.addChapter(Math.floor(l.t), PodPost.clean(l.text).split(/[.!?]/)[0].split(/\s+/).slice(0, 6).join(' ')); return true; }

  /* ---------- publish ---------- */
  get publishCtx() { const e = this.episode; return { chapters: this.chapters.list, title: e ? e.title : this.P.title, release: e ? e.release : '' }; }
  get checklist() { return PodPost.checklist(this.post, this.publishCtx); }
  get publishProgress() { return PodPost.progress(this.post, this.publishCtx); }
  checkStep(key, on) { return this._do(pd => PodPost.check(pd, key, on)); }
  skipStep(key, on) { return this._do(pd => PodPost.skip(pd, key, on)); }
  addStep(label, group) { return this._do(pd => PodPost.addStep(pd, label, group)); }
  removeStep(id) { this._do(pd => PodPost.removeStep(pd, id)); }
  get showNotes() { return PodcastModel.showNotes(this.P, this.pd, this.chapters.list, { series: this._fx.series(this.P) }); }
}
