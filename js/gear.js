'use strict';
/* ===================================================================
   Gear & rentals — VIEW, for photo shoots and podcasts (a podcast's
   gear is the open episode's). Rules: js/models/gear.model.js; screen
   state and commands: js/viewmodels/gear.vm.js. Booking owned gear
   from the Inventory: js/inventory.js (GearLinkVM).
   =================================================================== */

Views.gear = function (root) {
  const vm = new GearVM(), L = new GearLinkVM(), P = () => vm.P;
  const wrap = h('div', { class: 'page', style: { maxWidth: '1250px' } }), dl = h('datalist', { id: 'dl-gearsrc' });
  root.append(wrap, dl);
  function reports(e) {
    const K = vm.kind;
    menu(e.currentTarget, [
      { label: 'Pack list (print)', icon: 'print', onClick: () => printTable(K.packTitle, ['☐', 'Category', 'Item', 'Qty', 'Source', 'Status'], vm.packRows(), { landscape: false }) },
      { label: 'Rental order by source (print)', icon: 'print', onClick: () => { const R = vm.rentals(); if (!R.length) return toast('No rental items — set Source to the rental house name.', true); printTable('Rental orders', ['Item', 'Qty', 'Days', 'Pick-up', 'Return', 'Total'], R.flatMap(r => [{ grp: `${r.source} — ${money(r.total)}` }, ...r.items.map(g => [g.name, g.qty, GearModel.days(g, vm.nDays), g.pickup, g.ret, money(vm.cost(g))])]), { landscape: false }); } },
      { label: 'CSV', icon: 'download', onClick: () => download(slug(P().title) + '-gear.csv', toCSV(vm.csv()), 'text/csv') }]);
  }
  function toBudget() { const n = vm.toBudget(); toast(n ? `Budget updated with ${n} gear line${n > 1 ? 's' : ''}` : 'Add a day rate to gear items first.', !n); }
  function rowEl(g) {
    const tot = h('td', { style: { whiteSpace: 'nowrap', fontWeight: 600 } }, money(vm.cost(g)));
    const f = (k, o = {}) => h('input', { class: 'cell', type: o.type, list: o.list, min: o.type === 'number' ? 0 : undefined, value: g[k] || '', placeholder: o.ph || '', style: o.w ? { width: o.w } : {},
      oninput: e => { vm.set(g.id, k, e.target.value); tot.textContent = money(vm.cost(g)); if (k === 'qty' && g.inv) L.qtyChanged(g); }, onchange: k === 'qty' && g.inv ? () => vm.refresh() : undefined });
    return h('tr', { 'data-key': g.id }, h('td', {}, f('name', { ph: 'Item' }), invRowNote(L, g, () => vm.refresh())), h('td', {}, f('qty', { type: 'number', w: '58px' })), h('td', {}, f('source', { list: 'dl-gearsrc', ph: 'Owned / rental house' })), h('td', {}, f('rate', { type: 'number', w: '84px' })), h('td', {}, f('days', { type: 'number', w: '58px', ph: String(vm.nDays || 1) })), tot,
      h('td', {}, f('pickup', { type: 'date' })), h('td', {}, f('ret', { type: 'date' })),
      h('td', {}, h('select', { class: 'cell', onchange: e => vm.set(g.id, 'status', e.target.value) }, vm.kind.statuses.map(s => h('option', { selected: s === g.status }, s)))),
      h('td', { style: { width: '70px' } }, ibtn('copy', 'Duplicate', () => vm.duplicate(g.id)), ibtn('trash', 'Delete', () => { L.removing(g); vm.remove(g.id); }, 'danger')));
  }
  function draw() {
    const K = vm.kind, G = vm.groups, S = vm.stats, f = vm.f, n = vm.gear.length;
    morph(dl, vm.sources.map(x => h('option', { value: x })));
    morph(wrap, [pageShell(K.title, K.sub,
      h('button', { class: 'btn', onclick: reports }, icon('print', 15), 'Reports'),
      h('button', { class: 'btn', title: 'Create budget lines from items with a day rate', onclick: toBudget }, icon('dollar', 15), 'Send to budget'),
      h('button', { class: 'btn', title: 'Add gear you own from the Inventory and book it for this project', onclick: () => invPickDialog(L, () => vm.refresh()) }, icon('box', 15), 'From inventory'),
      h('button', { class: 'btn primary', onclick: e => menu(e.currentTarget, K.cats.map(c => ({ label: c, onClick: () => vm.add(c) }))) }, icon('plus', 15), 'Add item')),
      h('div', { class: 'sum', 'data-key': 'sum', style: { marginBottom: '14px' } }, h('div', {}, h('span', {}, 'Items'), h('b', {}, String(S.count))), h('div', {}, h('span', {}, 'Ready'), h('b', {}, `${S.ready}/${S.count}`)), h('div', {}, h('span', {}, 'Rental & gear cost'), h('b', { style: { color: 'var(--accent)' } }, money(S.total)))),
      h('div', { class: 'row wrap', 'data-key': 'filters', style: { marginBottom: '8px' } },
        h('input', { class: 'inp', value: f.q, placeholder: K.search, style: { width: '220px' }, oninput: e => vm.setSearch(e.target.value) }),
        h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setStatusFilter(e.target.value) }, h('option', { value: '', selected: !f.status }, 'Any status'), K.statuses.map(s => h('option', { selected: s === f.status }, s))),
        n ? null : h('button', { class: 'btn', 'data-key': 'starter', onclick: () => vm.addStarter() }, icon('wand', 15), K.starterLabel),
        vm.hasVideoKit ? h('button', { class: 'btn', 'data-key': 'videokit', title: 'Cameras, lenses, lights, switcher, cards and a slate', onclick: () => { const k = vm.addVideoKit(); toast(`Added ${k} camera & lighting item${k === 1 ? '' : 's'}`); } }, icon('camera', 15), 'Add camera & lighting kit') : null),
      G.length ? h('div', { 'data-key': 'list' }, G.map(({ cat, items }) => [
        h('h3', { 'data-key': 'h:' + cat, style: { fontSize: '14px', margin: '18px 0 6px', textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--muted)' } }, `${cat} · ${items.length}`),
        h('div', { class: 'rep-wrap', 'data-key': 't:' + cat }, h('table', { class: 'tbl wide gear-t' }, h('thead', {}, h('tr', {}, ['Item', 'Qty', 'Source', 'Rate / day', 'Days', 'Total', 'Pick-up', 'Return', 'Status', ''].map(x => h('th', {}, x)))),
          h('tbody', {}, items.map(rowEl))))]))
        : h('div', { class: 'empty', 'data-key': 'empty' }, h('h3', {}, n ? 'Nothing matches' : 'No gear yet'), h('p', {}, K.empty))]);
  }
  return bindView(vm, draw);
};
