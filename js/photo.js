'use strict';
/* ===================================================================
   Photo shoot suite — brief, setups & looks, photo shot list, run of
   show, gear & rentals, releases & permits, selects & approvals.
   A photo project reuses the script's scene blocks as SETUPS
   ("Name — Location — Time"), so schedule, call sheets, breakdown,
   budget, people, locations and reports all work unchanged.
   =================================================================== */
/** a photo shot's label ("3A — Hero on white"); its rules live in js/models/photoshots.model.js */
const photoShotLabel = (P, s, scenes) => PhotoShotsModel.label(P.photo, s, scenes || getScenes(P));

/* ---------------------------------------------------------------
   Setups & looks — VIEW. Rules: js/models/setups.model.js; screen
   state and commands: js/viewmodels/setups.vm.js.
   --------------------------------------------------------------- */
Views.setups = function (root) {
  const vm = new SetupsVM(), wrap = h('div', { class: 'page', style: { maxWidth: '1100px' } }), dl = h('datalist', { id: 'dl-locs' });
  root.append(wrap, dl);
  const remove = async c => {
    const n = vm.linked(c.id), label = c.name || 'this setup';
    const msg = n ? `Delete “${label}”? Its ${n} linked shots, tags and schedule entries stay in the project but become unattached (Backup → Clean up unused data removes them).` : `Delete “${label}”?`;
    if (await confirmBox(msg, 'Delete')) vm.remove(c.id);
  };
  function cardEl(c) {
    const P = vm.P, k = c.id;
    return h('div', { class: 'card setup-card', 'data-key': k, style: { borderLeft: `4px solid ${c.color || 'var(--border)'}` } },
      h('div', { class: 'row', style: { marginBottom: '10px' } }, h('div', { class: 'setup-n' }, String(c.num)), h('div', { style: { flex: 1 } }, h('b', { style: { fontFamily: 'var(--head)', fontSize: '17px' } }, c.name || 'Untitled setup')),
        c.day >= 0 ? h('span', { class: 'pill' }, `Day ${c.day + 1}`) : h('span', { class: 'pill muted' }, 'Not scheduled'), h('span', { class: 'pill' }, `${c.shots} shot${c.shots === 1 ? '' : 's'}${c.shots ? ` · ${c.done} done` : ''}`),
        ibtn('up', 'Move up', () => vm.move(k, -1)), ibtn('down', 'Move down', () => vm.move(k, 1)), ibtn('copy', 'Duplicate setup', () => vm.duplicate(k)), ibtn('trash', 'Delete setup', () => remove(c), 'danger')),
      h('div', { class: 'setup-grid' },
        fld('Setup / look name', h('input', { class: 'inp', 'data-key': 'name', value: c.name, oninput: e => vm.setPart(k, 'name', e.target.value) })),
        fld('Location', h('input', { class: 'inp', 'data-key': 'loc', list: 'dl-locs', value: c.loc, placeholder: 'Studio A, Rooftop…', oninput: e => vm.setPart(k, 'loc', e.target.value) })),
        fld('Slot / time of day', h('input', { class: 'inp', 'data-key': 'time', value: c.time, placeholder: 'Morning, Golden hour…', oninput: e => vm.setPart(k, 'time', e.target.value) })),
        fld('Est. time (min)', h('input', { class: 'inp', 'data-key': 'est', type: 'number', min: 0, step: 15, value: c.est, placeholder: '90', oninput: e => vm.setEst(k, e.target.value) })),
        fld('Concept / look', h('textarea', { class: 'inp', 'data-key': 'syn', rows: 2, placeholder: 'What is this setup trying to say?', value: c.synopsis, oninput: e => vm.setSynopsis(k, e.target.value) }), '2 1 100%'),
        fld('Notes (lighting, styling, product…)', h('textarea', { class: 'inp', 'data-key': 'notes', rows: 2, value: c.notes, placeholder: 'Anything the team needs. Select words in the Breakdown to tag props and wardrobe.', oninput: e => vm.setNotes(k, e.target.value) }), '2 1 100%')),
      h('div', { class: 'row wrap', style: { marginTop: '10px' } }, h('span', { class: 'small muted' }, 'Talent:'), ...c.cast.map(name => h('span', { class: 'castchip', 'data-key': 'cast:' + name }, name, h('button', { class: 'x', title: 'Remove', onclick: () => { if (!vm.removeTalent(k, name)) toast('This talent comes from the notes text, not a tag.', true); } }, '×'))),
        h('select', { class: 'inp', 'data-key': 'addcast', style: { width: 'auto', padding: '3px 8px' }, onchange: e => { const v = e.target.value; e.target.value = ''; vm.addTalent(k, v); } }, h('option', { value: '', selected: true }, '+ Add talent'), c.talentChoices.map(p => h('option', { value: p.value }, p.label))),
        h('span', { class: 'grow', 'data-key': 'grow' }), h('select', { class: 'inp', 'data-key': 'color', style: { width: 'auto', padding: '3px 8px' }, title: 'Colour label', onchange: e => vm.setColor(k, e.target.value) }, SetupsModel.COLORS.map(([v, l]) => h('option', { value: v, selected: v === c.color }, l))),
        h('a', { class: 'btn sm', 'data-key': 'shots', href: `#/p/${P.id}/photoshots`, onclick: () => vm.openIn('photoshots', k) }, icon('camera', 14), 'Shots'), h('a', { class: 'btn sm', 'data-key': 'bd', href: `#/p/${P.id}/breakdown`, onclick: () => vm.openIn('breakdown', k) }, icon('tag', 14), 'Breakdown')));
  }
  function draw() {
    const cards = vm.cards;
    morph(dl, vm.locations.map(n => h('option', { value: n })));
    morph(wrap, [pageShell('Setups & looks', `${cards.length} setup${cards.length === 1 ? '' : 's'} — each is a lighting set-up, look or scene you shoot. They drive the schedule, call sheets and breakdown.`,
      h('button', { class: 'btn', onclick: () => printTable('Setup list', ['#', 'Setup', 'Location', 'Slot', 'Est. min', 'Concept', 'Shots'], vm.printRows()) }, icon('print', 15), 'Print'),
      h('button', { class: 'btn primary', onclick: () => vm.add() }, icon('plus', 15), 'Add setup')),
      h('div', { class: 'setup-list', 'data-key': 'list' }, cards.length ? cards.map(cardEl) : [h('div', { class: 'empty' }, h('h3', {}, 'No setups yet'), h('p', {}, 'Add your first setup — for example “Hero beauty — Studio A — Morning”.'), h('button', { class: 'btn primary', onclick: () => vm.add() }, 'Add setup'))])]);
  }
  return bindView(vm, draw);
};

