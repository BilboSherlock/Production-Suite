'use strict';
/* ===================================================================
   Corkboard — VIEW. An index card for every scene; drag to reorder the
   script. Three views of the same scenes: Cards, Outline (a list) and
   Plot grid (storylines × scenes). Storylines (A, B, C story…) can be
   put on cards; filter by colour, storyline or character.
   Rules: js/models/cards.model.js; screen state and commands:
   js/viewmodels/cards.vm.js.
   =================================================================== */
const STRUCTURES = CardsModel.STRUCTURES, CARD_COLORS = CardsModel.COLORS;

Views.cards = function (root) {
  const vm = new CardsVM(), P = () => vm.P;
  const bar = h('div', { class: 'toolbar cork-bar' }), body = h('div', { class: 'cork-wrap' });
  root.parentElement.classList.remove('noscroll');
  root.append(bar, body);

  function add(afterId) {
    if (vm.mode !== 'cards') vm.setMode('cards');
    const b = vm.addScene(afterId);
    setTimeout(() => { const t = $(`[data-sid="${b.id}"] .heading`, body); t && t.focus(); }, 30);
  }
  async function remove(s) {
    const n = vm.linkedCount(s.id);
    if (await confirmBox(`Delete scene ${s.num} “${s.label}” from the script?${n ? ` Its ${n} linked shot/tag/frame/schedule item${n > 1 ? 's' : ''} will be removed too.` : ''} This can't be undone from here.`, 'Delete scene')) vm.removeScene(s.id);
  }
  const openScript = s => { UI.scene = s.id; location.hash = `#/p/${P().id}/script`; };
  /* the storylines a card is on, with a menu to add or remove it */
  function lineMenu(anchor, s, on) {
    const ls = vm.storylines;
    menu(anchor, [{ head: 'Storylines' },
      ...ls.map(l => ({ label: l.name, icon: on.some(x => x.id === l.id) ? 'check' : null, on: on.some(x => x.id === l.id), onClick: () => vm.toggleLine(s.id, l.id) })),
      ...(ls.length ? [{ sep: true }] : []),
      { label: 'New storyline…', icon: 'plus', onClick: async () => { const n = await promptBox('New storyline', 'Name, e.g. “B story: the romance”'); if (n) { const l = vm.addLine(n); vm.toggleLine(s.id, l.id, true); } } },
      ...(ls.length ? [{ label: 'Manage storylines…', icon: 'gear', onClick: manageLines }] : [])]);
  }
  const lineChips = (s, lines) => h('div', { class: 'lchips' }, lines.map(l => h('span', { class: 'lchip', style: { '--lc': l.color } }, l.name)),
    h('button', { class: 'lchip add', title: 'Storylines this scene belongs to', onpointerdown: e => e.stopPropagation(), onclick: e => lineMenu(e.currentTarget, s, lines) }, icon('plus', 12), lines.length ? '' : 'Storyline'));

  function manageLines() {
    const list = h('div', { class: 'lines-mgr' });
    const paint = () => morph(list, [
      ...vm.storylines.map(l => h('div', { class: 'lm-row', 'data-key': l.id },
        h('input', { type: 'color', class: 'lm-col', value: l.color, 'aria-label': 'Colour', onchange: e => { vm.updateLine(l.id, { color: e.target.value }); paint(); } }),
        h('input', { class: 'inp', value: l.name, 'aria-label': 'Name', onchange: e => { vm.updateLine(l.id, { name: e.target.value }); paint(); } }),
        h('span', { class: 'small muted', style: { whiteSpace: 'nowrap' } }, `${vm.board.grid.find(r => r.line.id === l.id)?.count || 0} scenes`),
        ibtn('trash', 'Delete storyline', async () => { if (await confirmBox(`Delete the storyline “${l.name}”? Scenes stay; they just leave this storyline.`)) { vm.removeLine(l.id); paint(); } }, 'danger'))),
      vm.storylines.length ? null : h('p', { class: 'small muted', 'data-key': 'none' }, 'No storylines yet. Most scripts braid an A story (the plot), a B story (often the relationship or theme) and a C story or runner.'),
      h('button', { class: 'btn sm', 'data-key': 'add', onclick: () => { vm.addLine(); paint(); } }, icon('plus', 14), 'Add storyline')]);
    paint();
    modal({ title: 'Storylines', body: list, buttons: [{ label: 'Done', primary: true }] });
  }

  const small = { width: '26px', height: '26px' }, keep = e => e.stopPropagation();
  function cardEl(r) {
    const s = r.scene;
    const card = h('div', { class: 'icard', 'data-sid': s.id, 'data-key': s.id, style: { '--cc': s.color || '' } },
      h('div', { class: 'hd' }, h('span', { class: 'n' }, s.num),
        h('textarea', { class: 'auto heading', rows: 1, placeholder: 'INT. LOCATION - DAY', value: r.heading, oninput: e => { const v = vm.setHeading(s.id, e.target.value); if (v != null && v !== e.target.value) { const at = e.target.selectionStart; e.target.value = v; e.target.setSelectionRange(at, at); } autosize(e.target); } })),
      h('div', { class: 'beats' }, h('span', { class: 'small muted' }, r.pages), r.beats.map(n => h('span', { class: 'beat' }, '★ ' + n))),
      h('textarea', { class: 'auto', rows: 3, placeholder: 'What happens in this scene…', value: r.synopsis, oninput: e => { vm.setSynopsis(s.id, e.target.value); autosize(e.target); } }),
      lineChips(s, r.lines),
      h('div', { class: 'swatches' }, vm.colors.map(c => h('button', { class: c === (s.color || '') ? 'on' : '', style: { background: c || 'var(--surface2)' }, title: c ? 'Colour label' : 'No colour', 'aria-label': 'colour', onclick: () => vm.setColor(s.id, c) }))),
      h('div', { class: 'foot', title: 'Drag to reorder' },
        icon('grid', 14), h('span', {}, `${fmtEighths(s.eighths)} pg · ${s.chars.size} chars${r.shots ? ` · ${r.shots} shots` : ''}`), h('span', { class: 'grow' }),
        h('button', { class: 'icon-btn', style: small, title: 'Open in script', onpointerdown: keep, onclick: () => openScript(s) }, icon('pen', 14)),
        h('button', { class: 'icon-btn', style: small, title: 'Add a scene after this one', onpointerdown: keep, onclick: () => add(s.id) }, icon('plus', 14)),
        h('button', { class: 'icon-btn danger', style: small, title: 'Delete scene', onpointerdown: keep, onclick: () => remove(s) }, icon('trash', 14))));
    /* drag by the bottom strip, so the text boxes on the card stay editable */
    return DnD.item(card, 'scene', s.id, (id, after) => { if (vm.moveScene(id, s.id, after)) toast('Scene moved in the script'); }, { edge: 'x', handle: card.querySelector('.foot') });
  }

  /* ---------- outline: one row per scene ---------- */
  function outlineRow(r) {
    const s = r.scene;
    const row = h('div', { class: 'co-row', 'data-key': s.id, 'data-sid': s.id, style: { '--cc': s.color || 'transparent' } },
      h('span', { class: 'co-grip', title: 'Drag to reorder' }, icon('updown', 14)),
      h('button', { class: 'co-num', title: 'Open in the script', onclick: () => openScript(s) }, s.num),
      h('div', { class: 'co-main' },
        h('div', { class: 'co-head' }, h('b', {}, r.heading || 'Untitled scene'), r.beats.map(n => h('span', { class: 'beat' }, '★ ' + n))),
        h('textarea', { class: 'inp auto co-syn', rows: 1, placeholder: 'What happens in this scene…', value: r.synopsis, oninput: e => { vm.setSynopsis(s.id, e.target.value); autosize(e.target); } }),
        lineChips(s, r.lines)),
      h('div', { class: 'co-meta small muted' }, h('span', {}, `${fmtEighths(s.eighths)} pg`), h('span', {}, r.pages), h('span', { title: [...s.chars.keys()].join(', ') }, `${s.chars.size} chars`)));
    return DnD.item(row, 'scene', s.id, (id, after) => { if (vm.moveScene(id, s.id, after)) toast('Scene moved in the script'); }, { edge: 'y', handle: row.querySelector('.co-grip') });
  }

  /* ---------- plot grid: storylines × scenes ---------- */
  function plotGrid(B) {
    const sc = B.shown;
    if (!vm.storylines.length) return h('div', { class: 'empty card', 'data-key': 'pg-empty' }, h('h3', {}, 'Plot grid'), h('p', {}, 'Track each storyline across your scenes, so you can see where a thread goes quiet or two threads collide. Start by adding your A, B and C stories.'),
      h('button', { class: 'btn primary', onclick: () => { vm.addLine(); vm.addLine(); vm.addLine(); } }, icon('plus', 15), 'Add A, B and C stories'));
    return h('div', { class: 'pgrid card', 'data-key': 'pg', style: { '--n': sc.length } },
      h('div', { class: 'pg-row pg-h' }, h('span', { class: 'pg-name' }, h('button', { class: 'btn sm', onclick: manageLines }, icon('gear', 13), 'Storylines')),
        sc.map(s => h('button', { class: 'pg-sc', title: `${s.num}. ${s.label}${s.synopsis ? '\n' + s.synopsis : ''}`, style: { '--cc': s.color || 'transparent' }, onclick: () => openScript(s) }, s.num)), h('span', { class: 'pg-n' }, 'Scenes')),
      B.grid.map(g => h('div', { class: 'pg-row', 'data-key': g.line.id, style: { '--lc': g.line.color } },
        h('span', { class: 'pg-name' }, h('i', { class: 'dot', style: { '--c': g.line.color } }), g.line.name),
        g.cells.map((on, i) => h('button', { class: 'pg-cell' + (on ? ' on' : ''), title: `${g.line.name} — scene ${sc[i].num}: ${on ? 'click to remove' : 'click to add'}`, 'aria-pressed': String(on), onclick: () => vm.toggleLine(sc[i].id, g.line.id) })),
        h('span', { class: 'pg-n small muted' }, g.count))),
      h('p', { class: 'small muted', style: { margin: '10px 2px 0' } }, 'Click a cell to put a scene on a storyline. Click a scene number to open it in the script.'));
  }

  function draw() {
    const B = vm.board, f = vm.color, sk = vm.structureKey, mode = vm.mode, chars = vm.characters;
    const views = [['cards', 'Cards', 'grid'], ['outline', 'Outline', 'list'], ['grid', 'Plot grid', 'rows']];
    morph(bar, [
      h('button', { class: 'btn primary', 'data-key': 'add', onclick: () => add(null) }, icon('plus', 15), 'Add scene'),
      h('div', { class: 'seg', role: 'tablist', 'data-key': 'views' }, views.map(([k, l, ic]) => h('button', { class: mode === k ? 'on' : '', role: 'tab', 'aria-selected': String(mode === k), onclick: () => vm.setMode(k) }, icon(ic, 14), l))),
      h('select', { class: 'inp', 'data-key': 'col', style: { width: 'auto' }, 'aria-label': 'Filter by colour', onchange: e => vm.setColorFilter(e.target.value) },
        h('option', { value: '' }, 'All colours'), vm.colors.filter(Boolean).map((c, i) => h('option', { value: c, selected: c === f }, 'Colour ' + (i + 1)))),
      vm.storylines.length ? h('select', { class: 'inp', 'data-key': 'line', style: { width: 'auto' }, 'aria-label': 'Filter by storyline', onchange: e => vm.setLineFilter(e.target.value) },
        h('option', { value: '' }, 'All storylines'), vm.storylines.map(l => h('option', { value: l.id, selected: l.id === vm.line }, l.name))) : null,
      chars.length ? h('select', { class: 'inp', 'data-key': 'char', style: { width: 'auto' }, 'aria-label': 'Filter by character', onchange: e => vm.setCharFilter(e.target.value) },
        h('option', { value: '' }, 'All characters'), chars.map(c => h('option', { value: c, selected: c === vm.char }, c))) : null,
      vm.filtered ? h('button', { class: 'btn sm ghost', 'data-key': 'clr', onclick: () => vm.clearFilters() }, icon('x', 13), `Clear filters (${B.shown.length} of ${vm.scenes.length})`) : null,
      h('span', { class: 'grow', 'data-key': 'g' }),
      mode !== 'grid' ? h('select', { class: 'inp', 'data-key': 'struct', style: { width: 'auto' }, title: 'Overlay a story structure on your scenes', onchange: e => vm.setStructure(e.target.value) },
        h('option', { value: '' }, 'Story structure: off'), Object.entries(vm.structures).map(([k, v]) => h('option', { value: k, selected: k === sk }, v.label))) : null,
      h('button', { class: 'btn sm', 'data-key': 'lines', title: 'Add, rename and recolour storylines', onclick: manageLines }, icon('sticky', 14), 'Storylines')]);
    $$('select', bar).forEach(s => { const o = s.querySelector('option[selected]'); s.value = o ? o.value : ''; });
    const track = B.track && mode !== 'grid' ? h('div', { class: 'struct', 'data-key': 'struct' }, h('div', { class: 'small muted', style: { marginBottom: '6px' } }, `${B.struct.label} — markers show where each beat should land in a ${B.total}-page script; the card below it shows where it actually lands.`),
      h('div', { class: 'strack' }, B.track.segs.map(g => h('i', { class: 'sseg', title: `Scene ${g.num}: pp ${g.a}–${g.b}`, style: { left: g.left + '%', width: g.width + '%', background: g.color || 'var(--surface3)' } })),
        B.track.marks.map(m => h('b', { class: 'smark', title: `${m.name} — target p.${m.page}`, style: { left: m.left + '%' } }, h('span', {}, m.name))))) : null;
    const empty = B.empty ? h('div', { class: 'empty', 'data-key': 'empty', style: { gridColumn: '1/-1' } }, h('h3', {}, 'No scenes yet'), h('p', {}, 'Add your first scene card, or write in the Script view.'))
      : B.none ? h('div', { class: 'empty', 'data-key': 'none', style: { gridColumn: '1/-1' } }, h('h3', {}, 'No scenes match'), h('p', {}, 'No scene matches these filters.'), h('button', { class: 'btn', onclick: () => vm.clearFilters() }, 'Clear filters')) : null;
    let main;
    if (mode === 'grid') main = B.empty ? empty : plotGrid(B);
    else if (mode === 'outline') main = h('div', { class: 'cork-outline card', 'data-key': 'ol' }, empty, ...B.rows.map(r => r.act ? h('div', { class: 'co-act', 'data-key': 'act:' + r.id }, r.act) : outlineRow(r)));
    else main = h('div', { class: 'cork', 'data-key': 'cork' }, empty, ...B.rows.map(r => r.act ? h('div', { class: 'actsep', 'data-key': 'act:' + r.id }, r.act) : cardEl(r)));
    morph(body, [track, h('div', { class: 'cork-main', 'data-key': 'main-' + mode }, main)]);
    autosizeAll(body);
  }
  return bindView(vm, draw);
};
