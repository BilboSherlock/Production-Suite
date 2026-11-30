'use strict';
/* ===================================================================
   Inventory — what you own, shared by every production: gear, music,
   artwork and other assets, a booking calendar that lends gear to
   projects, and planned upgrades. VIEW (and where the inventory is
   stored). Rules: js/models/inventory.model.js; screen state and
   commands: js/viewmodels/inventory.vm.js.
   =================================================================== */
const Inventory = {
  data: InventoryModel.normalize({}),
  async load() {
    try { const v = await DB.getMeta('inventory'); if (v) Inventory.data = InventoryModel.normalize(v); }
    catch (e) { try { Inventory.data = InventoryModel.normalize(JSON.parse(localStorage.getItem('sb-inventory') || '{}')); } catch (x) { } }
  },
  async save() {
    try { await DB.setMeta('inventory', Inventory.data); }
    catch (e) { try { localStorage.setItem('sb-inventory', JSON.stringify(Inventory.data)); } catch (x) { toast('Could not save the inventory', true); } }
  },
};

/* a steady colour for each project on the calendar */
const invHue = id => { let h = 0; for (const c of String(id || 'x')) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const invMonthName = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 1)).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const invOpts = (list, cur) => list.map(x => Array.isArray(x) ? h('option', { value: x[0], selected: x[0] === cur }, x[1]) : h('option', { value: x, selected: x === cur }, x));

/* ---------- a booking (new or existing) ---------- */
function invBookingDialog(vm, { item, booking, project } = {}) {
  const b = booking ? vm.booking(booking) : null, it = vm.item(b ? b.item : item); if (!it) return;
  const P = vm.projects, today = vm.today;
  const first = P.find(p => p.id === (b ? b.project : project)) || null;
  const d = { project: b ? b.project : first ? first.id : '', qty: b ? b.qty : 1, from: b ? b.from : (first && first.range ? first.range.from : today), to: b ? b.to : (first && first.range ? first.range.to : today), status: b ? b.status : 'Booked', note: b ? b.note : '' };
  const free = h('div', { class: 'small', style: { marginTop: '10px' } });
  const proj = h('select', { class: 'inp', onchange: e => { d.project = e.target.value; const p = P.find(x => x.id === d.project); useDates.hidden = !(p && p.range); if (!b && p && p.range) { d.from = from.value = p.range.from; d.to = to.value = p.range.to; } check(); } },
    h('option', { value: '' }, 'Not a project (loan, hire-out, service…)'), P.map(p => h('option', { value: p.id, selected: p.id === d.project }, p.title + (p.range ? ` · ${p.range.from} → ${p.range.to}` : ''))));
  const qty = h('input', { class: 'inp', type: 'number', min: 1, max: it.qty, value: d.qty, style: { width: '90px' }, oninput: e => { d.qty = Math.max(1, +e.target.value || 1); check(); } });
  const from = h('input', { class: 'inp', type: 'date', value: d.from, oninput: e => { d.from = e.target.value; if (d.to < d.from) { d.to = to.value = d.from; } check(); } });
  const to = h('input', { class: 'inp', type: 'date', value: d.to, oninput: e => { d.to = e.target.value; check(); } });
  const useDates = h('button', { class: 'btn sm ghost', hidden: !(first && first.range), onclick: () => { const p = P.find(x => x.id === d.project); if (p && p.range) { d.from = from.value = p.range.from; d.to = to.value = p.range.to; check(); } } }, 'Use the shoot dates');
  const status = h('select', { class: 'inp', onchange: e => { d.status = e.target.value; } }, invOpts(InventoryModel.STATUSES, d.status));
  const note = h('input', { class: 'inp', value: d.note, placeholder: 'Who has it, where it is going…', oninput: e => { d.note = e.target.value; } });
  function check() {
    if (!InventoryModel.validRange(d.from, d.to)) { free.className = 'small csalert'; free.textContent = 'Choose a start and end date (the end on or after the start).'; return false; }
    const n = InventoryModel.available(vm.S, it, d.from, d.to, b && b.id);
    free.className = 'small ' + (d.qty > n ? 'csalert' : 'muted');
    free.textContent = d.qty > n ? (n ? `Only ${n} of ${it.qty} free on those dates` : `None free on those dates`) + ` — booking ${d.qty} will show as a clash.` : `${n} of ${it.qty} free on those dates.`;
    return true;
  }
  const lbl = (t, el) => h('label', { class: 'fld' }, h('span', { class: 'lbl' }, t), el);
  const body = h('div', { class: 'inv-form' },
    h('p', { style: { marginTop: 0 } }, h('b', {}, InventoryModel.full(it)), h('span', { class: 'muted' }, ` · ${it.qty} owned`)),
    lbl('For', proj), h('div', { class: 'row wrap', style: { gap: '10px' } }, lbl('How many', qty), lbl('From', from), lbl('To', to), useDates),
    h('div', { class: 'row wrap', style: { gap: '10px' } }, lbl('Status', status), h('div', { class: 'grow' }, lbl('Note', note))), free);
  check();
  const save = () => {
    if (!check()) return false;
    if (b) { ['project', 'qty', 'from', 'to', 'status', 'note'].forEach(k => { if (String(b[k]) !== String(d[k])) vm.setBooking(b.id, k, d[k]); }); }
    else vm.book(Object.assign({ item: it.id }, d));
    toast(b ? 'Booking updated' : 'Booked');
  };
  modal({ title: b ? 'Edit booking' : 'Book ' + InventoryModel.title(it), body, buttons: [
    b ? { label: 'Delete booking', danger: true, onClick: () => { vm.removeBooking(b.id); toast('Booking deleted'); } } : null,
    { label: 'Cancel' }, { label: b ? 'Save' : 'Book', primary: true, onClick: save }].filter(Boolean) });
}