/* ---------------------------------------------------------------
   Shoot brief
   --------------------------------------------------------------- */
Views.brief = function (root) {
  /* Shoot brief — VIEW. Rules: js/models/brief.model.js; commands: js/viewmodels/brief.vm.js */
  const vm = new BriefVM(), wrap = h('div', { class: 'page brief-page', style: { maxWidth: '1000px' } }); root.append(wrap);
  const row = (...c) => h('div', { class: 'row', style: { gap: '12px', alignItems: 'flex-start', flexWrap: 'wrap', marginBottom: '12px' } }, c.map(x => h('div', { style: { flex: '1 1 220px' } }, x)));
  const tin = (k, o = {}) => h(o.area ? 'textarea' : 'input', { class: 'inp', 'data-key': k, rows: o.rows || 3, placeholder: o.ph || '', value: vm.B[k] || '', oninput: e => vm.set(k, e.target.value) });
  const card = (key, ...kids) => h('div', { class: 'card', 'data-key': key, style: { padding: '18px', marginBottom: key === 'approvers' ? '' : '16px' } }, kids);
  function table(t) {
    const T = BriefModel.table(t), rows = vm.rows(t);
    return [h('div', { class: 'row', style: { marginBottom: '6px' } }, h('h3', { style: { fontSize: '15px' } }, T.title), h('span', { class: 'grow' }), h('button', { class: 'btn sm', onclick: () => vm.addRow(t) }, icon('plus', 14), 'Add')),
      rows.length ? h('table', { class: 'tbl', 'data-key': 'tbl' }, h('thead', {}, h('tr', {}, [...T.cols.map(c => c[1]), ''].map(x => h('th', {}, x)))), h('tbody', {}, rows.map(r => h('tr', { 'data-key': r.id }, ...T.cols.map(([k, , o = {}]) => h('td', {},
        o.select ? h('select', { class: 'inp', onchange: e => vm.setCell(t, r.id, k, e.target.value) }, o.select.map(x => h('option', { value: x, selected: x === r[k] }, x)))
          : h('input', { class: 'cell', type: o.type, value: r[k] || '', placeholder: o.ph || '', oninput: e => vm.setCell(t, r.id, k, e.target.value) }))),
        h('td', { style: { width: '40px' } }, ibtn('trash', 'Remove', () => vm.removeRow(t, r.id), 'danger'))))))
        : h('div', { class: 'small muted', 'data-key': 'hint' }, T.hint)];
  }
  function draw() {
    morph(wrap, [pageShell('Shoot brief', 'The creative and commercial brief everyone works from.', h('button', { class: 'btn', onclick: () => printNode(h('div', { class: 'print-doc', html: vm.printHtml() })) }, icon('print', 15), 'Print brief')),
      card('who', row(fld('Client / brand', tin('client')), fld('Campaign / title', tin('campaign')), fld('Lead photographer', tin('photographer'))), row(fld('Budget cap', tin('budgetCap', { ph: 'e.g. 85,000' })), fld('Shoot window', h('div', { class: 'small muted', style: { paddingTop: '8px' } }, vm.windowText)))),
      card('idea', fld('Concept', tin('concept', { area: true, rows: 4, ph: 'The big idea in a few sentences.' })), h('div', { style: { height: '12px' } }), row(fld('Mood, tone & references', tin('mood', { area: true, rows: 4 })), fld('Objectives', tin('objectives', { area: true, rows: 4 })), fld('Key messages', tin('messages', { area: true, rows: 4 })))),
      card('usage', h('h3', { style: { fontSize: '15px', marginBottom: '10px' } }, 'Usage & licensing'), row(fld('Usage (media)', tin('usage', { ph: 'Print, OOH, digital, social…' })), fld('Territory', tin('territory', { ph: 'Worldwide, EU…' })), fld('Term', tin('term', { ph: '2 years' })), fld('Exclusivity', tin('exclusivity', { ph: 'Category exclusive' })))),
      card('deliverables', h('div', {}, table('deliverables'))),
      card('approvers', h('div', {}, table('approvers')))]);
  }
  return bindView(vm, draw);
};

/* ---------------------------------------------------------------
   Photo shot list (list, board, print) — VIEW. Rules:
   js/models/photoshots.model.js; screen state and commands:
   js/viewmodels/photoshots.vm.js.
   --------------------------------------------------------------- */
