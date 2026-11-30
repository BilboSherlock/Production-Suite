'use strict';
/* Shows & episodes — model tests */
const SHM = ShowModel;
const shBlank = () => ({ podcast: { format: 'structured', rundown: [], guests: [], sponsors: [], gear: [], notes: { audioCues: [], tags: '' }, video: {} }, blocks: [{ id: 'b0', type: 'scene', text: '' }], sceneMeta: {}, revisions: [], snapshots: [], tags: [], lined: [], story: null, beats: { items: [], links: [] } });
/** an older, single-episode podcast project */
const shLegacy = () => ({ id: 'p1', title: 'Pilot', mode: 'podcast', created: 1, updated: 2, people: [{ id: 'x' }], series: { id: 's', season: 2, ep: 3 },
  podcast: { format: 'freeflow', rundown: [{ id: 'r1', title: 'Cold open', dur: 2, status: 'Covered', guestId: 'g1', sponsorId: 'sp1', bullets: 'secret' }], guests: [{ id: 'g1', name: 'Ann' }], sponsors: [{ id: 'sp1', name: 'Acme', recorded: true }], gear: [{ id: 'k', inv: 'i', book: 'b' }], notes: { audioCues: ['Theme'], tags: 'tech', summary: 'Ep 1 notes' }, video: {} },
  blocks: [{ id: 'b1', type: 'scene', text: 'SEGMENT 1' }], sceneMeta: { b1: { note: 'n' } }, revisions: [], snapshots: [], tags: [], lined: [] });

test('show: an older project becomes a show, and its sections follow the open episode', () => {
  const P = shLegacy(), S = SHM.attach(P, shBlank, 10);
  eq([S.episodes.length, S.numbering, SHM.code(S, S.episodes[0]), S.episodes[0].title, P.podcast.format, P.blocks[0].id, P.people.length], [1, 'seasons', 'S02E03', 'Pilot', 'freeflow', 'b1', 1]);
  eq([Object.keys(P).includes('podcast'), Object.keys(P).includes('blocks'), JSON.parse(JSON.stringify(P)).podcast, S.episodes[0].data.story, S.episodes[0].data.beats], [false, false, undefined, null, { items: [], links: [] }], 'links are not saved; missing sections are filled');
  eq(SHM.attach(P, shBlank, 10), S, 'attaching again changes nothing');
  const e2 = SHM.add(S, { title: 'Two' }, shBlank, SHM.cur(P), 20);
  eq([e2.season, e2.number, SHM.code(S, e2), e2.data.podcast.format, e2.data.podcast.rundown.map(r => [r.title, r.status, r.guestId, r.bullets, r.sponsorId === e2.data.podcast.sponsors[0].id]), e2.data.podcast.sponsors[0].recorded, e2.data.podcast.gear[0].book, e2.data.podcast.notes.audioCues, e2.data.podcast.notes.summary, e2.data.podcast.guests],
    [2, 4, 'S02E04', 'freeflow', [['Cold open', 'Planned', '', '', true]], false, '', ['Theme'], undefined, []], 'a new episode takes the format, not the content');
  eq([SHM.select(P, e2.id), P.podcast === e2.data.podcast, P.blocks[0].id], [true, true, 'b0']);
  P.podcast = { format: 'scripted' }; eq([e2.data.podcast.format, S.episodes[0].data.podcast.format], ['scripted', 'freeflow'], 'writing a section writes the open episode');
  const back = JSON.parse(JSON.stringify(P)); SHM.attach(back, shBlank, 30);
  eq([back.show.episodes.length, back.podcast.format === 'freeflow' || back.podcast.format === 'scripted', back.show.episodes[1].data.podcast.format], [2, true, 'scripted'], 'a saved copy loads back');
});

test('show: numbering, kinds, order, bin', () => {
  const P = { id: 'p', mode: 'podcast', title: 'T' }, S = SHM.attach(P, shBlank, 1), e1 = S.episodes[0];
  const sp = SHM.add(S, { kind: 'special' }, shBlank, null, 2), sp2 = SHM.add(S, { kind: 'special' }, shBlank, null, 3), e2 = SHM.add(S, {}, shBlank, null, 4);
  eq([SHM.code(S, e1), SHM.code(S, e2), SHM.code(S, sp), SHM.code(S, sp2), SHM.order(S).map(e => e.id)], ['#1', '#2', 'Special', 'Special 2', [e1.id, e2.id, sp.id, sp2.id]]);
  eq([SHM.update(e2, 'status', 'Booked'), SHM.update(e2, 'status', 'Nope'), SHM.update(e2, 'release', 'soon'), SHM.update(e2, 'release', '2026-12-04'), SHM.update(e2, 'id', 'x'), SHM.update(e2, 'number', '7'), e2.number], [true, false, false, true, false, true, 7]);
  eq([SHM.renumber(S), e2.number, SHM.list(S, { q: '#2' }).map(e => e.id), SHM.list(S, { kind: 'special' }).length], [1, 2, [e2.id], 2]);
  const c = SHM.duplicate(S, e2.id, 5); eq([c.title, c.number, c.status, c.release, S.episodes.indexOf(c)], ['Untitled (copy)', 3, 'Idea', '', S.episodes.indexOf(e2) + 1]);
  eq([SHM.remove(S, c.id, 100), SHM.live(S).length, SHM.bin(S).length, SHM.select(P, c.id), SHM.restore(S, c.id), SHM.remove(S, c.id, 100)], [true, 4, 1, false, true, true]);
  eq([SHM.purge(S, 100 + 864e5), S.episodes.length, SHM.purge(S, 100 + 31 * 864e5), S.episodes.length], [0, 5, 1, 4], 'the bin keeps an episode for 30 days');
  ['a', 'b', 'c'].forEach(() => SHM.remove(S, SHM.live(S)[0].id, 7)); eq([SHM.live(S).length, SHM.remove(S, SHM.live(S)[0].id, 7)], [1, false], 'the last episode stays');
  SHM.setNumbering(S, 'seasons'); const s2 = SHM.add(S, { season: 2 }, shBlank, null, 8); eq([SHM.code(S, s2), SHM.seasons(S)], ['S02E01', [1, 2]]);
});

