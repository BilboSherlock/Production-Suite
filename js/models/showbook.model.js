'use strict';
/* ===================================================================
   Show records — MODEL. What a show keeps across all its episodes:
   the guest list (who has been on, who is booked, who to ask), sponsor
   deals (reads sold, placed, recorded, published, invoiced), the ideas
   backlog (topics, guest and episode ideas, tangents parked during a
   recording), the segment library (recurring segments) and episode
   templates. Pure functions: no DOM, no Store.

   Stored on the show (P.show), so it is saved, undone and synced with it:
   S.guests    [{ id, name, pronouns, title, bio, link, timeZone, plugs, email, phone, status, notes, created }]
   S.deals     [{ id, name, contact, email, reads, rate, start, end, slot, duration, code, url, points, copy, invoiced, notes, created }]
   S.ideas     [{ id, title, notes, kind, status, from, usedIn, created }]
   S.segments  [{ id, title, dur, bullets, cues, notes, priority, gfx, cam }]
   S.templates [{ id, name, desc, data, created }]      data: an episode's format (ShowModel.formatOf)
   S.questions [{ id, text, tags, uses }]               the question bank: questions worth asking again
   Episodes point back: an episode guest has showGuestId, a sponsor read has
   dealId. The episode keeps its own copy (questions, release, read status),
   so a guest's profile can change without rewriting old episodes.
   =================================================================== */