/* ---------- an item's full record ---------- */
function invItemDialog(vm, id) {
  const it = vm.item(id); if (!it) return;
  const body = h('div', { class: 'inv-form' });
  const fld = (k, label, o = {}) => h('label', { class: 'fld' + (o.wide ? ' wide' : '') }, h('span', { class: 'lbl' }, label),
    o.area ? h('textarea', { class: 'inp', rows: o.rows || 3, placeholder: o.ph || '', oninput: e => vm.set(id, k, e.target.value) }, it[k] || '')
      : h('input', { class: 'inp', type: o.type || 'text', min: o.type === 'number' ? 0 : undefined, value: it[k] ?? '', placeholder: o.ph || '', oninput: e => vm.set(id, k, e.target.value), onchange: o.redraw ? e => vm.set(id, k, e.target.value) : undefined }));
  const sel = (k, label, list) => h('label', { class: 'fld' }, h('span', { class: 'lbl' }, label), h('select', { class: 'inp', onchange: e => vm.set(id, k, e.target.value) }, invOpts(list, it[k])));
  const draw = () => {
    if (!vm.item(id)) return off();
    const gear = InventoryModel.lendable(it), media = it.kind === 'music' || it.kind === 'artwork';
    const ups = it.upgrades.map(u => h('tr', { 'data-key': u.id },
      h('td', {}, h('input', { class: 'cell', value: u.name, placeholder: 'What to get', oninput: e => vm.setUpgrade(id, u.id, 'name', e.target.value) })),
      h('td', {}, h('input', { class: 'cell', value: u.why, placeholder: 'Why it would help the production', oninput: e => vm.setUpgrade(id, u.id, 'why', e.target.value) })),
      h('td', { style: { width: '100px' } }, h('input', { class: 'cell', type: 'number', min: 0, value: u.cost, placeholder: 'Cost', oninput: e => vm.setUpgrade(id, u.id, 'cost', e.target.value) })),
      h('td', { style: { width: '150px' } }, h('select', { class: 'cell', onchange: e => vm.setUpgrade(id, u.id, 'priority', e.target.value) }, invOpts(InventoryModel.PRIORITIES, u.priority))),
      h('td', {}, h('input', { class: 'cell', value: u.link, placeholder: 'Link', oninput: e => vm.setUpgrade(id, u.id, 'link', e.target.value) })),
      h('td', { style: { width: '44px' } }, ibtn('trash', 'Remove upgrade', () => vm.removeUpgrade(id, u.id), 'danger'))));
    const bks = gear ? vm.bookingsOf(id) : [];
    morph(body, [
      h('div', { class: 'inv-grid', 'data-key': 'main' },
        fld('name', 'Name', { ph: 'e.g. A-camera, Hero mic, Main theme' }), sel('kind', 'Kind', InventoryModel.KINDS), sel('cat', 'Category', InventoryModel.CATS[it.kind]),
        fld('make', 'Make'), fld('model', 'Model'), fld('serial', 'Serial / asset tag'),
        fld('qty', 'How many', { type: 'number', redraw: true }), fld('value', 'Value each', { type: 'number' }), fld('purchased', 'Bought', { type: 'date' }),
        fld('location', 'Kept at', { ph: 'Studio, case 3, storage unit…' }), sel('condition', 'Condition', InventoryModel.CONDITIONS),
        media ? fld('expires', 'Licence ends', { type: 'date' }) : h('span'),
        media ? fld('licence', 'Licence / rights', { wide: true, ph: 'Usage, territory, term, who holds the rights' }) : null,
        fld('specs', 'Specs', { area: true, wide: true, ph: gear ? 'Sensor, mount, outputs, battery, weight, power draw…' : 'Format, length, resolution, file location…' }),
        fld('notes', 'Notes', { area: true, wide: true, rows: 2 })),
      h('div', { class: 'pf-sec', 'data-key': 'ups' }, h('h4', {}, 'Planned upgrades'),
        h('div', { class: 'small muted', style: { marginBottom: '6px' } }, 'What you would get if the chance came up — and why it would make the production better.'),
        ups.length ? h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Upgrade', 'Why', 'Cost', 'Priority', 'Link', ''].map(x => h('th', {}, x)))), h('tbody', {}, ups)) : null,
        h('button', { class: 'btn sm', style: { marginTop: '6px' }, onclick: () => vm.addUpgrade(id) }, icon('plus', 13), 'Add a planned upgrade')),
      gear ? h('div', { class: 'pf-sec', 'data-key': 'bks' }, h('h4', {}, 'Bookings'),
        bks.length ? h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['For', 'Qty', 'From', 'To', 'Status', ''].map(x => h('th', {}, x)))),
          h('tbody', {}, bks.map(b => h('tr', { 'data-key': b.id, class: vm.freeFor(b) < b.qty && b.status !== 'Returned' ? 'inv-clash' : '' },
            h('td', {}, b.projectTitle || h('span', { class: 'muted' }, b.note || 'Not a project')), h('td', {}, String(b.qty)), h('td', {}, b.from), h('td', {}, b.to), h('td', {}, b.status),
            h('td', { style: { width: '44px' } }, ibtn('edit', 'Edit booking', () => invBookingDialog(vm, { booking: b.id }))))))) : h('div', { class: 'small muted' }, 'Not booked.'),
        h('button', { class: 'btn sm', style: { marginTop: '6px' }, onclick: () => invBookingDialog(vm, { item: id }) }, icon('calendar', 13), 'Book it')) : null]);
  };
  const off = vm.subscribe(draw); draw();
  const m = modal({ title: InventoryModel.title(it), body, wide: true, onClose: () => { off(); vm.refresh(); }, buttons: [
    { label: 'Delete', danger: true, onClick: () => { confirmBox(`Delete ${InventoryModel.title(it)}${vm.bookingsOf(id).length ? ' and its bookings' : ''}? Projects keep their gear lists.`).then(ok => { if (ok) { m.close(); vm.remove(id); } }); return false; } },
    { label: 'Done', primary: true }] });
}