Views.photoshots = function (root) {
  const vm = new PhotoShotsVM(), wrap = h('div', { class: 'page', style: { maxWidth: '1280px' } }), dl = h('datalist', { id: 'dl-models' });
  root.append(wrap, dl);
  const refresh = () => vm.refresh();
  let searchT = null;
  const refPick = async s => { const f = (await pickFiles('image/*'))[0]; if (!f) return; vm.set(s.id, 'ref', (await thumbOf(f, 520, 0.8)).thumb); };
  const removeShot = async s => { if (await confirmBox('Delete this shot?')) vm.remove(s.id); };
  const tin = (s, k, o = {}) => h(o.area ? 'textarea' : 'input', { class: 'inp', 'data-key': k, rows: o.rows || 3, list: o.list, placeholder: o.ph || '', value: s[k] || '', oninput: e => vm.set(s.id, k, e.target.value) });
  function shotCard(s) {
    const open = vm.open === s.id;
    return h('div', { class: 'ps-card' + (s.hero ? ' hero' : ''), 'data-id': s.id, 'data-key': s.id },
      h('div', { class: 'ps-ref', style: s.ref ? { backgroundImage: `url(${s.ref})` } : { backgroundImage: '' }, title: 'Reference image — click to set', onclick: () => refPick(s) }, s.ref ? '' : icon('image', 22)),
      h('div', { class: 'ps-main' },
        h('div', { class: 'row', style: { gap: '8px' } }, h('b', { class: 'ps-id' }, vm.label(s)), h('input', { class: 'cell ps-title', value: s.title, placeholder: 'Describe the frame…', oninput: e => vm.set(s.id, 'title', e.target.value) }),
          h('button', { class: 'icon-btn' + (s.hero ? ' on' : ''), title: s.hero ? 'Hero shot' : 'Mark as hero shot', style: { color: s.hero ? '#e8a40c' : 'var(--muted)' }, onclick: () => vm.set(s.id, 'hero', !s.hero) }, icon('star', 17)),
          h('select', { class: 'cell ps-status', style: { background: PhotoShotsModel.TONE[s.status], color: '#fff' }, onchange: e => vm.set(s.id, 'status', e.target.value) }, PhotoShotsModel.STATUS.map(x => h('option', { selected: x === s.status }, x)))),
        h('div', { style: { margin: '6px 0 2px' } }, tagChips(vm.P, s, refresh)),
        h('div', { class: 'ps-fields', 'data-key': 'f1' }, fld('Subject / talent', tin(s, 'subject', { list: 'dl-models' })), fld('Format', h('select', { class: 'inp', onchange: e => vm.set(s.id, 'orient', e.target.value) }, PhotoShotsModel.ORIENT.map(x => h('option', { value: x, selected: x === s.orient }, x)))),
          fld('Camera · lens', h('div', { class: 'row', style: { gap: '4px' } }, tin(s, 'camera', { ph: 'Body' }), tin(s, 'lens', { ph: '85mm' }))), fld('Lighting', tin(s, 'lighting', { ph: 'Key: 5ft octa left…' }))),
        open ? h('div', { class: 'ps-fields', 'data-key': 'f2' }, fld('Pose / direction', tin(s, 'pose', { area: true, rows: 2 })), fld('Wardrobe', tin(s, 'wardrobe', { area: true, rows: 2 })), fld('Props', tin(s, 'props', { area: true, rows: 2 })), fld('Hair & makeup', tin(s, 'hair', { area: true, rows: 2 })), fld('Notes', tin(s, 'notes', { area: true, rows: 2 }))) : null,
        h('div', { class: 'row', 'data-key': 'foot', style: { marginTop: '6px' } }, h('button', { class: 'btn sm ghost', onclick: () => vm.toggleOpen(s.id) }, open ? 'Fewer details' : 'More details'),
          h('label', { class: 'row small', title: 'Must-have shot (counts toward coverage)' }, h('input', { type: 'checkbox', checked: PhotoShotsModel.isMust(s), onchange: e => vm.set(s.id, 'must', e.target.checked) }), 'Must-have'), h('span', { class: 'grow' }),
          ibtn('copy', 'Duplicate', () => vm.duplicate(s.id)), ibtn('trash', 'Delete shot', () => removeShot(s), 'danger'))));
  }
  function listView() {
    return h('div', { 'data-key': 'list' }, vm.groups.map(({ scene: sc, count, shots }) => h('div', { class: 'ps-group', 'data-key': sc.id },
      h('div', { class: 'row', style: { margin: '18px 0 8px' } }, h('div', { class: 'setup-n' }, String(sc.num)), h('h3', { style: { fontSize: '17px' } }, sc.label), h('span', { class: 'small muted' }, `${count} shot${count === 1 ? '' : 's'}`), h('span', { class: 'grow' }),
        h('button', { class: 'btn sm', onclick: e => menu(e.currentTarget, [{ label: 'Add 5 shots', onClick: () => vm.add(sc.id, 5) }, { label: 'Set all to “Shot”', onClick: () => vm.setAll(sc.id, 'Shot') }, { label: 'Set all to “Approved”', onClick: () => vm.setAll(sc.id, 'Approved') }]) }, icon('more', 14)),
        h('button', { class: 'btn sm primary', onclick: () => vm.add(sc.id) }, icon('plus', 14), 'Add shot')),
      count ? h('div', { class: 'ps-grid', 'data-key': 'grid' }, shots.map(shotCard)) : h('div', { class: 'small muted', 'data-key': 'none' }, 'No shots planned for this setup yet.'))));
  }
  function boardView() {
    return h('div', { class: 'pk-board', 'data-key': 'board' }, vm.board.map(col => DnD.zone(h('div', { class: 'pk-col' },
      h('div', { class: 'pk-h', style: { borderTopColor: col.tone } }, h('b', {}, col.status), h('span', { class: 'pill' }, String(col.shots.length))),
      col.shots.map(s => DnD.source(h('div', { class: 'pk-card', onclick: () => vm.reveal(s.id) },
        s.ref ? h('div', { class: 'pk-img', style: { backgroundImage: `url(${s.ref})` } }) : null, h('div', { class: 'row', style: { gap: '6px' } }, h('b', {}, vm.label(s)), s.hero ? h('span', { style: { color: '#e8a40c' } }, '★') : null), h('div', { class: 'small' }, s.title || '—'), s.subject ? h('div', { class: 'small muted' }, s.subject) : null), 'phshot', s.id))),
      'phshot', id => vm.set(id, 'status', col.status))));
  }
  function draw() {
    const P = vm.P, scenes = vm.scenes;
    if (!scenes.length) return morph(wrap, [h('div', { class: 'empty', 'data-key': 'nosetups' }, h('h3', {}, 'Add a setup first'), h('p', {}, 'Shots belong to setups (looks). Create your setups, then plan the frames for each.'), h('a', { class: 'btn primary', href: `#/p/${P.id}/${P.mode === 'photo' ? 'setups' : 'script'}` }, 'Go to setups'))]);
    const F = vm.filter, S = vm.stats, view = vm.view;
    morph(dl, vm.talent.map(n => h('option', { value: n })));
    morph(wrap, [pageShell('Photo shot list', 'Plan every frame, track it from capture to delivery.',
      h('div', { class: 'seg' }, [['list', 'List'], ['board', 'Status board']].map(([k, l]) => h('button', { class: view === k ? 'on' : '', onclick: () => vm.setView(k) }, l))),
      h('button', { class: 'btn', onclick: () => download(slug(P.title) + '-photo-shots.csv', toCSV(vm.csvRows()), 'text/csv') }, icon('download', 15), 'CSV'),
      h('button', { class: 'btn', onclick: () => { const t = vm.printTable(); printTable('Photo shot list', t.head, t.rows); } }, icon('print', 15), 'Print')),
      h('div', { class: 'ps-stats', 'data-key': 'stats' }, h('div', { class: 'ps-bar' }, S.counts.filter(c => c[1]).map(([st, n]) => h('i', { style: { flex: n, background: PhotoShotsModel.TONE[st] }, title: `${st}: ${n}` }))), h('div', { class: 'small muted' }, vm.statsText)),
      h('div', { 'data-key': 'tags' }, tagFilterBar(P, vm.tagFilter, refresh)),
      h('div', { class: 'row wrap', 'data-key': 'filters', style: { margin: '12px 0' } },
        h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setFilter('setup', e.target.value) }, h('option', { value: '' }, 'All setups'), scenes.map(s => h('option', { value: s.id, selected: s.id === F.setup }, `${s.num}. ${s.label}`.slice(0, 60)))),
        h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setFilter('status', e.target.value) }, h('option', { value: '' }, 'Any status'), PhotoShotsModel.STATUS.map(st => h('option', { selected: st === F.status }, st))),
        h('label', { class: 'row small' }, h('input', { type: 'checkbox', checked: F.hero, onchange: e => vm.setFilter('hero', e.target.checked) }), 'Hero shots only'),
        h('input', { class: 'inp', placeholder: 'Search shots…', value: F.q, style: { width: '200px' }, oninput: e => { const v = e.target.value; clearTimeout(searchT); searchT = setTimeout(() => vm.setFilter('q', v), 250); } })),
      view === 'board' ? boardView() : listView()]);
  }
  const unbind = bindView(vm, draw);
  return () => { clearTimeout(searchT); unbind(); };
};

