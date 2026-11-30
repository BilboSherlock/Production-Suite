'use strict';
/* ===================================================================
   Shows & episodes — MODEL
   One project holds a whole show: what belongs to the show (hosts,
   people, bible, budget, schedule…) once, and every episode's own work
   in P.show.episodes[i].data. Pure functions: no DOM, no Store.

   P.show = {
     v: 1, numbering: 'plain' | 'seasons', cadence: 0 | days between releases,
     roster: [{ id, name, role, regular, personId }],      hosts and regulars
     episodes: [{ id, kind, season, number, title, status, recorded, release,
                  summary, hosts: null | [rosterId], created, updated, deleted, data }]
   }
   ep.data holds the episode-owned sections (EP_KEYS): its rundown, script,
   script notes and drafts, breakdown tags, live recording session, story.
   attach(P) makes P.podcast, P.blocks… read and write the OPEN episode's
   data. Those links are not enumerable, so saving, backups, sync and live
   sessions only ever see P.show (each episode stored once). Which episode
   is open is this device's choice (P._ep, never saved or shared).
   A deleted episode is only marked (deleted: time) and can be restored;
   it is removed for good after BIN_DAYS, or when the bin passes BIN_MAX.
   =================================================================== */

const ShowModel = (() => {
  const EP_KEYS = ['podcast', 'blocks', 'sceneMeta', 'revisions', 'snapshots', 'tags', 'lined', 'live', 'story', 'beats'];
  const KINDS = [['episode', 'Episode'], ['special', 'Special'], ['bonus', 'Bonus'], ['trailer', 'Trailer'], ['standalone', 'Standalone']];
  const STAGES = ['Idea', 'Research', 'Booked', 'Recorded', 'Editing', 'Scheduled', 'Published'];
  const STAGE_TONE = { Idea: '#8a8f98', Research: '#6b7bd6', Booked: '#3b7dd8', Recorded: '#0f8f86', Editing: '#b7791f', Scheduled: '#7c4dff', Published: '#1e8e54' };
  const ROLES = ['Host', 'Co-host', 'Regular', 'Producer', 'Voice'];
  const CADENCE = [[0, 'No set schedule'], [7, 'Weekly'], [14, 'Every two weeks'], [30, 'Monthly']];
  const EP_FIELDS = ['kind', 'season', 'number', 'title', 'status', 'recorded', 'release', 'summary'];
  const HOST_FIELDS = ['name', 'role', 'regular', 'personId'];
  const BIN_DAYS = 30, BIN_MAX = 20;
  const clone = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
  const pad = n => String(n || 0).padStart(2, '0');

  /* ---------- the show ---------- */
  const blankShow = () => ({ v: 1, numbering: 'plain', cadence: 0, roster: [], episodes: [] });
  /** a new episode record (data: the episode's sections) */
  const episode = (o = {}, data = {}) => Object.assign({ id: newId(), kind: 'episode', season: 1, number: 1, title: '', status: 'Idea', recorded: '', release: '', summary: '', hosts: null, created: 0, updated: 0, deleted: 0 }, o, { data });
  const live = S => S.episodes.filter(e => !e.deleted);
  const find = (S, id) => S.episodes.find(e => e.id === id) || null;

  /**
   * Make P a show (once) and link P.podcast, P.blocks… to the open episode.
   * A project from before shows keeps its work as episode 1. Safe to call again.
   * blank() → fresh defaults for every EP_KEY (missing sections are filled in from it).
   */
  function attach(P, blank, now = 0) {
    if (!P.show || !Array.isArray(P.show.episodes)) {
      const data = {}; EP_KEYS.forEach(k => { if (P[k] !== undefined) data[k] = P[k]; });
      const se = P.series || {};
      P.show = Object.assign(blankShow(), P.show && typeof P.show === 'object' ? P.show : {}, { episodes: [] });
      if (se.season > 1 || se.ep > 1) P.show.numbering = 'seasons';
      P.show.episodes.push(episode({ title: P.title || '', season: +se.season || 1, number: +se.ep || 1, status: 'Idea', created: P.created || now, updated: P.updated || now }, data));
    }
    const S = P.show; S.roster = Array.isArray(S.roster) ? S.roster : []; if (!['plain', 'seasons'].includes(S.numbering)) S.numbering = 'plain'; S.cadence = +S.cadence || 0; S.combined = Array.isArray(S.combined) ? S.combined : [];
    ['guests', 'deals', 'ideas', 'segments', 'templates', 'questions'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });   // show records: js/models/showbook.model.js
    S.episodes.forEach(e => fill(e, blank));
    if (!live(S).length) S.episodes.push(episode({ created: now, updated: now }, fill({ data: {} }, blank).data));
    EP_KEYS.forEach(k => {
      const d = Object.getOwnPropertyDescriptor(P, k);
      if (d && d.get) return;                     // linked already
      delete P[k];                                // a plain copy (from before linking) is not kept
      Object.defineProperty(P, k, { configurable: true, enumerable: false,
        get() { const e = cur(P); return e ? e.data[k] : undefined; },
        set(v) { const e = cur(P); if (e) e.data[k] = v; } });
    });
    if (!Object.getOwnPropertyDescriptor(P, '_ep')) Object.defineProperty(P, '_ep', { value: '', writable: true, configurable: true, enumerable: false });
    return S;
  }
  /** an episode with every field and section present */
  function fill(e, blank) {
    if (!e.data || typeof e.data !== 'object') e.data = {};
    const b = blank ? blank() : {};
    EP_KEYS.forEach(k => { if (e.data[k] === undefined && b[k] !== undefined) e.data[k] = b[k]; });
    if (!KINDS.some(([k]) => k === e.kind)) e.kind = 'episode';
    if (!STAGES.includes(e.status)) e.status = 'Idea';
    e.season = Math.max(1, +e.season || 1); e.number = Math.max(0, +e.number || 0);
    ['title', 'recorded', 'release', 'summary'].forEach(k => { if (typeof e[k] !== 'string') e[k] = ''; });
    if (e.hosts != null && !Array.isArray(e.hosts)) e.hosts = null;
    return e;
  }
  /** the open episode: this device's choice, else the most recently changed one */
  function cur(P) {
    const S = P.show; if (!S) return null;
    const pick = P._ep && S.episodes.find(e => e.id === P._ep && !e.deleted);
    return pick || live(S).slice().sort((a, b) => (b.updated || 0) - (a.updated || 0))[0] || null;
  }
  function select(P, id) { const e = find(P.show, id); if (!e || e.deleted) return false; P._ep = id; return true; }
  /** a key for things that belong to the open episode (the recording clock) */
  const key = P => { const e = P.show && cur(P); return e ? P.id + ':' + e.id : P.id; };

  /* ---------- names and order ---------- */
  const kindLabel = k => (KINDS.find(x => x[0] === k) || KINDS[0])[1];
  /** '#12', 'S02E05', 'Special', 'Bonus 3' */
  function code(S, e) {
    if (e.kind === 'episode') return S.numbering === 'seasons' ? `S${pad(e.season)}E${pad(e.number)}` : `#${e.number}`;
    return kindLabel(e.kind) + (e.number ? ' ' + e.number : '');
  }
  const label = (S, e) => `${code(S, e)} · ${e.title || 'Untitled'}`;
  /** episodes in running order: by season, then numbered episodes, then the rest by date */
  function order(S, list = live(S)) {
    const rank = e => e.kind === 'episode' ? 0 : 1;
    return list.slice().sort((a, b) => (S.numbering === 'seasons' ? a.season - b.season : 0) || rank(a) - rank(b) || (a.number - b.number) || ((a.release || '9') < (b.release || '9') ? -1 : (a.release || '9') > (b.release || '9') ? 1 : 0) || (a.created - b.created));
  }
  const seasons = S => [...new Set(live(S).map(e => e.season))].sort((a, b) => a - b);
  /** the next free number for a kind (in a season, when numbering by season) */
  function nextNumber(S, kind = 'episode', season = 1) {
    const same = live(S).filter(e => e.kind === kind && (S.numbering !== 'seasons' || kind !== 'episode' || e.season === season));
    if (kind === 'episode') return Math.max(0, ...same.map(e => e.number)) + 1;
    return same.length ? Math.max(1, ...same.map(e => e.number)) + 1 : 0;   // the first special is just 'Special', the next 'Special 2'
  }
  /** search, season, kind and stage filters → episodes in running order */
  function list(S, f = {}) {
    const q = String(f.q || '').trim().toLowerCase();
    return order(S, live(S).filter(e => (!f.kind || e.kind === f.kind) && (!f.status || e.status === f.status) && (!f.season || e.season === +f.season)
      && (!q || [code(S, e), e.title, e.summary].join(' ').toLowerCase().includes(q))));
  }

  /* ---------- changing episodes ---------- */
  /**
   * add an episode → it. o: { kind, season, title, … }; from: an episode whose format to start from
   * (its rundown shape, sponsor slots, video plan, gear and music cues — not its content).
   */
  function add(S, o, blank, from, now) {
    const kind = KINDS.some(([k]) => k === (o && o.kind)) ? o.kind : 'episode';
    const lastSeason = Math.max(1, ...live(S).map(e => e.season));
    const season = Math.max(1, +(o && o.season) || lastSeason);
    const e = fill(episode(Object.assign({ number: nextNumber(S, kind, season) }, o, { kind, season, created: now, updated: now }), from ? formatOf(from.data, blank) : {}), blank);
    S.episodes.push(e); return e;
  }
  /** an episode's format, for the next one: its shape without the content */
  function formatOf(d, blank) {
    const out = blank ? blank() : {}, p = clone(d.podcast || {});
    if (d.podcast) {
      out.podcast = Object.assign(out.podcast || {}, {
        format: p.format, medium: p.medium, target: p.target,
        rundown: (p.rundown || []).map(s => { delete s.parked; delete s.kept; return Object.assign(s, { id: newId(), status: 'Planned', guestId: '', sponsorId: '', bullets: '', notes: '' }); }),
        sponsors: (p.sponsors || []).map(s => Object.assign(s, { id: newId(), recorded: false })),
        gear: (p.gear || []).map(g => Object.assign(g, { id: newId(), book: '', status: g.inv ? 'Reserved' : g.status })),
        guests: [], video: p.video,
        notes: Object.assign((out.podcast || {}).notes || {}, { audioCues: (p.notes && p.notes.audioCues) || [], tags: (p.notes && p.notes.tags) || '' }),
      });
      const ids = new Map(); (d.podcast.sponsors || []).forEach((s, i) => ids.set(s.id, out.podcast.sponsors[i].id));
      out.podcast.rundown.forEach((s, i) => { const was = (d.podcast.rundown[i] || {}).sponsorId; if (was && ids.has(was)) s.sponsorId = ids.get(was); });
    }
    return out;
  }
  function update(e, k, v) {
    if (!e || !EP_FIELDS.includes(k)) return false;
    if (k === 'kind') { if (!KINDS.some(([x]) => x === v)) return false; e.kind = v; return true; }
    if (k === 'status') { if (!STAGES.includes(v)) return false; e.status = v; return true; }
    if (k === 'season') { e.season = Math.max(1, Math.round(+v) || 1); return true; }
    if (k === 'number') { e.number = Math.max(0, Math.round(+v) || 0); return true; }
    if (k === 'recorded' || k === 'release') { if (v && !isDate(v)) return false; e[k] = v || ''; return true; }
    e[k] = String(v ?? ''); return true;
  }
  /** a full copy (new ids for the episode; its content kept) → the copy */
  function duplicate(S, id, now) {
    const e = find(S, id); if (!e) return null;
    const c = Object.assign(clone(e), { id: newId(), title: (e.title || 'Untitled') + ' (copy)', status: 'Idea', release: '', recorded: '', created: now, updated: now, deleted: 0 });
    if (c.kind === 'episode') c.number = nextNumber(S, 'episode', c.season);
    S.episodes.splice(S.episodes.indexOf(e) + 1, 0, c); return c;
  }
  /** to the bin (never the last episode) → true */
  function remove(S, id, now) { const e = find(S, id); if (!e || e.deleted || live(S).length < 2) return false; e.deleted = now || 1; return true; }
  function restore(S, id) { const e = find(S, id); if (!e || !e.deleted) return false; e.deleted = 0; return true; }
  const bin = S => S.episodes.filter(e => e.deleted).sort((a, b) => b.deleted - a.deleted);
  /** empty the bin of old episodes → how many went for good */
  function purge(S, now, all = false) {
    const b = bin(S), gone = new Set(b.filter((e, i) => all || i >= BIN_MAX || now - e.deleted > BIN_DAYS * 864e5).map(e => e.id));
    S.episodes = S.episodes.filter(e => !gone.has(e.id)); return gone.size;
  }
  /** number a season's (or the show's) episodes 1, 2, 3… in their current order → how many changed */
  function renumber(S, season) {
    let n = 0, i = 0;
    order(S).filter(e => e.kind === 'episode' && (S.numbering !== 'seasons' || e.season === season)).forEach(e => { i++; if (e.number !== i) { e.number = i; n++; } });
    return n;
  }
  function setNumbering(S, v) { if (!['plain', 'seasons'].includes(v)) return false; S.numbering = v; return true; }
  function setCadence(S, days) { S.cadence = Math.max(0, Math.round(+days) || 0); return true; }

  /* ---------- hosts and who is on an episode ---------- */
  function addHost(S, o = {}) { const h = Object.assign({ id: newId(), name: '', role: 'Host', regular: true, personId: '' }, o); S.roster.push(h); return h; }
  function setHost(S, id, k, v) {
    const h = S.roster.find(x => x.id === id); if (!h || !HOST_FIELDS.includes(k)) return false;
    if (k === 'role' && !ROLES.includes(v)) return false;
    h[k] = k === 'regular' ? !!v : String(v ?? ''); return true;
  }
  /** off the roster, and out of every episode's line-up */
  function removeHost(S, id) {
    const n = S.roster.length; S.roster = S.roster.filter(h => h.id !== id);
    S.episodes.forEach(e => { if (e.hosts) e.hosts = e.hosts.filter(x => x !== id); });
    return S.roster.length < n;
  }
  /** the hosts on an episode: its own line-up, else the show's regulars */
  const hostsOf = (S, e) => (e.hosts ? e.hosts.map(id => S.roster.find(h => h.id === id)).filter(Boolean) : S.roster.filter(h => h.regular));
  /** put a host on or off an episode (its line-up stops following the regulars) */
  function setOnEpisode(S, e, hostId, on) {
    if (!S.roster.some(h => h.id === hostId)) return false;
    const ids = new Set(hostsOf(S, e).map(h => h.id)); if (on) ids.add(hostId); else ids.delete(hostId);
    e.hosts = S.roster.filter(h => ids.has(h.id)).map(h => h.id); return true;
  }
  function followRegulars(e) { e.hosts = null; return true; }
  /** who is on an episode → { hosts, guests, voices } (guests from its plan) */
  function lineup(S, e) {
    const g = ((e.data.podcast || {}).guests || []);
    return { hosts: hostsOf(S, e), guests: g, people: hostsOf(S, e).length + g.length };
  }

  /* ---------- planning: the pipeline, the calendar, release gaps ---------- */
  /** columns for the board → [{ status, episodes }] */
  const board = (S, f) => { const L = list(S, f); return STAGES.map(status => ({ status, episodes: L.filter(e => e.status === status) })); };
  const dayNum = d => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5);
  const fromDay = n => new Date(n * 864e5).toISOString().slice(0, 10);
  /** the release plan → { released, upcoming, overdue, next, gaps: [{ after, before, days }], suggest } (today: YYYY-MM-DD) */
  function plan(S, today) {
    const dated = order(S).filter(e => isDate(e.release)).sort((a, b) => a.release < b.release ? -1 : a.release > b.release ? 1 : 0);
    const released = dated.filter(e => e.status === 'Published'), upcoming = dated.filter(e => e.status !== 'Published' && e.release >= today);
    const overdue = dated.filter(e => e.status !== 'Published' && e.release < today);
    const gaps = [];
    if (S.cadence) for (let i = 1; i < dated.length; i++) { const d = dayNum(dated[i].release) - dayNum(dated[i - 1].release); if (d > S.cadence * 1.5) gaps.push({ after: dated[i - 1], before: dated[i], days: d }); }
    const last = dated[dated.length - 1];
    const suggest = S.cadence ? fromDay(Math.max(dayNum(today), last ? dayNum(last.release) + S.cadence : dayNum(today))) : '';
    return { released, upcoming, overdue, next: upcoming[0] || null, gaps, suggest, unscheduled: live(S).filter(e => e.status !== 'Published' && !isDate(e.release)) };
  }
  /** a month of the calendar ('YYYY-MM') → { days: ['YYYY-MM-DD'], first (weekday, Monday = 0), items: { date: [{ episode, what: 'release' | 'record' }] } } */
  function month(S, ym) {
    const y = +ym.slice(0, 4), m = +ym.slice(5, 7), n = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const days = Array.from({ length: n }, (_, i) => `${ym}-${pad(i + 1)}`), items = {};
    const put = (d, episode, what) => { if (d && d.startsWith(ym)) (items[d] = items[d] || []).push({ episode, what }); };
    order(S).forEach(e => { put(e.release, e, 'release'); put(e.recorded, e, 'record'); });
    return { days, first: (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, items };
  }
  const shiftMonth = (ym, k) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1)); return d.toISOString().slice(0, 7); };
  /** counts for the header → { episodes, byStatus: { stage: n }, published, inProgress } */
  function stats(S) {
    const L = live(S), byStatus = Object.fromEntries(STAGES.map(s => [s, 0])); L.forEach(e => byStatus[e.status]++);
    return { episodes: L.length, byStatus, published: byStatus.Published, inProgress: L.length - byStatus.Published - byStatus.Idea };
  }

  /* ---------- storage: one record per episode ---------- */
  /** the show without the episodes' sections (what the project record keeps) */
  const outline = S => Object.assign({}, S, { episodes: S.episodes.map(e => { const { data, ...rest } = e; return rest; }) });
  /** put an outline back (undo), keeping each episode's sections by id → true */
  function restoreOutline(P, O, blank) {
    const had = new Map(P.show.episodes.map(e => [e.id, e.data]));
    P.show = Object.assign({}, clone(O), { episodes: O.episodes.map(e => fill(Object.assign(clone(e), { data: had.get(e.id) || {} }), blank)) });
    return true;
  }

  /* ---------- several projects (a series made before shows) into one show ---------- */
  /**
   * add other projects' episodes to show project P → how many episodes were added. Each project's own
   * work (its EP_KEYS sections) becomes an episode, numbered from its series number; the projects
   * themselves are left as they are. Projects must be plain data (not linked).
   */
  function combine(P, others, blank, now) {
    const S = P.show; let n = 0;
    others.forEach(o => {
      if (o === P || o.mode !== P.mode || (o.id && S.combined.includes(o.id))) return;
      if (o.id) S.combined.push(o.id);   // so the same project isn't offered or added twice
      const src = o.show && Array.isArray(o.show.episodes) ? o.show.episodes.filter(e => !e.deleted).map(e => ({ meta: e, data: clone(e.data) }))
        : [{ meta: { title: o.title, season: (o.series || {}).season || 1, number: (o.series || {}).ep || 0, status: 'Idea', created: o.created, updated: o.updated }, data: Object.fromEntries(EP_KEYS.filter(k => o[k] !== undefined).map(k => [k, clone(o[k])])) }];
      src.forEach(({ meta, data }) => {
        const { id, data: _d, deleted, hosts, ...m } = meta;
        S.episodes.push(fill(episode(Object.assign({}, m, { created: m.created || now, updated: m.updated || now }), data), blank)); n++;
      });
    });
    if (n && live(S).some(e => e.season > 1)) S.numbering = 'seasons';
    return n;
  }

  return { EP_KEYS, KINDS, STAGES, STAGE_TONE, ROLES, CADENCE, EP_FIELDS, BIN_DAYS, blankShow, episode, attach, fill, cur, select, key, live, find, kindLabel, code, label, order, seasons, nextNumber, list,
    add, formatOf, update, duplicate, remove, restore, bin, purge, renumber, setNumbering, setCadence,
    addHost, setHost, removeHost, hostsOf, setOnEpisode, followRegulars, lineup, board, plan, month, shiftMonth, stats, outline, restoreOutline, combine };
})();