/* ---------- a project's gear list: add from the inventory ---------- */
function invPickDialog(L, onDone) {
  if (!L.hasInventory) {
    return modal({ title: 'Add from inventory', body: h('p', { style: { margin: 0 } }, 'Your inventory has no gear yet. Add what you own on the Inventory page (home screen), then book it into any project from here.'),
      buttons: [{ label: 'Close' }, { label: 'Open Inventory', primary: true, onClick: () => { location.hash = '#/inventory'; } }] });
  }
  let range = L.range, q = '';
  const picks = new Map(), list = h('div', { class: 'ct-list' }), note = h('div', { class: 'small', style: { marginBottom: '8px' } });
  const from = h('input', { class: 'inp', type: 'date', value: range ? range.from : '', oninput: () => setRange() });
  const to = h('input', { class: 'inp', type: 'date', value: range ? range.to : '', oninput: () => setRange() });
  function setRange() { range = InventoryModel.validRange(from.value, to.value) ? { from: from.value, to: to.value } : null; draw(); }
  function draw() {
    note.className = 'small ' + (range ? 'muted' : 'csalert');
    note.textContent = range ? `Booked ${range.from} → ${range.to}${L.range && range.from === L.range.from && range.to === L.range.to ? ' (the shoot days — the booking follows them if they change)' : ''}.` : 'Set the dates to book them for (this project has no dated shoot days yet). Without dates they are added to the list but not booked.';
    morph(list, L.choices(q, range).map(({ item, free, total }) => {
      const on = picks.has(item.id);
      return h('div', { class: 'ct-row' + (free ? '' : ' dim'), 'data-key': item.id },
        h('input', { type: 'checkbox', checked: on, onchange: e => { if (e.target.checked) picks.set(item.id, Math.min(Math.max(1, free), total) || 1); else picks.delete(item.id); draw(); } }),
        h('div', { class: 'grow' }, h('b', {}, InventoryModel.full(item)), h('div', { class: 'small muted' }, `${item.cat}${item.serial ? ' · S/N ' + item.serial : ''}`)),
        h('span', { class: 'pill' + (free ? '' : ' warn') }, `${free} of ${total} free`),
        on ? h('input', { class: 'cell', type: 'number', min: 1, max: total, value: picks.get(item.id), style: { width: '64px' }, oninput: e => picks.set(item.id, Math.max(1, +e.target.value || 1)) }) : h('span', { style: { width: '64px' } }));
    }));
  }
  draw();
  modal({ title: 'Add from inventory', wide: true, body: h('div', {},
    h('div', { class: 'row wrap', style: { gap: '10px', marginBottom: '8px' } }, h('input', { class: 'inp grow', placeholder: 'Search your gear…', oninput: e => { q = e.target.value; draw(); } }),
      h('label', { class: 'row small' }, 'From ', from), h('label', { class: 'row small' }, 'to ', to)), note, list),
  buttons: [{ label: 'Cancel' }, { label: 'Add to the gear list', primary: true, onClick: () => {
    if (!picks.size) { toast('Tick the gear to add.', true); return false; }
    const n = L.add([...picks].map(([item, qty]) => ({ item, qty })), range);
    toast(`Added ${n} item${n === 1 ? '' : 's'} from the inventory${range ? ' and booked them' : ''}`); onDone && onDone();
  } }] });
}
/* the small line under a linked gear row's name */
function invRowNote(L, g, redraw) {
  const s = L.status(g); if (!s) return null;
  return h('div', { class: 'inv-note' + (s.warn ? ' warn' : '') }, icon('box', 12), s.text,
    g.inv && !g.book && L.range ? h('button', { class: 'btn sm ghost', onclick: () => { if (L.bookNow(g)) { toast('Booked'); redraw && redraw(); } } }, 'Book') : null);
}