/* ---------------------------------------------------------------
   Selects & approvals — VIEW. Rules: js/models/selects.model.js;
   screen state and commands: js/viewmodels/selects.vm.js.
   --------------------------------------------------------------- */
Views.selects = function (root) {
  const vm = new SelectsVM(), P = () => vm.P, wrap = h('div', { class: 'page', style: { maxWidth: '1500px' } });
  let progress = '';
  root.append(wrap);
  async function importImages() {
    const files = (await pickFiles('image/*')).filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif)$/i.test(f.name)); if (!files.length) return;
    if (vm.isBig(files.length) && !(await confirmBox(`That brings the project to ${vm.all.length + files.length} images. Thumbnails are stored in this browser, so very large sets slow saving. Continue?`, 'Continue'))) return;
    const got = []; let bad = 0;
    for (const f of files) {
      try { const t = await thumbOf(f, 300, 0.6); got.push({ name: f.name, thumb: t.thumb, w: t.w, h: t.h }); } catch (e) { bad++; }
      progress = `Importing ${got.length + bad}/${files.length}…`; draw(); if (got.length % 10 === 0) await new Promise(r => setTimeout(r, 0));
    }
    progress = ''; const n = vm.addImages(got); if (!n) draw();
    toast(`Added ${n} image${n === 1 ? '' : 's'}${bad ? `, ${bad} could not be read` : ''}`, !!bad && !n);
  }
  const stars = (x, size = 13) => h('span', { class: 'stars' }, [1, 2, 3, 4, 5].map(i => h('i', { class: i <= x.rating ? 'on' : '', style: { fontSize: size + 'px' }, onclick: e => { e.stopPropagation(); vm.rate(x.id, i); } }, '★')));
  function cell(x, list) {
    const S = vm.size;
    return h('div', { 'data-key': x.id, class: 'sel-cell' + (x.flag ? ' ' + x.flag : ''), style: { width: S + 'px' }, onclick: () => lightbox(list.map(y => y.id), list.indexOf(x)) },
      h('div', { class: 'sel-img', style: { height: Math.round(S * .78) + 'px', backgroundImage: `url(${x.thumb})` } }, x.flag === 'pick' ? h('span', { class: 'sel-flag pick' }, '⚑') : x.flag === 'reject' ? h('span', { class: 'sel-flag rej' }, '✕') : null, x.color ? h('span', { class: 'sel-col', style: { background: SelectsModel.COLORS[x.color] } }) : null),
      h('div', { class: 'sel-meta' }, h('div', { class: 'clip small', title: x.name }, x.name), stars(x), h('div', { class: 'small', style: { color: 'var(--muted)' } }, x.status)));
  }
  /** the viewer browses the frames that were in view when it opened (by id), and redraws on every change */
  function lightbox(ids, i) {
    if (!ids.length) return;
    const box = h('div', { class: 'lightbox' }), ov = h('div', { class: 'overlay lb-overlay' }, box);
    const cur = () => vm.find(ids[i]);
    const render = () => {
      const x = cur(); if (!x) return close();
      morph(box, [h('div', { class: 'lb-stage', 'data-key': 'stage' }, h('img', { src: x.thumb, alt: x.name }), ibtn('left', 'Previous (←)', () => go(-1), 'lb-nav l'), ibtn('right', 'Next (→)', () => go(1), 'lb-nav r')),
        h('div', { class: 'lb-side', 'data-key': 'side:' + x.id }, h('b', { style: { wordBreak: 'break-all' } }, x.name), h('div', { class: 'small muted' }, `${i + 1} of ${ids.length}${x.w ? ` · ${x.w}×${x.h}` : ''}`), h('div', { style: { margin: '10px 0' } }, stars(x, 22)),
          h('div', { class: 'row', style: { marginBottom: '8px' } }, [['pick', '⚑ Pick'], ['reject', '✕ Reject'], ['', 'Clear']].map(([k, l]) => h('button', { class: 'btn sm' + (x.flag === k ? ' primary' : ''), onclick: () => vm.setFlag(x.id, k) }, l))),
          h('div', { class: 'row', style: { marginBottom: '10px', gap: '6px' } }, [...Object.entries(SelectsModel.COLORS), ['', '#999']].map(([k, c]) => h('button', { class: 'sel-dot' + (x.color === k ? ' on' : ''), title: k || 'No colour', style: { background: c }, onclick: () => vm.setColor(x.id, k) }))),
          fld('Status', h('select', { class: 'inp', onchange: e => vm.setStatus(x.id, e.target.value) }, SelectsModel.STATUS.map(s => h('option', { selected: s === x.status }, s)))), h('div', { style: { height: '8px' } }),
          fld('Linked shot', h('select', { class: 'inp', onchange: e => vm.linkShot(x.id, e.target.value) }, h('option', { value: '', selected: !x.shotId }, 'No shot'), vm.shots.map(s => h('option', { value: s.id, selected: s.id === x.shotId }, s.label)))), h('div', { style: { height: '8px' } }),
          fld('Note', h('textarea', { class: 'inp', rows: 3, value: x.note || '', placeholder: 'Retouching or client note…', oninput: e => vm.setNote(x.id, e.target.value) })),
          h('p', { class: 'small muted', style: { marginTop: '10px' } }, 'Keys: ← → browse · 1–5 rating · 0 clear · P pick · X reject · U unflag · Esc close'))]);
    };
    const go = d => { i = (i + d + ids.length) % ids.length; render(); };
    const off = vm.subscribe(render);
    let closed = false;
    function close() { if (closed) return; closed = true; off(); document.removeEventListener('keydown', key, true); ov.remove(); }
    const key = e => {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) { if (e.key === 'Escape') close(); return; }
      const id = ids[i];
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1);
      else if (/^[0-5]$/.test(e.key)) vm.setRating(id, +e.key); else if (/^p$/i.test(e.key)) vm.toggleFlag(id, 'pick'); else if (/^x$/i.test(e.key)) vm.toggleFlag(id, 'reject'); else if (/^u$/i.test(e.key)) vm.setFlag(id, ''); else return;
      e.preventDefault(); e.stopPropagation();
    };
    ov._close = close; document.body.append(ov); ov.addEventListener('click', e => { if (e.target === ov) close(); }); document.addEventListener('keydown', key, true); render();
    closeLightbox = close;
  }
  let closeLightbox = () => {};
  const contactSheet = () => {
    const list = vm.rows; if (!list.length) return toast('Nothing to print with these filters.', true);
    printNode(h('div', { class: 'print-doc' }, h('h1', {}, `${P().title} — Contact sheet`), h('div', { class: 'sub' }, `${list.length} images · ${new Date().toLocaleDateString()}`), h('div', { class: 'cs-print' }, list.map(x => h('div', { class: 'cs-item' }, h('img', { src: x.thumb }), h('div', {}, x.name), h('div', {}, SelectsModel.caption(x)))))));
  };
  const copyPicks = () => { const n = vm.picks(); if (!n.length) return toast('No picked images in this view.', true); copyText(n.join('\n')).then(ok => toast(ok ? `Copied ${n.length} picked filenames` : 'Could not copy', !ok)); };
  const sel = (k, opts) => h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setFilter(k, e.target.value) }, opts);
  function draw() {
    const list = vm.rows, F = vm.filter, total = vm.all.length;
    morph(wrap, [pageShell('Selects & approvals', 'Import frames as thumbnails, rate and pick them, and track approvals. Full-size files stay on your drive — only small previews are stored here.',
      h('button', { class: 'btn', onclick: copyPicks }, icon('copy', 15), 'Copy picks'),
      h('button', { class: 'btn', onclick: () => download(slug(P().title) + '-selects.csv', toCSV(vm.csvRows()), 'text/csv') }, icon('download', 15), 'CSV'),
      h('button', { class: 'btn', onclick: contactSheet }, icon('print', 15), 'Contact sheet'),
      h('button', { class: 'btn primary', onclick: importImages }, icon('upload', 15), 'Import images')),
      h('span', { class: 'small muted', 'data-key': 'prog' }, progress),
      h('div', { class: 'small muted', 'data-key': 'stats', style: { margin: '6px 0 12px' } }, vm.statsText),
      h('div', { class: 'row wrap', 'data-key': 'filters', style: { marginBottom: '12px' } },
        sel('rating', [0, 1, 2, 3, 4, 5].map(n => h('option', { value: n, selected: n === F.rating }, n ? `${n}★ and up` : 'Any rating'))),
        sel('flag', SelectsModel.FLAG_FILTERS.map(([k, l]) => h('option', { value: k, selected: k === F.flag }, l))),
        sel('status', [h('option', { value: '' }, 'Any status'), ...SelectsModel.STATUS.map(s => h('option', { selected: s === F.status }, s))]),
        sel('color', [h('option', { value: '' }, 'Any colour'), ...Object.keys(SelectsModel.COLORS).map(c => h('option', { selected: c === F.color }, c))]),
        sel('shot', [h('option', { value: '' }, 'Any shot'), ...vm.shots.map(s => h('option', { value: s.id, selected: s.id === F.shot }, s.label))]),
        sel('sort', SelectsModel.SORTS.map(([k, l]) => h('option', { value: k, selected: k === F.sort }, l))),
        h('span', { class: 'grow' }), h('label', { class: 'row small' }, 'Size', h('input', { type: 'range', min: 110, max: 360, value: vm.size, oninput: e => { vm.setSize(e.target.value); $$('.sel-cell', wrap).forEach(c => { c.style.width = vm.size + 'px'; c.firstChild.style.height = Math.round(vm.size * .78) + 'px'; }); } }))),
      h('div', { class: 'sel-grid', 'data-key': 'grid' }, list.length ? list.map(x => cell(x, list)) : [h('div', { class: 'empty', style: { width: '100%' } }, h('h3', {}, total ? 'No images match these filters' : 'No images yet'), h('p', {}, total ? 'Loosen the filters above.' : 'Import a folder of frames (JPG, PNG, WebP). Rate with the keyboard in the viewer: 1–5, P to pick, X to reject.'))])]);
  }
  const unbind = bindView(vm, draw);
  return () => { closeLightbox(); unbind(); };
};

