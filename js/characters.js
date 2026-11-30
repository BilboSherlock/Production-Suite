'use strict';
/* ===================================================================
   Characters — VIEW. Profiles (want, need, flaw, backstory, arc,
   voice…) with numbers from the script, a relationship map, and a
   dialogue chart with where each character appears.
   Rules: js/models/characters.model.js; screen state and commands:
   js/viewmodels/characters.vm.js.
   =================================================================== */

Views.characters = function (root) {
  const vm = new CharactersVM(), P = () => vm.P;
  if (!vm.profiles.length && vm.missing.length) vm.syncFromScript();   // first visit: one profile per speaking character
  root.parentElement.classList.remove('noscroll');
  const page = h('div', { class: 'page chars-page' });
  root.append(page);
  const initials = n => (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('');
  const hue = n => { let x = 0; for (const c of n || '') x = (x * 31 + c.charCodeAt(0)) % 360; return `hsl(${x} 55% 46%)`; };
  const colorOf = c => (c && c.color) || hue(c ? c.name : '');
  const avatar = (c, size = 36) => h('span', { class: 'ch-av', style: { width: size + 'px', height: size + 'px', fontSize: Math.round(size * .38) + 'px', '--cc': colorOf(c), backgroundImage: c && c.img ? `url(${c.img})` : '' } }, c && c.img ? '' : initials(c ? c.name : ''));
  const tabs = [['profiles', 'Profiles', 'user'], ['map', 'Relationship map', 'network'], ['stats', 'Dialogue & presence', 'chart']];

  /* ---------- profiles ---------- */
  function profiles() {
    const ro = vm.roster, d = vm.detail;
    const list = h('div', { class: 'ch-list card', 'data-key': 'list' },
      vm.missing.length ? h('button', { class: 'ch-sync', onclick: () => toast(`${vm.syncFromScript()} profiles added`) }, icon('plus', 14), `Add ${vm.missing.length} from the script`) : null,
      ro.length ? ro.map(r => h('button', { class: 'ch-li' + (d && r.id === d.c.id ? ' on' : '') + (r.id ? '' : ' ghost'), 'data-key': r.name, onclick: () => r.id ? vm.select(r.id) : vm.add(r.name) },
        avatar(r.profile || { name: r.name }, 32), h('span', { class: 'ch-li-t' }, h('b', {}, r.name), h('span', { class: 'small muted' }, r.profile && r.profile.role ? r.profile.role : r.id ? 'No role yet' : 'In the script — add a profile')),
        r.words ? h('span', { class: 'small muted ch-li-n' }, r.share + '%') : null))
        : h('div', { class: 'empty' }, h('p', {}, 'No characters yet.')),
      h('button', { class: 'btn sm ch-add', onclick: async () => { const n = await promptBox('New character', 'Name (as it appears on the character cue)'); if (n) vm.add(n); } }, icon('plus', 14), 'New character'));
    if (!d) return h('div', { class: 'ch-prof', 'data-key': 'prof' }, list, h('div', { class: 'empty card', style: { flex: 1 } }, h('h3', {}, 'Characters'), h('p', {}, 'Give each character a profile: what they want and need, their flaw, their wound, their arc and their voice. Numbers from the script fill in by themselves.')));
    const c = d.c, s = d.stats || { speeches: 0, words: 0, scenes: [], share: 0, first: 0, last: 0 };
    const tile = (l, v) => h('div', {}, h('b', {}, v), h('span', {}, l));
    const others = vm.profiles.filter(x => x.id !== c.id && !d.rels.some(r => r.other.id === x.id));
    let relWith = others[0] ? others[0].id : '', relKind = 'friend';
    return h('div', { class: 'ch-prof', 'data-key': 'prof' }, list,
      h('div', { class: 'ch-detail card', 'data-key': 'd' + c.id },
        h('div', { class: 'ch-head' },
          h('button', { class: 'ch-photo', title: c.img ? 'Change the picture' : 'Add a picture', onclick: async () => { const f = await pickFile('image/*'); if (f) vm.update(c.id, { img: await readImage(f, 320) }, false); } }, avatar(c, 72)),
          h('div', { class: 'ch-id' },
            h('input', { class: 'inp ch-name', value: c.name, 'aria-label': 'Name', onchange: e => { if (!vm.update(c.id, { name: e.target.value }, false)) { e.target.value = c.name; toast('That name is empty or already has a profile. To rename a character in the script too, use Cast & crew → Rename / merge.', true); } } }),
            h('div', { class: 'row wrap', style: { gap: '8px' } },
              h('select', { class: 'inp', style: { width: 'auto' }, 'aria-label': 'Role in the story', onchange: e => vm.update(c.id, { role: e.target.value }, false) }, h('option', { value: '' }, 'Role in the story…'), vm.roles.map(r => h('option', { value: r, selected: r === c.role }, r))),
              h('input', { class: 'inp', style: { width: '110px' }, placeholder: 'Age', value: c.age, 'aria-label': 'Age', oninput: e => vm.update(c.id, { age: e.target.value }) }),
              h('div', { class: 'swatches' }, ['', ...BeatsModel.COLORS.filter(Boolean)].map(col => h('button', { class: col === (c.color || '') ? 'on' : '', style: { background: col || hue(c.name) }, title: col ? 'Colour' : 'Automatic colour', 'aria-label': 'colour', onclick: () => vm.update(c.id, { color: col }, false) }))))),
          h('span', { class: 'grow' }),
          h('button', { class: 'icon-btn danger', title: 'Delete this profile (the script is not changed)', onclick: async () => { if (await confirmBox(`Delete the profile for ${c.name}? The script is not changed.`)) vm.remove(c.id); } }, icon('trash', 16))),
        h('div', { class: 'sum ch-sum' }, tile('Speeches', s.speeches), tile('Words of dialogue', s.words.toLocaleString()), tile('Share of dialogue', s.share + '%'), tile('Scenes', s.scenes.length), tile('Appears', s.first ? (s.first === s.last ? `Sc ${s.first}` : `Sc ${s.first}–${s.last}`) : '—')),
        h('div', { class: 'ch-fields' }, vm.fields.map(([k, l, hint]) => h('div', { class: 'field ch-f-' + k }, h('label', { class: 'lbl' }, l),
          h('textarea', { class: 'inp auto', rows: 2, placeholder: hint, value: c[k] || '', oninput: e => { vm.update(c.id, { [k]: e.target.value }); autosize(e.target); } })))),
        h('div', { class: 'ch-sec' }, h('div', { class: 'lbl' }, 'Relationships'),
          d.rels.length ? d.rels.map(({ rel, other }) => h('div', { class: 'ch-rel', 'data-key': rel.id }, h('i', { class: 'dot', style: { '--c': CharactersModel.kindOf(rel.kind)[2] } }),
            h('button', { class: 'ch-rel-n', onclick: () => vm.select(other.id) }, avatar(other, 22), other.name),
            h('select', { class: 'inp', 'aria-label': 'Kind', onchange: e => vm.updateRel(rel.id, { kind: e.target.value }) }, vm.kinds.map(([k, l]) => h('option', { value: k, selected: k === rel.kind }, l))),
            h('input', { class: 'inp', value: rel.label, placeholder: 'e.g. estranged sister, owes him money', onchange: e => vm.updateRel(rel.id, { label: e.target.value }) }),
            ibtn('x', 'Remove relationship', () => vm.unrelate(rel.id)))) : h('p', { class: 'small muted', style: { margin: '4px 0 8px' } }, 'No relationships yet.'),
          others.length ? h('div', { class: 'row wrap ch-rel-add' },
            h('select', { class: 'inp', 'aria-label': 'Character', onchange: e => { relWith = e.target.value; } }, others.map(o => h('option', { value: o.id }, o.name))),
            h('select', { class: 'inp', 'aria-label': 'Kind', onchange: e => { relKind = e.target.value; } }, vm.kinds.map(([k, l]) => h('option', { value: k, selected: k === relKind }, l))),
            h('button', { class: 'btn sm', onclick: () => { if (relWith) vm.relate(c.id, relWith, relKind); } }, icon('plus', 14), 'Add relationship')) : null),
        d.partners.length ? h('div', { class: 'ch-sec' }, h('div', { class: 'lbl' }, 'Shares scenes with'), h('div', { class: 'chips' }, d.partners.map(p => h('span', { class: 'pill' }, `${p.name} · ${p.scenes}`)))) : null));
  }

  /* ---------- relationship map ---------- */
  let linkFrom = '', linkKind = 'friend';
  function map() {
    const list = vm.profiles, R = 30;
    if (list.length < 1) return h('div', { class: 'empty card', 'data-key': 'mapempty' }, h('h3', {}, 'No characters yet'), h('p', {}, 'Add profiles first — the map draws everyone with a profile.'));
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'ch-map'); svg.setAttribute('viewBox', '0 0 900 600'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Character relationship map');
    const find = id => CharactersModel.find(P(), id), sel = vm.selected;
    let html = '';
    vm.rels.forEach(r => { const a = find(r.a), b = find(r.b); if (!a || !b) return; const col = CharactersModel.kindOf(r.kind)[2];
      html += `<g class="ch-edge"><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${col}"/>${r.label || true ? `<text x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 - 7}">${esc(r.label || CharactersModel.kindOf(r.kind)[1])}</text>` : ''}</g>`; });
    list.forEach(c => { const on = sel && sel.id === c.id, from = linkFrom === c.id;
      html += `<g class="ch-node${on ? ' sel' : ''}${from ? ' from' : ''}" data-id="${c.id}" transform="translate(${c.x},${c.y})">${c.img ? `<clipPath id="cp${c.id}"><circle r="${R}"/></clipPath><image href="${esc(c.img)}" x="${-R}" y="${-R}" width="${2 * R}" height="${2 * R}" clip-path="url(#cp${c.id})" preserveAspectRatio="xMidYMid slice"/>` : ''}<circle r="${R}" class="nb" style="--cc:${esc(colorOf(c))}" fill="${c.img ? 'none' : esc(colorOf(c))}"/>${c.img ? '' : `<text class="ni" dy="5">${esc(initials(c.name))}</text>`}<text class="nn" dy="${R + 16}">${esc(c.name)}</text>${c.role ? `<text class="nr" dy="${R + 30}">${esc(c.role)}</text>` : ''}</g>`; });
    svg.innerHTML = html;
    const pt = e => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
    svg.addEventListener('pointerdown', e => {
      const g = e.target.closest('.ch-node'); if (!g) return; const c = find(g.dataset.id); if (!c) return;
      e.preventDefault(); const p0 = pt(e), x0 = c.x, y0 = c.y; let moved = false; svg.setPointerCapture(e.pointerId);
      const mv = ev => { const p = pt(ev), dx = p.x - p0.x, dy = p.y - p0.y; if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return; moved = true; c.x = Math.round(Math.max(40, Math.min(860, x0 + dx))); c.y = Math.round(Math.max(40, Math.min(550, y0 + dy))); g.setAttribute('transform', `translate(${c.x},${c.y})`);
        svg.querySelectorAll('.ch-edge').forEach(x => x.remove()); vm.rels.forEach(r => { const a = find(r.a), b = find(r.b); if (!a || !b) return; const el = document.createElementNS(ns, 'g'); el.setAttribute('class', 'ch-edge'); el.innerHTML = `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${CharactersModel.kindOf(r.kind)[2]}"/>`; svg.prepend(el); }); };
      const up = () => { svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up);
        if (moved) { vm.place(c.id, c.x, c.y); vm.placed(); return; }
        if (linkFrom && linkFrom !== c.id) { const r = vm.relate(linkFrom, c.id, linkKind); linkFrom = ''; toast(r ? 'Relationship added' : 'Those two are already connected.'); vm.select(c.id); return; }
        vm.select(c.id); };
      svg.addEventListener('pointermove', mv); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    });
    const d = vm.detail;
    return h('div', { class: 'ch-mapwrap', 'data-key': 'map' },
      h('div', { class: 'card ch-mapcard' }, h('div', { class: 'toolbar ch-maptb' },
        h('span', { class: 'small muted' }, linkFrom ? 'Now click the other character' : 'Drag characters to arrange them. Select one, then Connect to draw a relationship.'), h('span', { class: 'grow' }),
        h('select', { class: 'inp', style: { width: 'auto' }, 'aria-label': 'Kind of relationship', onchange: e => { linkKind = e.target.value; } }, vm.kinds.map(([k, l]) => h('option', { value: k, selected: k === linkKind }, l))),
        h('button', { class: 'btn sm' + (linkFrom ? ' active' : ''), disabled: !sel, title: 'Draw a relationship from the selected character', onclick: () => { linkFrom = linkFrom ? '' : (sel ? sel.id : ''); draw(); } }, icon('link', 14), linkFrom ? 'Cancel' : 'Connect'),
        h('button', { class: 'btn sm', title: 'Arrange everyone in a circle', onclick: () => vm.arrange() }, icon('rotate', 14), 'Arrange'),
        h('button', { class: 'btn sm', title: 'Print the map', onclick: () => printNode(h('div', { class: 'print-doc land' }, h('h1', {}, P().title), h('div', { class: 'sub' }, 'Character relationships'), svg.cloneNode(true)), true) }, icon('print', 14), 'Print')),
        svg,
        h('div', { class: 'legend ch-legend' }, vm.kinds.map(([k, l, col]) => h('span', {}, h('i', { style: { background: col } }), l)))),
      d ? h('div', { class: 'card ch-mapside' }, h('div', { class: 'row' }, avatar(d.c, 40), h('div', {}, h('b', {}, d.c.name), h('div', { class: 'small muted' }, d.c.role || 'No role yet'))),
        d.c.want || d.c.need ? h('div', { class: 'small', style: { marginTop: '10px' } }, d.c.want ? h('div', {}, h('b', {}, 'Wants: '), d.c.want) : null, d.c.need ? h('div', {}, h('b', {}, 'Needs: '), d.c.need) : null) : null,
        h('div', { class: 'lbl', style: { marginTop: '12px' } }, 'Relationships'),
        d.rels.length ? d.rels.map(({ rel, other }) => h('div', { class: 'small ch-mrel' }, h('i', { class: 'dot', style: { '--c': CharactersModel.kindOf(rel.kind)[2] } }), h('b', {}, other.name), ' — ', rel.label || CharactersModel.kindOf(rel.kind)[1])) : h('div', { class: 'small muted' }, 'None yet.'),
        h('button', { class: 'btn sm', style: { marginTop: '12px' }, onclick: () => vm.setTab('profiles') }, icon('user', 14), 'Open profile')) : null);
  }

  /* ---------- dialogue & presence ---------- */
  function stats() {
    const ro = vm.roster.filter(r => r.speeches), n = getScenes(P()).length, max = Math.max(1, ...ro.map(r => r.words));
    if (!ro.length) return h('div', { class: 'empty card', 'data-key': 'nostats' }, h('h3', {}, 'No dialogue yet'), h('p', {}, 'Once characters speak in the script, this shows who talks most and where everyone appears.'));
    return h('div', { class: 'ch-stats', 'data-key': 'stats' },
      h('div', { class: 'card story-card' }, h('div', { class: 'lbl' }, 'Who speaks'), h('div', { class: 'ch-bars' }, ro.map(r => h('div', { class: 'ch-bar', 'data-key': r.name },
        h('button', { class: 'ch-bar-n', onclick: () => { if (r.id) { vm.select(r.id); vm.setTab('profiles'); } } }, avatar(r.profile || { name: r.name }, 22), r.name),
        h('div', { class: 'ch-bar-t' }, h('i', { style: { width: (r.words / max * 100) + '%', background: colorOf(r.profile || { name: r.name }) } })),
        h('span', { class: 'small ch-bar-v' }, `${r.words.toLocaleString()} words · ${r.speeches} speeches · ${r.share}%`))))),
      n ? h('div', { class: 'card story-card' }, h('div', { class: 'row' }, h('div', { class: 'lbl', style: { margin: 0 } }, 'Scene presence'), h('span', { class: 'grow' }), h('span', { class: 'small muted' }, 'Each square is a scene; filled where the character speaks')),
        h('div', { class: 'ch-pres', style: { '--n': n } }, h('span'), h('div', { class: 'ch-pres-row ch-pres-h' }, Array.from({ length: n }, (_, i) => h('i', { title: `Scene ${i + 1}` }, (i + 1) % 5 === 0 || i === 0 ? String(i + 1) : ''))),
          ro.map(r => [h('span', { class: 'small ch-pres-n' }, r.name), h('div', { class: 'ch-pres-row' }, Array.from({ length: n }, (_, i) => h('i', { class: r.scenes.includes(i + 1) ? 'on' : '', style: { '--cc': colorOf(r.profile || { name: r.name }) }, title: `Scene ${i + 1}` })))]))) : null);
  }

  function draw() {
    const t = vm.tab;
    morph(page, [
      h('div', { class: 'page-h', 'data-key': 'h' }, h('h2', {}, 'Characters'), h('span', { class: 'small muted' }, `${vm.profiles.length} profile${vm.profiles.length === 1 ? '' : 's'}`), h('span', { class: 'grow' }),
        h('button', { class: 'btn', onclick: () => printNode(h('div', { class: 'print-doc' }, h('h1', {}, P().title), h('div', { class: 'sub' }, 'Character profiles'), vm.roster.filter(r => r.profile).map(r => [h('h2', {}, r.name + (r.profile.role ? ` — ${r.profile.role}` : '') + (r.profile.age ? `, ${r.profile.age}` : '')), h('div', { class: 'sub' }, `${r.speeches} speeches · ${r.words} words · ${r.scenes.length} scenes`), vm.fields.filter(([k]) => r.profile[k]).map(([k, l]) => h('p', {}, h('b', {}, l + ': '), r.profile[k]))]))) }, icon('print', 15), 'Print profiles')),
      h('div', { class: 'tabs', role: 'tablist', 'data-key': 'tabs' }, tabs.map(([k, l, ic]) => h('button', { class: t === k ? 'on' : '', role: 'tab', 'aria-selected': String(t === k), onclick: () => { linkFrom = ''; vm.setTab(k); } }, icon(ic, 15), ' ', l))),
      t === 'map' ? map() : t === 'stats' ? stats() : profiles()]);
    autosizeAll(page);
  }
  return bindView(vm, draw);
};
