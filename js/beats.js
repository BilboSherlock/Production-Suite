'use strict';
/* ===================================================================
   Beat board — VIEW. A free-form canvas of story beats: drag cards
   anywhere, draw arrows between them, pan (drag the background, or
   scroll) and zoom (Ctrl+scroll, or the buttons), start from a beat-
   sheet template, and send beats to the script as scenes.
   Rules: js/models/beats.model.js; screen state and commands:
   js/viewmodels/beats.vm.js.
   =================================================================== */

Views.beats = function (root) {
  const vm = new BeatsVM(), P = () => vm.P, W = BeatsModel.W, H = BeatsModel.H;
  vm.prune();
  root.parentElement.classList.add('noscroll');
  const svgNS = 'http://www.w3.org/2000/svg';
  const links = document.createElementNS(svgNS, 'svg'); links.setAttribute('class', 'bb-links');
  links.innerHTML = '<defs><marker id="bbArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs><g class="bb-lg"></g>';
  const cards = h('div', { class: 'bb-cards' });
  const world = h('div', { class: 'bb-world' }, links, cards);
  const canvas = h('div', { class: 'bb-canvas', tabindex: 0, 'aria-label': 'Beat board canvas' }, world);
  const side = h('aside', { class: 'bb-side' });
  const tmplSel = h('select', { class: 'inp', style: { width: 'auto' }, title: 'Lay out a beat sheet as starter cards', onchange: e => { const k = e.target.value; e.target.value = ''; if (!k) return; const n = vm.template(k).length; toast(`${n} beats added from ${CardsModel.STRUCTURES[k].label}`); requestAnimationFrame(fit); } });
  const zoomLbl = h('span', { class: 'small muted bb-z' });
  const hint = h('span', { class: 'small muted bb-hint' });
  root.append(h('div', { class: 'bb' },
    h('div', { class: 'toolbar' }, h('button', { class: 'btn primary', onclick: () => { const b = vm.add(); centerOn(b); focusTitle(); } }, icon('plus', 15), 'Add beat'), tmplSel,
      h('button', { class: 'btn', title: 'Snap the beats into tidy rows, keeping their order', onclick: () => { vm.tidy(); requestAnimationFrame(fit); } }, icon('grid', 15), 'Tidy'),
      h('button', { class: 'btn', title: 'Every beat not yet in the script becomes a scene, in reading order', onclick: async () => { const n = vm.items.filter(b => !b.sceneId).length; if (!n) return toast('Every beat is already in the script.'); if (await confirmBox(`Add ${n} scene${n === 1 ? '' : 's'} to the end of the script, one per beat (left to right, top to bottom)? Each beat’s notes become its scene synopsis.`, 'Add scenes', 'Send beats to the script')) toast(`${vm.allToScenes()} scenes added to the script`); } }, icon('pen', 15), 'Send all to script'),
      h('span', { class: 'grow' }), hint,
      ibtn('zoomout', 'Zoom out', () => zoomBy(1 / 1.2)), zoomLbl, ibtn('zoomin', 'Zoom in', () => zoomBy(1.2)), ibtn('focus', 'Fit the board on screen', () => fit())),
    h('div', { class: 'bb-body' }, canvas, side)));

  /* ---------- pan & zoom ---------- */
  const apply = () => { const v = vm.view; world.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`; zoomLbl.textContent = Math.round(v.z * 100) + '%'; canvas.style.backgroundPosition = `${v.x}px ${v.y}px`; canvas.style.backgroundSize = `${24 * v.z}px ${24 * v.z}px`; };
  const toWorld = (cx, cy) => { const r = canvas.getBoundingClientRect(), v = vm.view; return { x: (cx - r.left - v.x) / v.z, y: (cy - r.top - v.y) / v.z }; };
  function zoomBy(f, cx, cy) { const r = canvas.getBoundingClientRect(), v = vm.view; cx = cx ?? r.left + r.width / 2; cy = cy ?? r.top + r.height / 2; const z = Math.max(.3, Math.min(2, v.z * f)), k = z / v.z; vm.setView(cx - r.left - (cx - r.left - v.x) * k, cy - r.top - (cy - r.top - v.y) * k, z); apply(); }
  function fit() {
    const r = canvas.getBoundingClientRect(); if (!r.width) return; if (!vm.items.length) { vm.setView(40, 40, 1); return apply(); }
    const b = BeatsModel.bounds(P()), z = Math.max(.3, Math.min(1, (r.width - 80) / b.w, (r.height - 80) / b.h));
    vm.setView((r.width - b.w * z) / 2 - b.x * z, (r.height - b.h * z) / 2 - b.y * z, z); apply();
  }
  function centerOn(b) { const r = canvas.getBoundingClientRect(), v = vm.view; if (!b) return; const sx = b.x * v.z + v.x, sy = b.y * v.z + v.y; if (sx < 0 || sy < 0 || sx + W * v.z > r.width || sy + H * v.z > r.height) { vm.setView(r.width / 2 - (b.x + W / 2) * v.z, r.height / 2 - (b.y + H / 2) * v.z, v.z); apply(); } }
  const focusTitle = () => setTimeout(() => { const t = $('.bb-side .bb-title', root); if (t) { t.focus(); t.select(); } }, 30);
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX, e.clientY); else { const v = vm.view; vm.setView(v.x - e.deltaX, v.y - e.deltaY, v.z); apply(); } }, { passive: false });
  /* drag the background to pan; a click on it (no drag) clears the selection; a double-click adds a beat there */
  canvas.addEventListener('pointerdown', e => {
    if (e.target.closest('.bb-card') || e.button !== 0) return;
    const v0 = vm.view, x0 = e.clientX, y0 = e.clientY; let moved = false; canvas.setPointerCapture(e.pointerId); canvas.classList.add('panning');
    const mv = ev => { if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) > 3) moved = true; vm.setView(v0.x + ev.clientX - x0, v0.y + ev.clientY - y0, v0.z); apply(); };
    const up = () => { canvas.removeEventListener('pointermove', mv); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); canvas.classList.remove('panning'); if (!moved) { vm.cancelLink(); vm.select(''); } };
    canvas.addEventListener('pointermove', mv); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  });
  canvas.addEventListener('dblclick', e => { if (e.target.closest('.bb-card')) return; const p = toWorld(e.clientX, e.clientY); vm.add(p.x - W / 2, p.y - H / 2); focusTitle(); });
  canvas.addEventListener('keydown', e => {
    if (e.target !== canvas) return; const b = vm.selected;
    if (e.key === 'Escape') { vm.cancelLink(); vm.select(''); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && b) { e.preventDefault(); vm.remove(b.id); }
    else if (e.key === 'Enter' && b) { e.preventDefault(); focusTitle(); }
    else if (b && e.key.startsWith('Arrow')) { e.preventDefault(); const d = e.shiftKey ? 40 : 8; vm.move(b.id, b.x + (e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0), b.y + (e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0)); vm.moved(); }
  });

  /* ---------- a card: click to select, drag to move ---------- */
  function cardEl(b, info) {
    const sc = b.sceneId && info.get(b.sceneId);
    /* handlers go through h()'s props, so a redraw that reuses this element hands it the new ones */
    const down = e => {
      if (e.button !== 0) return; e.stopPropagation(); canvas.focus({ preventScroll: true });
      const el = e.currentTarget, x0 = e.clientX, y0 = e.clientY, bx = b.x, by = b.y, z = vm.view.z; let moved = false; el.setPointerCapture(e.pointerId);
      const mv = ev => { const dx = (ev.clientX - x0) / z, dy = (ev.clientY - y0) / z; if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return; moved = true; el.classList.add('dragging-b'); b.x = Math.round(bx + dx); b.y = Math.round(by + dy); el.style.left = b.x + 'px'; el.style.top = b.y + 'px'; drawLinks(); };
      const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.classList.remove('dragging-b');
        if (moved) { vm.move(b.id, b.x, b.y); vm.moved(); } else { const r = vm.select(b.id); if (r === 'linked') toast('Arrow added'); else if (r === 'exists') toast('Those beats are already connected.'); } };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    };
    return h('div', { class: 'bb-card' + (b.id === vm.ui.sel ? ' sel' : '') + (vm.linkFrom === b.id ? ' from' : ''), 'data-key': b.id, 'data-id': b.id, style: { left: b.x + 'px', top: b.y + 'px', '--bc': b.color || 'var(--border-strong)' },
      onpointerdown: down, ondblclick: e => { e.stopPropagation(); vm.select(b.id); focusTitle(); } },
      h('div', { class: 'bb-t' }, b.title || h('span', { class: 'muted' }, 'Untitled beat')),
      b.text ? h('div', { class: 'bb-x' }, b.text) : null,
      sc ? h('div', { class: 'bb-sc', title: sc.label }, icon('pen', 12), `Scene ${sc.num}`) : null);
  }
  /* the arrows: from edge to edge of the two cards, with the label at the middle */
  function edge(a, b) { const ax = a.x + W / 2, ay = a.y + H / 2, bx = b.x + W / 2, by = b.y + H / 2, dx = bx - ax, dy = by - ay; const t = Math.min(dx ? (W / 2 + 6) / Math.abs(dx) : Infinity, dy ? (H / 2 + 6) / Math.abs(dy) : Infinity); return [ax + dx * t, ay + dy * t]; }
  function drawLinks() {
    const g = links.querySelector('.bb-lg'), find = id => BeatsModel.find(P(), id); let out = '';
    vm.links.forEach(l => { const a = find(l.a), b = find(l.b); if (!a || !b) return; const [x1, y1] = edge(a, b), [x2, y2] = edge(b, a);
      out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" marker-end="url(#bbArrow)"/>`;
      if (l.label) out += `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 6}">${esc(l.label)}</text>`; });
    g.innerHTML = out;
  }

  /* ---------- the inspector ---------- */
  function inspector() {
    const b = vm.selected;
    if (!b) return h('div', { class: 'bb-empty', 'data-key': 'none' }, h('div', { class: 'lbl' }, 'Beat board'),
      h('p', { class: 'small muted' }, 'Lay out the story before you write it: one card per beat — a moment, a turn, a reveal. Arrange them freely, draw arrows from cause to effect, then send them to the script as scenes.'),
      h('ul', { class: 'small muted bb-tips' }, h('li', {}, 'Double-click the board to add a beat there'), h('li', {}, 'Drag the background to pan · Ctrl+scroll to zoom'), h('li', {}, 'Select a beat, then Connect and click another to draw an arrow'), h('li', {}, 'Arrow keys nudge the selected beat · Delete removes it')),
      vm.items.length ? null : h('div', { class: 'col', style: { gap: '6px', marginTop: '10px' } }, h('div', { class: 'lbl' }, 'Start from a beat sheet'), Object.entries(vm.structures).map(([k, s]) => h('button', { class: 'btn sm', onclick: () => { vm.template(k); requestAnimationFrame(fit); } }, icon('sticky', 14), s.label))));
    const info = b.sceneId && vm.sceneInfo.get(b.sceneId), out = vm.links.filter(l => l.a === b.id || l.b === b.id), nameOf = id => { const x = BeatsModel.find(P(), id); return x ? (x.title || 'Untitled beat') : '?'; };
    return h('div', { class: 'bb-insp', 'data-key': 'b' + b.id },
      h('label', { class: 'lbl' }, 'Beat'),
      h('input', { class: 'inp bb-title', value: b.title, placeholder: 'What happens', 'aria-label': 'Beat title', oninput: e => { vm.update(b.id, { title: e.target.value }); const c = $(`.bb-card[data-id="${b.id}"] .bb-t`, cards); if (c) c.textContent = e.target.value || 'Untitled beat'; }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); $('.bb-side textarea', root).focus(); } } }),
      h('textarea', { class: 'inp auto', rows: 4, placeholder: 'Notes: what changes, who wants what, what it sets up… (becomes the scene synopsis)', value: b.text, oninput: e => { vm.update(b.id, { text: e.target.value }); autosize(e.target); } }),
      h('div', { class: 'swatches', style: { margin: '10px 0' } }, vm.colors.map(c => h('button', { class: c === (b.color || '') ? 'on' : '', style: { background: c || 'var(--surface2)' }, title: c ? 'Colour' : 'No colour', 'aria-label': 'colour', onclick: () => vm.update(b.id, { color: c }, false) }))),
      h('div', { class: 'row wrap', style: { gap: '6px' } },
        h('button', { class: 'btn sm' + (vm.linkFrom === b.id ? ' active' : ''), onclick: () => vm.linkFrom === b.id ? vm.cancelLink() : vm.startLink(b.id) }, icon('right', 14), vm.linkFrom === b.id ? 'Click a beat…' : 'Connect'),
        h('button', { class: 'btn sm', onclick: () => vm.duplicate(b.id) }, icon('copy', 14), 'Duplicate'),
        h('button', { class: 'btn sm danger', onclick: () => vm.remove(b.id) }, icon('trash', 14), 'Delete')),
      h('div', { class: 'bb-sec' }, h('div', { class: 'lbl' }, 'In the script'),
        info ? h('div', { class: 'row wrap', style: { gap: '6px' } }, h('span', { class: 'small' }, `Scene ${info.num} · ${info.label}`), h('button', { class: 'btn sm', onclick: () => { UI.scene = b.sceneId; location.hash = `#/p/${P().id}/script`; } }, icon('pen', 14), 'Open'))
          : h('button', { class: 'btn sm', onclick: () => { vm.toScene(b.id); toast('Added to the end of the script as a scene'); } }, icon('plus', 14), 'Send to script as a scene')),
      out.length ? h('div', { class: 'bb-sec' }, h('div', { class: 'lbl' }, 'Arrows'), out.map(l => h('div', { class: 'bb-link', 'data-key': l.id },
        h('span', { class: 'small' }, l.a === b.id ? '→ ' : '← ', h('b', {}, nameOf(l.a === b.id ? l.b : l.a))),
        h('input', { class: 'inp', value: l.label, placeholder: 'label (so, but, therefore…)', onchange: e => vm.setLinkLabel(l.id, e.target.value) }),
        ibtn('x', 'Remove arrow', () => vm.unlink(l.id))))) : null);
  }

  function draw() {
    const info = vm.sceneInfo;
    morph(tmplSel, [h('option', { value: '' }, 'Beat sheet template…'), ...Object.entries(vm.structures).map(([k, s]) => h('option', { value: k }, s.label))]);
    hint.textContent = vm.linkFrom ? 'Click the beat the arrow points to (Esc to cancel)' : `${vm.items.length} beat${vm.items.length === 1 ? '' : 's'} · ${vm.items.filter(b => b.sceneId).length} in the script`;
    canvas.classList.toggle('linking', !!vm.linkFrom);
    morph(cards, vm.items.map(b => cardEl(b, info)));
    drawLinks();
    morph(side, [inspector()]);
    autosizeAll(side);
  }
  const off = bindView(vm, draw);
  apply(); requestAnimationFrame(() => { const v = vm.view; if (v.x === 0 && v.y === 0 && v.z === 1) fit(); });
  return () => { off(); root.parentElement.classList.remove('noscroll'); };
};