/* ---------------------------------------------------------------
   Run of show — VIEW. Rules: js/models/runofshow.model.js; screen
   state and commands: js/viewmodels/runofshow.vm.js.
   --------------------------------------------------------------- */
Views.runofshow = function (root) {
  const vm = new RunOfShowVM(), wrap = h('div', { class: 'page', style: { maxWidth: '1100px' } }); root.append(wrap);
  const print = () => { if (!vm.rows.length) return toast('Nothing to print.', true); printTable(vm.title, ['Time', 'Min', 'Activity', 'Type', 'Talent', 'Notes'], vm.printRows(), { landscape: false }); };
  const rebuild = async () => { if (vm.rows.length && !(await confirmBox('Replace this day’s run of show with one built from the schedule?', 'Rebuild'))) return; vm.build(); };
  function rowEl(r, scenes) {
    return h('tr', { 'data-key': r.id, class: RunModel.isBreak(r) ? 'ros-break' : '' },
      h('td', { style: { width: '110px' } }, h('input', { class: 'cell', type: 'time', value: r.start, onchange: e => vm.set(r.id, 'start', e.target.value) })),
      h('td', { style: { width: '70px' } }, h('input', { class: 'cell', type: 'number', min: 0, step: 5, value: r.dur, onchange: e => vm.set(r.id, 'dur', e.target.value) })),
      h('td', {}, h('input', { class: 'cell', value: r.title, placeholder: 'Activity', oninput: e => vm.set(r.id, 'title', e.target.value) })),
      h('td', { style: { width: '140px' } }, h('select', { class: 'cell', onchange: e => vm.set(r.id, 'kind', e.target.value) }, RunModel.KINDS.map(k => h('option', { selected: k === r.kind }, k)))),
      h('td', { style: { width: '170px' } }, h('select', { class: 'cell', onchange: e => vm.set(r.id, 'sceneId', e.target.value) }, h('option', { value: '', selected: !r.sceneId }, '—'), scenes.map(s => h('option', { value: s.id, selected: s.id === r.sceneId }, `${s.num}. ${s.label}`.slice(0, 30))))),
      h('td', {}, h('input', { class: 'cell', value: r.notes || '', oninput: e => vm.set(r.id, 'notes', e.target.value) })),
      h('td', { style: { width: '84px' } }, ibtn('up', 'Move up', () => vm.moveUp(r.id)), ibtn('trash', 'Delete', () => vm.remove(r.id), 'danger')));
  }
  function draw() {
    const P = vm.P, d = vm.day;
    if (!d) return morph(wrap, [h('div', { class: 'empty', 'data-key': 'nodays' }, h('h3', {}, 'No shoot days yet'), h('p', {}, 'The run of show is the hour-by-hour plan for a shoot day. Create a day and schedule your setups first.'), h('a', { class: 'btn primary', href: `#/p/${P.id}/schedule` }, 'Go to Schedule'))]);
    const rows = vm.rows, fin = vm.finish, scenes = vm.scenes;
    morph(wrap, [pageShell('Run of show', 'Minute-by-minute plan for the day: hair & makeup, each setup, moves, lunch and wrap.',
      h('button', { class: 'btn', onclick: print }, icon('print', 15), 'Print'),
      h('button', { class: 'btn', onclick: rebuild }, icon('wand', 15), 'Build from schedule'),
      h('button', { class: 'btn primary', onclick: () => vm.add() }, icon('plus', 15), 'Add row')),
      h('div', { class: 'row', 'data-key': 'day', style: { marginBottom: '12px' } },
        h('select', { class: 'inp', style: { width: 'auto', fontWeight: 600 }, onchange: e => vm.setDay(e.target.value) }, vm.dayOptions.map(o => h('option', { value: o.id, selected: o.id === d.id }, o.label))),
        d.cs ? h('span', { class: 'small muted', 'data-key': 'calls' }, `Crew call ${fmtTime(d.cs.crew)} · shooting call ${fmtTime(d.cs.shoot)} · wrap ${fmtTime(d.cs.wrap)}`) : null,
        h('span', { class: 'grow', 'data-key': 'grow' }),
        fin ? h('span', { class: 'pill' + (fin.late ? ' danger' : ''), 'data-key': 'fin' }, `Finishes ${fmtTime(fin.end)}${fin.late ? ' — after planned wrap' : ''}`) : null),
      rows.length ? h('div', { class: 'rep-wrap', 'data-key': 'tbl' }, h('table', { class: 'tbl wide ros-t' }, h('thead', {}, h('tr', {}, ['Start', 'Min', 'Activity', 'Type', 'Setup', 'Notes', ''].map(x => h('th', {}, x)))),
        h('tbody', {}, rows.map(r => rowEl(r, scenes)))))
        : h('div', { class: 'empty', 'data-key': 'empty' }, h('h3', {}, 'No run of show for this day'), h('p', {}, 'Build one automatically from the day’s scheduled setups (uses each setup’s estimated time), then adjust.'), h('button', { class: 'btn primary', onclick: () => vm.build() }, 'Build from schedule'))]);
  }
  return bindView(vm, draw);
};