test('show: hosts and who is on each episode', () => {
  const P = { id: 'p', mode: 'podcast' }, S = SHM.attach(P, shBlank, 1), e = S.episodes[0];
  const a = SHM.addHost(S, { name: 'Ana' }), b = SHM.addHost(S, { name: 'Ben', role: 'Co-host' }), g = SHM.addHost(S, { name: 'Gus', regular: false, role: 'Regular' });
  eq([SHM.hostsOf(S, e).map(h => h.name), SHM.setHost(S, b.id, 'role', 'Boss'), SHM.setHost(S, b.id, 'regular', 0), SHM.hostsOf(S, e).map(h => h.name)], [['Ana', 'Ben'], false, true, ['Ana']]);
  SHM.setOnEpisode(S, e, g.id, true); SHM.setHost(S, b.id, 'regular', true);
  eq([e.hosts, SHM.hostsOf(S, e).map(h => h.name)], [[a.id, g.id], ['Ana', 'Gus']], 'an episode with its own line-up keeps it');
  e.data.podcast.guests.push({ id: 'g1' }, { id: 'g2' });
  eq([SHM.lineup(S, e).people, SHM.removeHost(S, g.id), e.hosts, SHM.followRegulars(e), SHM.hostsOf(S, e).length], [4, true, [a.id], true, 2]);
});

test('show: the board, the calendar and the release plan', () => {
  const P = { id: 'p', mode: 'podcast' }, S = SHM.attach(P, shBlank, 1), [e1] = S.episodes;
  const e2 = SHM.add(S, {}, shBlank, null, 2), e3 = SHM.add(S, {}, shBlank, null, 3), e4 = SHM.add(S, {}, shBlank, null, 4);
  Object.assign(e1, { status: 'Published', release: '2026-11-02' }); Object.assign(e2, { status: 'Editing', release: '2026-11-09', recorded: '2026-11-05' }); Object.assign(e3, { status: 'Booked', release: '2026-12-07' });
  SHM.setCadence(S, 7);
  const Pl = SHM.plan(S, '2026-11-20');
  eq([Pl.released.map(e => e.id), Pl.overdue.map(e => e.id), Pl.next.id, Pl.gaps.map(g => [g.after.id, g.before.id, g.days]), Pl.suggest, Pl.unscheduled.map(e => e.id)],
    [[e1.id], [e2.id], e3.id, [[e2.id, e3.id, 28]], '2026-12-14', [e4.id]]);
  const M = SHM.month(S, '2026-11');
  eq([M.days.length, M.first, Object.keys(M.items).sort(), M.items['2026-11-05'][0].what], [30, 6, ['2026-11-02', '2026-11-05', '2026-11-09'], 'record'], 'November 2026 starts on a Sunday');
  eq([SHM.board(S).map(c => c.episodes.length), SHM.stats(S).inProgress, SHM.shiftMonth('2026-12', 1)], [[1, 0, 1, 0, 1, 0, 1], 2, '2027-01']);
});

test('show: outline for undo, and combining a series of projects', () => {
  const P = shLegacy(); SHM.attach(P, shBlank, 1); const S = P.show, e1 = S.episodes[0], data = e1.data;
  const O = JSON.parse(JSON.stringify(SHM.outline(S)));
  eq([O.episodes[0].data, S.episodes[0].data === data], [undefined, true], 'the outline leaves the sections out');
  e1.title = 'Changed'; SHM.addHost(S, { name: 'X' });
  SHM.restoreOutline(P, O, shBlank); eq([P.show.episodes[0].title, P.show.roster.length, P.show.episodes[0].data === data, P.podcast === data.podcast], ['Pilot', 0, true, true]);
  const other = shLegacy(); Object.assign(other, { id: 'p2', title: 'Second' }); other.series = { season: 2, ep: 5 }; other.podcast.format = 'scripted';
  eq([SHM.combine(P, [P, other, { mode: 'screenplay' }], shBlank, 9), P.show.combined, SHM.combine(P, [other], shBlank, 9)], [1, ['p2'], 0], 'a project is combined once');
  const added = P.show.episodes[1];
  eq([added.title, SHM.code(P.show, added), added.data.podcast.format, added.data.podcast !== other.podcast, other.podcast.format], ['Second', 'S02E05', 'scripted', true, 'scripted'], 'the source project is copied, not moved');
});