/* ---------- the Inventory page (home level) ---------- */
function renderInventory() {
  const app = $('#app'); app.innerHTML = ''; app.style.display = 'block'; app.style.overflow = 'auto';
  const vm = new InventoryVM(); vm.refreshProjects();
  const body = h('div'), tabs = h('div', { class: 'seg' }), kinds = h('div', { class: 'seg' }), count = h('span', { class: 'small muted' }), sum = h('div', { class: 'sum', style: { marginBottom: '12px' } });
  const search = h('input', { class: 'inp', placeholder: 'Search name, make, serial, specs…', style: { width: '260px' }, oninput: e => vm.setQuery(e.target.value) });
  const addMenu = e => menu(e.currentTarget, InventoryModel.KINDS.map(([k, l]) => ({ label: l, onClick: () => { const it = vm.add(k); invItemDialog(vm, it.id); } })));
  const filters = h('div', { class: 'row wrap', style: { marginBottom: '12px' } }, search, kinds, h('span', { class: 'grow' }), count);
  const reports = e => menu(e.currentTarget, [
    { label: 'Inventory list (print)', icon: 'print', onClick: () => printTable('Inventory', ['Item', 'Category', 'Qty', 'Serial', 'Condition', 'Kept at', 'Where now'], vm.rows.map(r => [InventoryModel.full(r.item), r.item.cat, r.item.qty, r.item.serial, r.item.condition, r.item.location, r.where.text])) },
    { label: 'Planned upgrades (print)', icon: 'print', onClick: () => { const U = vm.upgrades; if (!U.groups.length) return toast('No planned upgrades yet.', true); printTable('Planned upgrades', ['Upgrade', 'For', 'Why', 'Cost'], U.groups.flatMap(g => [{ grp: `${g.priority} — ${money(g.total, null)}` }, ...g.rows.map(r => [r.up.name, InventoryModel.title(r.item), r.up.why, r.up.cost ? money(r.up.cost, null) : ''])]), { landscape: false }); } },
    { label: 'CSV', icon: 'download', onClick: () => download('studiobindahh-inventory.csv', toCSV(vm.csv()), 'text/csv') }]);
  const tone = { ok: '', busy: ' accent', warn: ' warn', off: ' dim' };
  function itemsTab() {
    const rows = vm.rows, C = vm.clashes;
    return [
      C.length ? h('div', { class: 'csalert', 'data-key': 'clash', style: { marginBottom: '12px' } }, h('b', {}, `${C.length} booking${C.length > 1 ? 's' : ''} clash: `),
        C.slice(0, 4).map((c, i) => [i ? ' · ' : '', h('a', { href: '#', onclick: e => { e.preventDefault(); invBookingDialog(vm, { booking: c.booking.id }); } }, `${InventoryModel.title(c.item)} for ${c.booking.projectTitle || 'a loan'} ${c.booking.from}–${c.booking.to}`)]), C.length > 4 ? ` and ${C.length - 4} more` : '') : null,
      rows.length ? h('table', { class: 'tbl inv-t', 'data-key': 'list' }, h('thead', {}, h('tr', {}, ['Item', 'Category', 'Qty', 'Where it is', 'Condition', 'Kept at', ''].map(x => h('th', {}, x)))),
        h('tbody', {}, rows.map(({ item: it, where }) => h('tr', { 'data-key': it.id, class: 'inv-row', onclick: e => { if (!e.target.closest('button')) invItemDialog(vm, it.id); } },
          h('td', {}, h('b', {}, InventoryModel.title(it)), it.make || it.model ? h('div', { class: 'small muted' }, [it.make, it.model].filter(Boolean).join(' ')) : null),
          h('td', {}, h('span', { class: 'small muted' }, InventoryModel.kindLabel(it.kind) + ' · '), it.cat), h('td', {}, String(it.qty)),
          h('td', {}, h('span', { class: 'pill' + tone[where.tone] }, where.text)),
          h('td', {}, it.condition === 'Good' ? h('span', { class: 'muted' }, 'Good') : h('span', { class: 'pill warn' }, it.condition)), h('td', { class: 'small' }, it.location),
          h('td', { style: { width: '96px', whiteSpace: 'nowrap' } }, InventoryModel.lendable(it) ? ibtn('calendar', 'Book', () => invBookingDialog(vm, { item: it.id })) : null, ibtn('copy', 'Duplicate', () => vm.duplicate(it.id)))))))
        : vm.S.items.length ? h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, 'Nothing matches'), h('p', {}, 'Try another filter or search.'))
          : h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, 'Nothing in the inventory yet'), h('p', {}, 'Add the gear, music and artwork you own. Gear can then be booked into any project — from here, or from a project’s Gear list — and the calendar shows where everything is.'))];
  }
  function calendarTab() {
    const M = vm.calendar, n = M.days.length, today = vm.today;
    const head = h('div', { class: 'inv-cal-row inv-cal-head', 'data-key': 'head' }, h('div', { class: 'inv-cal-name' }, ''),
      h('div', { class: 'inv-cal-track', style: { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` } }, M.days.map(d => {
        const wd = new Date(d + 'T12:00:00Z').getUTCDay();
        return h('div', { class: 'inv-cal-day' + (wd === 0 || wd === 6 ? ' we' : '') + (d === today ? ' today' : ''), title: d }, String(+d.slice(8)));
      })));
    const rows = M.rows.map(({ item, bars }) => {
      const lanes = []; bars.forEach(b => { let l = lanes.findIndex(end => end < b.start); if (l < 0) { l = lanes.length; lanes.push(-1); } lanes[l] = b.start + b.span - 1; b.lane = l; });
      return h('div', { class: 'inv-cal-row', 'data-key': item.id },
        h('div', { class: 'inv-cal-name', title: InventoryModel.full(item) }, h('b', {}, InventoryModel.title(item)), h('span', { class: 'small muted' }, ` ×${item.qty}`)),
        h('div', { class: 'inv-cal-track', style: { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${Math.max(1, lanes.length)}, 24px)` } },
          M.days.map((d, i) => h('div', { class: 'inv-cal-bg' + ([0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay()) ? ' we' : '') + (d === today ? ' today' : ''), style: { gridColumn: i + 1, gridRow: `1 / -1` } })),
          bars.map(x => h('button', { class: 'inv-bar' + (x.clash ? ' clash' : '') + (x.booking.status === 'Returned' ? ' done' : ''), style: { gridColumn: `${x.start + 1} / span ${x.span}`, gridRow: x.lane + 1, '--h': invHue(x.booking.project || x.booking.note) },
            title: `${x.booking.projectTitle || x.booking.note || 'Not a project'} · ${x.booking.qty} · ${x.booking.from} → ${x.booking.to} · ${x.booking.status}${x.clash ? ' · CLASH' : ''}`,
            onclick: () => invBookingDialog(vm, { booking: x.booking.id }) }, `${x.booking.projectTitle || x.booking.note || 'Loan'}${x.booking.qty > 1 ? ' ×' + x.booking.qty : ''}`))));
    });
    return [h('div', { class: 'row', 'data-key': 'nav', style: { marginBottom: '10px' } },
      ibtn('left', 'Previous month', () => vm.shiftMonth(-1)), h('h3', { style: { margin: '0 6px', minWidth: '170px', textAlign: 'center' } }, invMonthName(vm.month)), ibtn('right', 'Next month', () => vm.shiftMonth(1)),
      h('button', { class: 'btn sm', onclick: () => vm.shiftMonth(0) }, 'This month'), h('span', { class: 'grow' }),
      h('span', { class: 'small muted' }, 'Tap a booking to change it. Red bars are clashes — more booked than you own.')),
      M.rows.length ? h('div', { class: 'inv-cal', 'data-key': 'cal' }, head, rows)
        : h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, 'Nothing booked this month'), h('p', {}, 'Book gear from the Items list, or add it to a project’s Gear list with “From inventory”.'))];
  }
  function upgradesTab() {
    const U = vm.upgrades;
    return U.groups.length ? [h('div', { class: 'sum', 'data-key': 'utot', style: { marginBottom: '12px' } }, U.groups.map(g => h('div', {}, h('span', {}, g.priority), h('b', {}, money(g.total, null)))), h('div', {}, h('span', {}, 'All planned'), h('b', { style: { color: 'var(--accent)' } }, money(U.total, null)))),
      ...U.groups.map(g => h('div', { 'data-key': 'g:' + g.priority }, h('h3', { class: 'inv-h' }, `${g.priority} · ${g.rows.length}`),
        h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Upgrade', 'Replaces / adds to', 'Why', 'Cost', ''].map(x => h('th', {}, x)))),
          h('tbody', {}, g.rows.map(({ item, up }) => h('tr', { 'data-key': up.id, class: 'inv-row', onclick: e => { if (!e.target.closest('a')) invItemDialog(vm, item.id); } },
            h('td', {}, h('b', {}, up.name || 'Unnamed upgrade')), h('td', {}, InventoryModel.title(item)), h('td', { class: 'small' }, up.why), h('td', {}, up.cost ? money(up.cost, null) : ''),
            h('td', {}, up.link ? h('a', { href: /^https?:\/\//.test(up.link) ? up.link : 'https://' + up.link, target: '_blank', rel: 'noopener' }, 'Link') : null)))))))]
      : [h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, 'No planned upgrades'), h('p', {}, 'Open any item and add the gear that would improve it if the chance came up — with why, the cost and a priority. They all collect here as one shopping list.'))];
  }
  app.append(h('div', { class: 'home-top' }, h('a', { class: 'logo', href: '#/', style: { padding: 0 } }, h('span', { class: 'mark' }, icon('film', 18)), 'StudioBindahh'), h('span', { class: 'grow' }),
    h('a', { class: 'btn sm', href: '#/contacts' }, icon('users', 15), 'Contacts'), h('a', { class: 'btn sm', href: '#/' }, icon('home', 15), 'All projects'), themeBtn()),
    h('div', { class: 'page', style: { maxWidth: '1280px' } }, h('div', { class: 'page-h' }, h('div', {}, h('h2', {}, 'Inventory'), h('div', { class: 'muted small', style: { marginTop: '3px' } }, 'What you own — gear, music, artwork and more — shared by every production. Book gear into projects and see where everything is on the calendar.')), h('span', { class: 'grow' }),
      h('button', { class: 'btn', onclick: reports }, icon('print', 15), 'Reports'), h('button', { class: 'btn primary', onclick: addMenu }, icon('plus', 15), 'Add')),
      h('div', { class: 'row', style: { marginBottom: '12px' } }, tabs), sum, filters, body));
  Router.cleanup = bindView(vm, () => {
    const tab = vm.tab, S = vm.stats;
    morph(tabs, [['items', 'Items'], ['calendar', 'Booking calendar'], ['upgrades', 'Planned upgrades']].map(([k, l]) => h('button', { 'data-k': k, class: tab === k ? 'on' : '', onclick: () => vm.setTab(k) }, l)));
    morph(kinds, InventoryModel.TABS.map(([k, l]) => h('button', { 'data-k': k, class: vm.kind === k ? 'on' : '', onclick: () => vm.setKind(k) }, l)));
    morph(sum, [h('div', {}, h('span', {}, 'Items'), h('b', {}, String(S.items))), h('div', {}, h('span', {}, 'Units'), h('b', {}, String(S.units))), h('div', {}, h('span', {}, 'Out now'), h('b', {}, String(S.out))),
      h('div', {}, h('span', {}, 'Need service'), h('b', { style: S.service ? { color: 'var(--warn)' } : {} }, String(S.service))), h('div', {}, h('span', {}, 'Value'), h('b', { style: { color: 'var(--accent)' } }, money(S.value, null)))]);
    filters.style.display = tab === 'items' ? '' : 'none'; count.textContent = vm.countText;
    morph(body, tab === 'calendar' ? calendarTab() : tab === 'upgrades' ? upgradesTab() : itemsTab());
  });
}
