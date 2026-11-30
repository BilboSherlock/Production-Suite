'use strict';
/* Inventory — model and view-model tests */
const IVM = InventoryModel;
const invData = () => {
  const S = IVM.normalize({});
  const cam = IVM.add(S, 'gear', { name: 'FX6', make: 'Sony', cat: 'Camera', qty: 2, value: '5000' });
  const mic = IVM.add(S, 'gear', { name: 'MKH 416', cat: 'Audio', qty: 1 });
  const song = IVM.add(S, 'music', { name: 'Theme', licence: 'Sync, 2 years', expires: '2026-01-01' });
  return { S, cam, mic, song };
};

test('inventory: items, kinds and planned upgrades', () => {
  const { S, cam, song } = invData();
  eq([IVM.normalize({ items: [{ id: 'x', name: 'Old' }, null], bookings: [{}, { item: 'x' }] }).items[0].upgrades, IVM.normalize(null).items], [[], []]);
  eq([IVM.update(cam, 'qty', '3.7'), cam.qty, IVM.update(cam, 'nope', 1), IVM.update(song, 'kind', 'artwork'), song.cat, IVM.update(song, 'kind', 'zzz')], [true, 3, false, true, 'Logo', false]);
  eq([IVM.title(cam), IVM.full(cam), IVM.title({ make: 'Rode', model: 'NTG3' }), IVM.lendable(cam), IVM.lendable(song)], ['FX6', 'FX6 — Sony', 'Rode NTG3', true, false]);
  const u1 = IVM.addUpgrade(cam, { name: 'FX9', cost: '9000', priority: 'Must have' }), u2 = IVM.addUpgrade(cam, { name: 'Better batteries', cost: '400' });
  eq([IVM.setUpgrade(cam, u2.id, 'priority', 'Nice to have'), IVM.setUpgrade(cam, u2.id, 'priority', 'Soon'), IVM.setUpgrade(cam, 'zz', 'name', 'x')], [true, false, false]);
  const U = IVM.upgrades(S); eq([U.groups.map(g => [g.priority, g.rows.map(r => r.up.name), g.total]), U.total], [[['Must have', ['FX9'], 9000], ['Nice to have', ['Better batteries'], 400]], 9400]);
  const c = IVM.duplicate(S, cam.id); eq([c.name, c.upgrades.length, c.upgrades[0].id !== u1.id, S.items.indexOf(c), IVM.stats(S).value], ['FX6 (copy)', 2, true, 1, 30000]);
  eq(IVM.rows(S, 'gear', 'sony').map(it => it.name), ['FX6', 'FX6 (copy)']);
});

test('inventory: bookings, availability and clashes', () => {
  const { S, cam, mic, song } = invData();
  eq([IVM.addBooking(S, { item: song.id, from: '2026-05-01', to: '2026-05-02' }), IVM.addBooking(S, { item: cam.id, from: '2026-05-03', to: '2026-05-01' })], [null, null], 'only gear is lent, and dates must make sense');
  const a = IVM.addBooking(S, { item: cam.id, qty: 1, from: '2026-05-01', to: '2026-05-05', projectTitle: 'A' });
  const b = IVM.addBooking(S, { item: cam.id, qty: 1, from: '2026-05-04', to: '2026-05-08', projectTitle: 'B' });
  eq([IVM.available(S, cam, '2026-05-04', '2026-05-05'), IVM.available(S, cam, '2026-05-06', '2026-05-09'), IVM.available(S, cam, '2026-05-01', '2026-05-03', a.id), IVM.clashes(S)], [0, 1, 2, []]);
  const c = IVM.addBooking(S, { item: cam.id, qty: 1, from: '2026-05-05', to: '2026-05-05', projectTitle: 'C' });
  eq(IVM.clashes(S).sort(), [a.id, b.id, c.id].sort(), 'three on a day with two cameras: every booking that day clashes');
  IVM.setBooking(c, 'status', 'Returned'); eq(IVM.clashes(S), [], 'returned gear is free again');
  eq([IVM.setBooking(b, 'from', '2026-05-10'), b.to, IVM.setBooking(b, 'from', 'soon'), IVM.setBooking(b, 'qty', 0), b.qty], [true, '2026-05-10', false, true, 1], 'the end moves with a later start');
  mic.condition = 'Broken'; const m = IVM.addBooking(S, { item: mic.id, from: '2026-05-01', to: '2026-05-01' }); eq([IVM.available(S, mic), IVM.clashes(S)], [0, [m.id]], 'broken gear is never free');
  eq(IVM.whereIs(S, cam, '2026-05-02'), { tone: 'ok', text: '1 of 2 in use — A until 2026-05-05', booking: a });
  IVM.setBooking(a, 'qty', 2); eq(IVM.whereIs(S, cam, '2026-05-02').text, 'In use — A until 2026-05-05');
  IVM.setBooking(a, 'status', 'Out'); eq(IVM.whereIs(S, cam, '2026-05-07').tone, 'warn', 'out past its return date → overdue');
  eq([IVM.whereIs(S, cam, '2026-04-01').text, IVM.whereIs(S, song, '2027-01-01').text, IVM.whereIs(S, mic, '2026-05-01').text], ['Available · next: A from 2026-05-01', 'Licence expired', 'Broken']);
  eq([IVM.remove(S, cam.id), S.bookings.length], [3, 1], 'deleting an item deletes its bookings');
});