const ShowBook = (() => {
  const GUEST_STATUS = ['Idea', 'Contacted', 'Confirmed', 'Appeared', 'Declined', 'Not now'];
  const GUEST_TONE = { Idea: '#8a8f98', Contacted: '#3b7dd8', Confirmed: '#7c4dff', Appeared: '#1e8e54', Declined: '#d6409f', 'Not now': '#b7791f' };
  const GUEST_FIELDS = ['name', 'pronouns', 'title', 'bio', 'link', 'timeZone', 'plugs', 'email', 'phone', 'status', 'notes'];
  /** profile fields an episode guest takes from the show's guest list */
  const PROFILE = ['name', 'pronouns', 'title', 'bio', 'link', 'timeZone', 'plugs'];
  const DEAL_FIELDS = ['name', 'contact', 'email', 'reads', 'rate', 'start', 'end', 'slot', 'duration', 'code', 'url', 'points', 'copy', 'invoiced', 'notes'];
  /** what a sponsor read in an episode takes from its deal */
  const READ = ['name', 'slot', 'duration', 'code', 'url', 'points', 'copy'];
  const IDEA_KINDS = [['topic', 'Topic'], ['guest', 'Guest idea'], ['episode', 'Episode idea'], ['segment', 'Segment idea']];
  const IDEA_STATUS = ['Open', 'Used', 'Dropped'];
  const IDEA_FIELDS = ['title', 'notes', 'kind', 'status'];
  const SEG_FIELDS = ['title', 'dur', 'bullets', 'cues', 'notes', 'priority', 'gfx', 'cam'];
  const LISTS = ['guests', 'deals', 'ideas', 'segments', 'templates', 'questions'];
  const RECORDED = ShowModel.STAGES.indexOf('Recorded'), PUBLISHED = ShowModel.STAGES.indexOf('Published');
  const stage = e => ShowModel.STAGES.indexOf(e.status);
  const low = s => String(s || '').trim().toLowerCase();
  const num = v => Math.max(0, +v || 0);
  const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  const pd = e => e.data.podcast;   // an episode's plan (filled in by ShowModel.fill)
  const has = (q, ...xs) => !q || xs.some(x => low(x).includes(low(q)));
  /** fields still holding the planner's sample text ("Guest Name", the example ad copy) are left out */
  const real = (o, keys, make) => { const d = make(); return Object.fromEntries(keys.filter(k => o[k] !== undefined && o[k] !== d[k]).map(k => [k, o[k]])); };
  const isNamed = (o, make) => low(o.name) && o.name !== make().name;

  /** the lists exist (safe to call on every load) */
  function ensure(S) { LISTS.forEach(k => { if (!Array.isArray(S[k])) S[k] = []; }); return S; }
  function setField(o, fields, k, v) {
    if (!fields.includes(k)) return false;
    if (['reads', 'rate', 'invoiced', 'dur'].includes(k)) v = num(v);
    if (['start', 'end'].includes(k) && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    o[k] = v; return true;
  }
  const drop = (S, list, id) => { const n = S[list].length; S[list] = S[list].filter(x => x.id !== id); return S[list].length < n; };

  /* ---------- the guest list ---------- */
  const guest = (o = {}) => Object.assign({ id: newId(), name: '', pronouns: '', title: '', bio: '', link: '', timeZone: '', plugs: '', email: '', phone: '', status: 'Idea', notes: '', created: 0 }, o);
  function addGuest(S, o = {}, now = 0) { const g = guest(Object.assign({ created: now }, o)); if (!GUEST_STATUS.includes(g.status)) g.status = 'Idea'; S.guests.push(g); return g; }
  function setGuest(S, id, k, v) { const g = S.guests.find(x => x.id === id); if (!g || (k === 'status' && !GUEST_STATUS.includes(v))) return false; return setField(g, GUEST_FIELDS, k, v); }
  /** remove from the list; episodes keep their own copy, unlinked → episodes touched */
  function removeGuest(S, id) {
    if (!drop(S, 'guests', id)) return null;
    return ShowModel.live(S).filter(e => pd(e).guests.some(g => g.showGuestId === id && (g.showGuestId = '', true)));
  }
  /** every episode a show guest is on → [{ e, g }] in episode order */
  const appearances = (S, id) => ShowModel.order(S).map(e => ({ e, g: pd(e).guests.find(g => g.showGuestId === id) })).filter(x => x.g);
  /**
   * The guest list → [{ g, apps, done, next, release }]
   *   done: episodes recorded or later;  next: the first booked episode not recorded yet;  release: 'Signed' | 'Sent' | 'Needed' | '' across appearances
   */
  function guestRows(S, f = {}) {
    return S.guests.filter(g => (!f.status || g.status === f.status) && has(f.q, g.name, g.title, g.notes, g.email))
      .map(g => {
        const apps = appearances(S, g.id), done = apps.filter(a => stage(a.e) >= RECORDED), next = apps.find(a => stage(a.e) < RECORDED) || null;
        const rel = apps.map(a => a.g.release), release = !rel.length ? '' : rel.includes('Needed') ? 'Needed' : rel.includes('Sent') ? 'Sent' : 'Signed';
        return { g, apps, done, next, release };
      }).sort((a, b) => GUEST_STATUS.indexOf(a.g.status) - GUEST_STATUS.indexOf(b.g.status) || low(a.g.name).localeCompare(low(b.g.name)));
  }
  /** put a show guest on an episode (their profile is copied in) → the episode's guest entry */
  function book(S, id, e) {
    const g = S.guests.find(x => x.id === id); if (!g || !e) return null;
    const there = pd(e).guests.find(x => x.showGuestId === id); if (there) return there;
    const eg = PodcastModel.addGuest(pd(e), Object.assign(pick(g, PROFILE), { showGuestId: id }));
    if (['Idea', 'Contacted', 'Not now'].includes(g.status)) g.status = 'Confirmed';
    return eg;
  }
  /** add an episode's guest to the list (or link them to a guest of the same name) → the show guest */
  function adopt(S, e, egId, now = 0) {
    const eg = pd(e).guests.find(x => x.id === egId); if (!eg || !isNamed(eg, PodcastModel.guest)) return null;
    const same = S.guests.find(x => x.id === eg.showGuestId) || S.guests.find(x => low(x.name) === low(eg.name));
    const g = same || addGuest(S, Object.assign(real(eg, PROFILE, PodcastModel.guest), { status: stage(e) >= RECORDED ? 'Appeared' : 'Confirmed' }), now);
    eg.showGuestId = g.id; return g;
  }
  /** link every named, unlinked guest in every episode → { added, linked, episodes } (episodes: the ones changed) */
  function collect(S, now = 0) {
    let added = 0, linked = 0; const touched = new Set();
    ShowModel.order(S).forEach(e => pd(e).guests.forEach(eg => {
      if (eg.showGuestId && S.guests.some(g => g.id === eg.showGuestId)) return;
      const n = S.guests.length, g = adopt(S, e, eg.id, now); if (!g) return;
      if (S.guests.length > n) added++; linked++; touched.add(e);
      if (stage(e) >= RECORDED && g.status !== 'Declined') g.status = 'Appeared';
    }));
    return { added, linked, episodes: [...touched] };
  }
  /** copy the profile into the guest's episodes that are not recorded yet → episodes changed */
  function pushProfile(S, id) {
    const g = S.guests.find(x => x.id === id); if (!g) return [];
    return appearances(S, id).filter(a => stage(a.e) < RECORDED).map(a => { Object.assign(a.g, pick(g, PROFILE)); return a.e; });
  }

  /* ---------- sponsor deals ---------- */
  const deal = (o = {}) => Object.assign({ id: newId(), name: '', contact: '', email: '', reads: 0, rate: 0, start: '', end: '', slot: 'Mid-roll 1', duration: '60s', code: '', url: '', points: '', copy: '', invoiced: 0, notes: '', created: 0 }, o);
  function addDeal(S, o = {}, now = 0) { const d = deal(Object.assign({ created: now }, o)); S.deals.push(d); return d; }
  function setDeal(S, id, k, v) { const d = S.deals.find(x => x.id === id); return !!d && setField(d, DEAL_FIELDS, k, v); }
  function removeDeal(S, id) { if (!drop(S, 'deals', id)) return null; return ShowModel.live(S).filter(e => pd(e).sponsors.some(s => s.dealId === id && (s.dealId = '', true))); }
  /** a deal's reads in the episodes → [{ e, s }] */
  const reads = (S, id) => ShowModel.order(S).flatMap(e => pd(e).sponsors.filter(s => s.dealId === id).map(s => ({ e, s })));
  /**
   * Where a deal stands → { placed, recorded, published, left, toInvoice, due, value, live }
   *   left: reads sold and not placed in an episode yet;  toInvoice: published reads not invoiced;  due: toInvoice × rate
   *   live: today is within the deal's dates (or it has none)
   */
  function dealStats(S, d, today = '') {
    const R = reads(S, d.id), published = R.filter(r => stage(r.e) >= PUBLISHED).length;
    const toInvoice = Math.max(0, published - num(d.invoiced));
    return { placed: R.length, recorded: R.filter(r => r.s.recorded).length, published, left: num(d.reads) ? Math.max(0, num(d.reads) - R.length) : 0,
      toInvoice, due: toInvoice * num(d.rate), value: num(d.reads) * num(d.rate), live: !today || ((!d.start || d.start <= today) && (!d.end || d.end >= today)) };
  }
  function dealTotals(S, today) {
    return S.deals.reduce((t, d) => { const st = dealStats(S, d, today); t.left += st.left; t.toInvoice += st.toInvoice; t.due += st.due; t.value += st.value; return t; }, { left: 0, toInvoice: 0, due: 0, value: 0 });
  }
  /** a read for this deal in an episode → the episode's sponsor read */
  function place(S, id, e) { const d = S.deals.find(x => x.id === id); return d && e ? PodcastModel.addSponsor(pd(e), Object.assign(pick(d, READ), { dealId: id })) : null; }
  /** make a deal from an episode's read (or link it to the deal of the same sponsor) → the deal */
  function adoptRead(S, e, spId, now = 0) {
    const s = pd(e).sponsors.find(x => x.id === spId); if (!s || !isNamed(s, PodcastModel.sponsor)) return null;
    const d = S.deals.find(x => x.id === s.dealId) || S.deals.find(x => low(x.name) === low(s.name)) || addDeal(S, real(s, READ, PodcastModel.sponsor), now);
    s.dealId = d.id; return d;
  }
  /** published reads are now invoiced */
  function invoiced(S, id) { const d = S.deals.find(x => x.id === id); if (!d) return false; d.invoiced = dealStats(S, d).published; return true; }

  /* ---------- ideas backlog ---------- */
  function addIdea(S, o = {}, now = 0) {
    const i = Object.assign({ id: newId(), title: '', notes: '', kind: 'topic', status: 'Open', from: '', usedIn: '', created: now }, o);
    if (!IDEA_KINDS.some(([k]) => k === i.kind)) i.kind = 'topic';
    S.ideas.unshift(i); return i;
  }
  function setIdea(S, id, k, v) {
    const i = S.ideas.find(x => x.id === id); if (!i) return false;
    if (k === 'kind' && !IDEA_KINDS.some(([x]) => x === v)) return false;
    if (k === 'status' && !IDEA_STATUS.includes(v)) return false;
    return setField(i, IDEA_FIELDS, k, v);
  }
  const removeIdea = (S, id) => drop(S, 'ideas', id);
  const ideas = (S, f = {}) => S.ideas.filter(i => (!f.status || i.status === f.status) && (!f.kind || i.kind === f.kind) && has(f.q, i.title, i.notes));
  /** use an idea in an episode: it becomes a topic / segment there → the new segment */
  function useIdea(S, id, e) {
    const i = S.ideas.find(x => x.id === id); if (!i || !e) return null;
    const s = PodcastModel.addSegment(pd(e), { title: i.title || 'Idea', bullets: i.notes || '' });
    Object.assign(i, { status: 'Used', usedIn: e.id }); return s;
  }
  /** tangents parked during recordings and not covered since → [{ e, s }] (recorded episodes only) */
  const parked = S => ShowModel.order(S).filter(e => stage(e) >= RECORDED).flatMap(e => pd(e).rundown.filter(s => s.parked && !s.kept && s.status !== 'Covered').map(s => ({ e, s })));
  /** keep a parked tangent as an idea → the idea (the segment is marked so it is offered once) */
  function keepParked(S, e, segId, now = 0) {
    const s = pd(e).rundown.find(x => x.id === segId); if (!s) return null;
    s.kept = true; return addIdea(S, { title: s.title, notes: s.bullets || '', from: e.id }, now);
  }

  /** not worth keeping: stop offering it */
  function dismissParked(e, segId) { const s = pd(e).rundown.find(x => x.id === segId); if (!s) return false; s.kept = true; return true; }

  /* ---------- question bank ---------- */
  const qKey = t => low(t).replace(/[^\w]+/g, ' ').trim();
  /** a question for the bank → it (null when empty or already there) */
  function addQuestion(S, text, tags = '') {
    text = String(text || '').replace(/^\s*(?:\d+[.)]|[•\-*])\s*/, '').trim(); if (!text) return null;
    if (S.questions.some(q => qKey(q.text) === qKey(text))) return null;
    const q = { id: newId(), text, tags: String(tags || '').trim(), uses: 0 }; S.questions.push(q); return q;
  }
  /** every question in a block of text (one per line, numbered or not) → how many were new */
  const bankQuestions = (S, text, tags = '') => String(text || '').split('\n').filter(l => addQuestion(S, l, tags)).length;
  function setQuestion(S, id, k, v) { const q = S.questions.find(x => x.id === id); return !!q && setField(q, ['text', 'tags'], k, v); }
  const removeQuestion = (S, id) => drop(S, 'questions', id);
  const tagsOf = q => String(q.tags || '').split(',').map(t => t.trim()).filter(Boolean);
  /** the bank, filtered by words and a tag; most asked first */
  const questions = (S, f = {}) => S.questions.filter(q => has(f.q, q.text, q.tags) && (!f.tag || tagsOf(q).some(t => low(t) === low(f.tag)))).sort((a, b) => (b.uses || 0) - (a.uses || 0));
  const questionTags = S => [...new Set(S.questions.flatMap(tagsOf))].sort((a, b) => a.localeCompare(b));
  /** add a bank question to an episode guest's questions (numbered on) → true */
  function ask(S, id, g) {
    const q = S.questions.find(x => x.id === id); if (!q || !g) return false;
    const lines = String(g.questions || '').split('\n').filter(l => l.trim()); if (lines.some(l => qKey(l.replace(/^\s*(?:\d+[.)]|[•\-*])\s*/, '')) === qKey(q.text))) return false;
    const numbered = !lines.length || lines.every(l => /^\s*\d+[.)]/.test(l));
    g.questions = [...lines, numbered ? `${lines.length + 1}. ${q.text}` : q.text].join('\n'); q.uses = (q.uses || 0) + 1; return true;
  }

  /* ---------- segment library & episode templates ---------- */
  function saveSegment(S, seg) { const x = Object.assign({ id: newId() }, pick(seg, SEG_FIELDS)); S.segments.push(x); return x; }
  function setSegment(S, id, k, v) { const x = S.segments.find(s => s.id === id); return !!x && setField(x, SEG_FIELDS, k, v); }
  const removeSegment = (S, id) => drop(S, 'segments', id);
  /** a saved segment into an episode's plan → the new segment */
  function insertSegment(S, id, plan) { const x = S.segments.find(s => s.id === id); return x ? PodcastModel.addSegment(plan, Object.assign(pick(x, SEG_FIELDS), { status: 'Planned' })) : null; }
  /** an episode's format as a template → the template */
  function saveTemplate(S, e, name, now = 0) {
    const t = { id: newId(), name: String(name || '').trim() || (e.title ? `Like “${e.title}”` : 'Episode template'), desc: '', data: ShowModel.formatOf(e.data), created: now };
    t.desc = summary(t); S.templates.push(t); return t;
  }
  function setTemplate(S, id, k, v) { const t = S.templates.find(x => x.id === id); if (!t || !['name', 'desc'].includes(k)) return false; t[k] = v; return true; }
  const removeTemplate = (S, id) => drop(S, 'templates', id);
  /** what a template sets up, in words */
  function summary(t) {
    const p = (t.data && t.data.podcast) || {}, n = (p.rundown || []).length, sp = (p.sponsors || []).length, F = PodcastModel.FORMATS.find(f => f[0] === p.format);
    return [F ? F[1] : '', p.medium === 'video' ? 'filmed' : '', n ? `${n} ${p.format === 'freeflow' ? 'topic' : 'segment'}${n === 1 ? '' : 's'}` : '', sp ? `${sp} sponsor slot${sp === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
  }
  /** a new episode from a template → the episode */
  function fromTemplate(S, id, o, blank, now) { const t = S.templates.find(x => x.id === id); return t ? ShowModel.add(S, o, blank, { data: t.data }, now) : null; }

  return { GUEST_STATUS, GUEST_TONE, GUEST_FIELDS, PROFILE, DEAL_FIELDS, READ, IDEA_KINDS, IDEA_STATUS, SEG_FIELDS, ensure,
    guest, addGuest, setGuest, removeGuest, appearances, guestRows, book, adopt, collect, pushProfile,
    deal, addDeal, setDeal, removeDeal, reads, dealStats, dealTotals, place, adoptRead, invoiced,
    addIdea, setIdea, removeIdea, ideas, useIdea, parked, keepParked, dismissParked,
    saveSegment, setSegment, removeSegment, insertSegment, saveTemplate, setTemplate, removeTemplate, summary, fromTemplate,
    addQuestion, bankQuestions, setQuestion, removeQuestion, questions, questionTags, tagsOf, ask };
})();
