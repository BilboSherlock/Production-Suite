'use strict';
/* Show records — guest list, sponsor deals, ideas backlog, segment library, templates */
const SB = ShowBook;
const sbShow = () => { const P = { id: 'p', mode: 'podcast', title: 'Show' }; SHM.attach(P, shBlank, 1); return P; };

test('show records: the guest list, booking and history', () => {
  const P = sbShow(), S = P.show, [e1] = S.episodes, e2 = SHM.add(S, {}, shBlank, null, 2);
  eq([S.guests, S.deals, S.ideas, S.segments, S.templates], [[], [], [], [], []], 'a show starts with empty records');
  const ann = SB.addGuest(S, { name: 'Ann Lee', title: 'Astronomer', status: 'Contacted' }, 5);
  eq([SB.setGuest(S, ann.id, 'status', 'Maybe'), SB.setGuest(S, ann.id, 'email', 'a@x.y'), SB.setGuest(S, ann.id, 'id', 'z')], [false, true, false]);
  const g = SB.book(S, ann.id, e2);
  eq([g.name, g.title, g.showGuestId, ann.status, SB.book(S, ann.id, e2) === g, e2.data.podcast.guests.length], ['Ann Lee', 'Astronomer', ann.id, 'Confirmed', true, 1], 'booking copies the profile once');
  e1.data.podcast.guests.push({ id: 'old', name: 'ann lee', release: 'Signed' }, { id: 'x', name: 'Bob', release: 'Needed' }, { id: 'y', name: 'Guest Name' });
  e1.status = 'Published';
  e1.data.podcast.guests.push(PodcastModel.guest({ id: 'z', name: 'Zed' }));
  const c = SB.collect(S, 6);
  eq([c.added, c.linked, c.episodes.length, S.guests.map(x => x.name), e1.data.podcast.guests.map(x => !!x.showGuestId)], [2, 3, 1, ['Ann Lee', 'Bob', 'Zed'], [true, true, false, true]], 'collecting matches names and skips placeholders');
  eq([S.guests[2].title, S.guests[2].bio], ['', ''], 'sample text is not copied to the list');
  const rows = SB.guestRows(S), a = rows.find(r => r.g === ann);
  eq([a.apps.length, a.done.length, a.next.e.id, a.release, rows.find(r => r.g.name === 'Bob').g.status], [2, 1, e2.id, 'Needed', 'Appeared']);
  eq(SB.guestRows(S, { q: 'astro' }).map(r => r.g.name), ['Ann Lee']);
  ann.bio = 'New bio'; eq([SB.pushProfile(S, ann.id).map(e => e.id), g.bio, e1.data.podcast.guests[0].bio], [[e2.id], 'New bio', undefined], 'only episodes not recorded yet take profile changes');
  const touched = SB.removeGuest(S, ann.id);
  eq([touched.length, g.showGuestId, g.name], [2, '', 'Ann Lee'], 'removing a guest keeps the episodes’ copies');
});

test('show records: sponsor deals across episodes', () => {
  const P = sbShow(), S = P.show, [e1] = S.episodes, e2 = SHM.add(S, {}, shBlank, null, 2);
  const d = SB.addDeal(S, { name: 'Acme', reads: 4, rate: 250, code: 'ACME', start: '2026-11-01', end: '2026-12-31' });
  eq([SB.setDeal(S, d.id, 'start', 'soon'), SB.setDeal(S, d.id, 'rate', '300'), d.rate], [false, true, 300]);
  const r1 = SB.place(S, d.id, e1), r2 = SB.place(S, d.id, e2);
  eq([r1.name, r1.code, r1.dealId], ['Acme', 'ACME', d.id]);
  r1.recorded = true; e1.status = 'Published';
  eq(SB.dealStats(S, d, '2026-11-30'), { placed: 2, recorded: 1, published: 1, left: 2, toInvoice: 1, due: 300, value: 1200, live: true });
  eq([SB.invoiced(S, d.id), SB.dealStats(S, d).toInvoice, SB.dealStats(S, d, '2027-01-05').live, SB.dealTotals(S).left], [true, 0, false, 2]);
  e2.data.podcast.sponsors.push({ id: 'loose', name: 'acme' }, { id: 'new', name: 'Bolt' });
  eq([SB.adoptRead(S, e2, 'loose').id, SB.adoptRead(S, e2, 'new').name, S.deals.length], [d.id, 'Bolt', 2], 'a read joins the deal of the same sponsor');
  eq([SB.removeDeal(S, d.id).length, r1.dealId, r2.dealId], [2, '', '']);
});

test('show records: ideas, parked tangents, segment library and templates', () => {
  const P = sbShow(), S = P.show, [e1] = S.episodes;
  const i = SB.addIdea(S, { title: 'AI and radio', notes: 'Angle: old tech', kind: 'nope' }, 3);
  eq([i.kind, i.status, SB.setIdea(S, i.id, 'status', 'Later'), SB.ideas(S, { q: 'radio' }).length], ['topic', 'Open', false, 1]);
  const s = SB.useIdea(S, i.id, e1);
  eq([s.title, s.bullets, i.status, i.usedIn, SB.ideas(S, { status: 'Open' }).length], ['AI and radio', 'Angle: old tech', 'Used', e1.id, 0]);
  e1.data.podcast.rundown.push({ id: 't1', title: 'Tangent', parked: true, status: 'Planned' }, { id: 't2', title: 'Done', parked: true, status: 'Covered' });
  eq(SB.parked(S).length, 0, 'tangents show once the episode is recorded');
  e1.status = 'Recorded';
  eq(SB.parked(S).map(x => x.s.id), ['t1']);
  const k = SB.keepParked(S, e1, 't1', 4); eq([k.title, k.from, SB.parked(S).length, S.ideas[0] === k], ['Tangent', e1.id, 0, true]);
  const lib = SB.saveSegment(S, { id: 'z', title: 'Listener mail', dur: 6, bullets: 'Read two', status: 'Covered', guestId: 'g' });
  eq([lib.id !== 'z', lib.status, lib.guestId], [true, undefined, undefined], 'the library keeps the segment, not its state');
  const plan = e1.data.podcast, ins = SB.insertSegment(S, lib.id, plan);
  eq([ins.title, ins.dur, ins.status, plan.rundown.includes(ins)], ['Listener mail', 6, 'Planned', true]);
  e1.data.podcast.sponsors.push({ id: 'sp', name: 'Acme', dealId: 'd1', recorded: true });
  const t = SB.saveTemplate(S, e1, '', 5);
  eq([t.name, t.data.podcast.rundown.some(r => r.parked || r.kept), t.data.podcast.sponsors[0].dealId, t.data.podcast.sponsors[0].recorded, typeof t.desc], ['Like “Show”', false, 'd1', false, 'string']);
  const e = SB.fromTemplate(S, t.id, { title: 'From T' }, shBlank, 6);
  eq([e.title, e.data.podcast.rundown.length, e.data.podcast.rundown[0].id !== t.data.podcast.rundown[0].id, e.data.podcast.sponsors[0].dealId], ['From T', plan.rundown.length, true, 'd1']);
});
