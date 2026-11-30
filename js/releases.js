'use strict';
/* ===================================================================
   Releases & permits — VIEW: model and location releases, permits,
   insurance and clearances, for every kind of project. Rules:
   js/models/releases.model.js; screen state and commands:
   js/viewmodels/releases.vm.js.
   =================================================================== */

Views.compliance = function (root) {
  const vm = new ReleasesVM(), wrap = h('div', { class: 'page', style: { maxWidth: '1200px' } }), dl = h('datalist', { id: 'dl-relwho' });
  root.append(wrap, dl);
  function generate() { const n = vm.generate(); toast(n ? `Added ${n} checklist item${n > 1 ? 's' : ''}` : 'Checklist is already up to date', !n); }
  function rowEl(r) {
    const cell = (k, o = {}) => h('input', Object.assign({ class: 'cell', value: r[k] || '', oninput: e => vm.set(r.id, k, e.target.value) }, o));
    return h('tr', { 'data-key': r.id, class: ReleasesModel.isDone(r) ? 'done' : '' },
      h('td', {}, h('select', { class: 'cell', onchange: e => vm.set(r.id, 'kind', e.target.value) }, ReleasesModel.KINDS.map(k => h('option', { selected: k === r.kind }, k)))),
      h('td', {}, cell('who', { list: 'dl-relwho' })),
      h('td', {}, h('select', { class: 'cell', style: { fontWeight: 700, color: r.status === 'Signed' ? 'var(--ok)' : r.status === 'Needed' ? 'var(--danger)' : 'inherit' }, onchange: e => vm.set(r.id, 'status', e.target.value) }, ReleasesModel.STATUS.map(s => h('option', { selected: s === r.status }, s)))),
      h('td', {}, cell('date', { type: 'date' })), h('td', {}, cell('expires', { type: 'date', style: vm.expired(r) ? { color: 'var(--danger)', fontWeight: 700 } : {} })),
      h('td', {}, cell('notes')), h('td', { style: { width: '44px' } }, ibtn('trash', 'Delete', () => vm.remove(r.id), 'danger')));
  }
  function draw() {
    const rows = vm.rows, S = vm.stats, f = vm.filter;
    morph(dl, vm.who.map(x => h('option', { value: x })));
    morph(wrap, [pageShell('Releases & permits', 'Model and minor consent, property releases, permits, insurance and usage paperwork — nothing shoots until it is signed.',
      h('button', { class: 'btn', onclick: () => printTable('Releases & permits', ['Type', 'Who / what', 'Status', 'Date', 'Expires', 'Notes'], vm.printRows()) }, icon('print', 15), 'Print'),
      h('button', { class: 'btn', onclick: generate, title: 'Create a checklist from your cast, minors (by date of birth) and locations' }, icon('wand', 15), 'Generate from cast & locations'),
      h('button', { class: 'btn primary', onclick: () => vm.add() }, icon('plus', 15), 'Add')),
      h('div', { class: 'sum', 'data-key': 'sum', style: { marginBottom: '14px' } }, h('div', {}, h('span', {}, 'Complete'), h('b', {}, `${S.done}/${S.total}`)), h('div', {}, h('span', {}, 'Outstanding'), h('b', { style: { color: S.open ? 'var(--danger)' : 'var(--ok)' } }, String(S.open))), h('div', {}, h('span', {}, 'Expired'), h('b', { style: { color: S.expired ? 'var(--danger)' : 'inherit' } }, String(S.expired)))),
      h('div', { class: 'row', 'data-key': 'filter', style: { marginBottom: '10px' } }, h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setFilter(e.target.value) }, ReleasesModel.FILTERS.map(([k, l]) => h('option', { value: k, selected: k === f }, l)))),
      rows.length ? h('div', { class: 'rep-wrap', 'data-key': 'tbl' }, h('table', { class: 'tbl wide rel-t' }, h('thead', {}, h('tr', {}, ['Type', 'Who / what', 'Status', 'Date', 'Expires', 'Notes', ''].map(x => h('th', {}, x)))), h('tbody', {}, rows.map(rowEl))))
        : h('div', { class: 'empty', 'data-key': 'empty' }, h('h3', {}, 'Nothing here yet'), h('p', {}, 'Use “Generate from cast & locations” to build the checklist automatically — it adds minor consent for anyone under 18 (from their date of birth).'))]);
  }
  return bindView(vm, draw);
};