/* ---------------------------------------------------------------
   Sample photo shoot
   --------------------------------------------------------------- */
async function createPhotoSample() {
  const p = blankProject('photo', 'AURORA — Spring Campaign'), B = (t, x) => ({ id: uid(), type: t, text: x });
  p.blocks = [B('scene', 'Hero beauty — Studio A — Morning'), B('action', 'Clean white seamless, tight beauty crops. Dewy skin, soft pink lip. Use the 150cm octa as key, strip lights for rim.'),
    B('scene', 'Lifestyle — Rooftop terrace — Golden hour'), B('action', 'Natural light and reflectors. Models mid-laugh with the AURORA bottle. Linen wardrobe, bare feet.'),
    B('scene', 'Product still life — Studio B — Afternoon'), B('action', 'Bottle on wet slate with glass shards and petals. Macro and 45° hero angles.'),
    B('scene', 'Editorial — Old greenhouse — Afternoon'), B('action', 'Moody greens, haze machine, model in oversized trench coat. Film-like grading reference.')];
  p.settings.nav = { preset: 'photo', on: SettingsModel.PRESETS.photo.on }; p.meta.author = 'Studio Lumen'; p.meta.logline = 'A fresh, sunlit spring campaign for AURORA skincare.';
  const sc = p.blocks.filter(b => b.type === 'scene').map(b => b.id);
  p.locations = [['Studio A', 'Unit 4, Mill Lane'], ['Rooftop terrace', 'Hotel Meridian, 9th floor'], ['Studio B', 'Unit 5, Mill Lane'], ['Old greenhouse', 'Kew Rd Nursery']].map(([name, address]) => ({ id: uid(), name, address, contact: '', phone: '', permit: name === 'Rooftop terrace' ? 'Applied' : 'Not needed', cost: name.startsWith('Studio') ? '$900' : '$600', notes: '', photo: '' }));
  sc.forEach((id, i) => { p.sceneMeta[id] = { locationId: p.locations[i].id, est: [150, 120, 90, 120][i], synopsis: ['Close, glowing beauty — the key visual.', 'Joyful, unposed, sun-drenched.', 'Premium, tactile, sensory.', 'A darker, editorial counterpoint.'][i] }; });
  const person = (type, name, o) => Object.assign(PeopleModel.newPerson(type), { id: uid(), name }, o);
  p.people = [person('cast', 'Maya Okafor', { character: 'MAYA', dob: '1999-04-12', agent: 'Elite Talent', phone: '555-0101' }), person('cast', 'Jonas Weber', { character: 'JONAS', dob: '1996-09-30' }), person('cast', 'Ava Lindqvist', { character: 'AVA', dob: '2009-02-03', notes: 'Minor — guardian on set.' }),
    person('crew', 'Priya Nair', { dept: 'Photography', role: 'Lead photographer' }), person('crew', 'Tom Hale', { dept: 'Digital tech', role: 'Digital tech / tether' }), person('crew', 'Lena Cho', { dept: 'Styling', role: 'Lead stylist' }), person('crew', 'Marco Rossi', { dept: 'Hair & Makeup', role: 'Makeup artist' }), person('crew', 'Sam Brook', { dept: 'Lighting', role: 'Gaffer' })];
  p.days = [newDay(p), newDay(p)]; p.days[0].sceneIds = sc.slice(0, 3); p.days[1].sceneIds = sc.slice(3); Object.assign(p.days[0].cs, { crew: '07:00', shoot: '08:00', wrap: '18:00' }); Object.assign(p.days[1].cs, { crew: '09:00', shoot: '10:00', wrap: '17:00' });
  const ph = p.photo, S = (i, o) => PhotoShotsModel.newShot(sc[i], o);
  ph.brief = Object.assign(ph.brief, { client: 'AURORA Skincare', campaign: 'Spring “First Light”', photographer: 'Priya Nair', concept: 'Skin that looks like morning. Four looks that move from clean and intimate to wild and cinematic.', mood: 'Soft daylight, dewy skin, linen, glass, green. References: Tyler Mitchell, Petra Collins.', objectives: 'Hero KV for OOH and web; 12 social crops; PDP imagery.', messages: 'Fresh · Honest · Radiant', usage: 'Print, OOH, digital, social', territory: 'Worldwide', term: '2 years', exclusivity: 'Skincare category', budgetCap: '85,000',
    deliverables: [{ id: uid(), name: 'Hero key visual', spec: '4:5 · 6000px', qty: 3, channel: 'OOH / print', due: '' }, { id: uid(), name: 'Social crops', spec: '1:1 and 9:16', qty: 12, channel: 'Instagram', due: '' }], approvers: [{ id: uid(), name: 'Elise Park', role: 'Creative director', email: 'elise@aurora.example', status: 'Pending' }] });
  ph.shots = [S(0, { title: 'Tight beauty, eyes to camera', subject: 'Maya Okafor', camera: 'Body A', lens: '100mm', lighting: 'Key: 150cm octa left; rim: 2 strips', hero: true, status: 'Selected' }), S(0, { title: 'Profile with bottle at cheek', subject: 'Maya Okafor', lens: '85mm', lighting: 'Same, add white fill card', status: 'Shot' }), S(0, { title: 'Hands applying serum', subject: 'Maya Okafor', orient: 'Landscape', lens: '100mm macro' }),
    S(1, { title: 'Laughing, bottle in hand', subject: 'Jonas Weber, Ava Lindqvist', orient: 'Landscape', lens: '35mm', lighting: 'Natural + 5-in-1 reflector', hero: true }), S(1, { title: 'Walking along terrace edge', subject: 'Maya Okafor', lens: '70–200mm' }),
    S(2, { title: 'Bottle on wet slate, hero angle', orient: 'Square', camera: 'Body B', lens: '100mm macro', lighting: 'Strip overhead + black flags', hero: true }), S(2, { title: 'Petals and shards, 45°', orient: 'Square' }),
    S(3, { title: 'Model in trench among ferns', subject: 'Maya Okafor', orient: 'Landscape', lens: '50mm', lighting: 'Window light + haze', hero: true })];
  ph.gear = GearModel.starter('photo').slice(0, 10).map((g, i) => Object.assign(g, i < 6 ? { source: 'Pixel Hire', rate: [180, 180, 90, 90, 110, 60][i], days: 2, status: 'Reserved' } : {}));
  ph.releases = [{ id: uid(), kind: 'Model release', who: 'Maya Okafor', status: 'Signed', date: '', expires: '', notes: '' }, { id: uid(), kind: 'Model release', who: 'Jonas Weber', status: 'Sent', date: '', expires: '', notes: '' }, { id: uid(), kind: 'Minor consent', who: 'Ava Lindqvist', status: 'Needed', date: '', expires: '', notes: 'Parent / guardian signature and chaperone.' }, { id: uid(), kind: 'Location permit', who: 'Rooftop terrace', status: 'Sent', date: '', expires: '', notes: '' }];
  tagElement(p, sc[0], 'wardrobe', 'silk robe', { }); const robe = p.wardrobe[0]; if (robe) ItemsModel.setChars(robe, sc[0], ['MAYA']); tagElement(p, sc[2], 'props', 'slate'); tagElement(p, sc[2], 'props', 'bottle'); tagElement(p, sc[1], 'props', 'bottle'); tagElement(p, sc[3], 'wardrobe', 'trench coat'); if (p.wardrobe[1]) ItemsModel.setChars(p.wardrobe[1], sc[3], ['MAYA']); tagElement(p, sc[3], 'sfx', 'haze machine');
  tagElement(p, sc[0], 'cast', 'MAYA'); tagElement(p, sc[1], 'cast', 'JONAS'); tagElement(p, sc[1], 'cast', 'AVA'); tagElement(p, sc[3], 'cast', 'MAYA');
  await Store.add(p); location.hash = `#/p/${p.id}/overview`;
}