test('inventory: projects, the calendar and backups', () => {
  const { S, cam } = invData();
  const P = { id: 'p', title: 'Shoot', days: [{ date: '2026-06-03' }, { date: '2026-06-01' }, {}] }, Q = { id: 'q', title: 'Other', days: [] };
  eq([IVM.projectRange(P), IVM.projectRange(Q)], [{ from: '2026-06-01', to: '2026-06-03' }, null]);
  const b = IVM.bookForProject(S, P, cam.id, 1), k = IVM.bookForProject(S, P, cam.id, 1, { from: '2026-06-10', to: '2026-06-11' });
  eq([b.auto, b.from, b.to, k.auto, IVM.bookForProject(S, Q, cam.id, 1)], [true, '2026-06-01', '2026-06-03', false, null]);
  P.title = 'Shoot 2'; P.days.push({ date: '2026-06-05' });
  eq([IVM.refresh(S, { p: P }), b.projectTitle, b.to, k.to, IVM.refresh(S, {}), S.bookings.length], [3, 'Shoot 2', '2026-06-05', '2026-06-11', 2, 0], 'titles and automatic dates follow; bookings of deleted projects go');
  IVM.addBooking(S, { item: cam.id, from: '2026-05-30', to: '2026-06-02' }); IVM.addBooking(S, { item: cam.id, qty: 2, from: '2026-06-02', to: '2026-07-04' });
  const M = IVM.month(S, '2026-06');
  eq([M.days.length, M.from, M.to, M.rows.length, M.rows[0].bars.map(x => [x.start, x.span, x.clash])], [30, '2026-06-01', '2026-06-30', 1, [[0, 2, true], [1, 29, true]]]);
  eq([IVM.month(S, '2026-02').days.length, IVM.shiftMonth('2026-12', 1), IVM.shiftMonth('2026-01', -1)], [28, '2027-01', '2025-12']);
  eq(IVM.choices(S, { from: '2026-06-02', to: '2026-06-02' }, 'mkh').map(c => [c.item.name, c.free, c.total]), [['MKH 416', 1, 1]]);
  const T = IVM.normalize({}); eq([IVM.merge(T, S), IVM.merge(T, S), T.items.length, T.bookings.length], [3, 0, 3, 2]);
  eq(IVM.csv(S)[1].slice(0, 3), ['Gear', 'Camera', 'FX6']);
});

test('inventory vm: the page and a project gear list linked to it', () => {
  const { S, cam, mic } = invData(); let saves = 0;
  const P = { id: 'p', title: 'Shoot', mode: 'photo', days: [{ date: '2026-06-01' }, { date: '2026-06-02' }], photo: { gear: [] } }, projects = { p: P };
  const fx = { data: () => S, save: () => saves++, projects: () => projects, today: () => '2026-06-01' }, store = { touches: 0, touch() { this.touches++; } };
  const vm = new InventoryVM({ ui: {}, store, fx });
  eq([vm.tab, vm.kind, vm.month, vm.rows.length, vm.countText], ['items', 'all', '2026-06', 3, '3 of 3']);
  vm.setKind('gear'); vm.setQuery('fx'); eq(vm.rows.map(r => [r.item.name, r.where.text]), [['FX6', 'Available']]);
  const bk = vm.book({ item: cam.id, qty: 2, project: 'p', from: '2026-06-01', to: '2026-06-02' });
  eq([bk.projectTitle, bk.auto, vm.rows[0].where.tone, vm.projects[0].range], ['Shoot', true, 'busy', { from: '2026-06-01', to: '2026-06-02' }]);
  vm.setBooking(bk.id, 'project', 'zz'); eq([bk.project, bk.projectTitle], ['', '']);
  vm.shiftMonth(1); eq(vm.month, '2026-07'); vm.shiftMonth(0); eq(vm.month, '2026-06');
  const L = new GearLinkVM({ project: () => P, store, ui: {}, fx });
  eq([L.hasInventory, L.choices('').map(c => [c.item.name, c.free])], [true, [['FX6', 0], ['MKH 416', 1]]]);
  eq(L.add([{ item: mic.id, qty: 1 }, { item: 'nope', qty: 1 }]), 1);
  const g = P.photo.gear[0]; eq([g.name, g.cat, g.source, g.inv, !!g.book, L.status(g)], ['MKH 416', 'Other', 'Owned', mic.id, true, { text: 'Booked from inventory 2026-06-01–2026-06-02', warn: false }]);
  g.qty = 3; L.qtyChanged(g); eq(L.status(g), { text: 'Clash: only 1 free 2026-06-01–2026-06-02', warn: true });
  L.removing(g); eq([S.bookings.length, L.status(g).text], [1, 'Not booked — set shoot dates, then book it']);
  eq(!!L.bookNow(g), true); P.days = []; eq(L.bookNow(Object.assign({}, g, { book: '' })), null, 'no shoot dates → nothing to book');
  eq([invCatFor('Camera', GearModel.kind('podcast').cats), invCatFor('Audio', GearModel.kind('podcast').cats), invCatFor('Lighting', GearModel.kind('photo').cats)], ['Cameras & Video (Vodcast)', 'Microphones', 'Lighting']);
  assert(saves >= 3 && store.touches >= 3, 'saved');
});
