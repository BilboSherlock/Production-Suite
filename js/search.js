'use strict';
/* ===================================================================
   Ctrl+K — the command palette: find and jump to anything in the
   project, open another project, or run a command.
   VIEW. Rules: js/models/search.model.js; screen state and commands:
   js/viewmodels/search.vm.js. The commands themselves are listed here
   (paletteCommands) so new features can add theirs in one place.
   =================================================================== */
/* open a section of the open project (redraws it when it is already open) */
function goto(view) { const hash = `#/p/${Store.P.id}/${view}`; if (location.hash === hash) Router.refresh(); else location.hash = hash; }

/** the palette's commands → [{ title, ic, run, keys?: extra words to match, hint?: shortcut }] (P: the open project, or null on the home screen) */
function paletteCommands(P) {
  const dark = effectiveTheme() === 'dark', cmds = [];
  const add = (title, ic, run, keys = '', hint = '') => cmds.push({ title, ic, run, keys, hint });
  if (P) {
    add('All projects', 'home', () => { location.hash = '#/'; }, 'home dashboard switch');
    add('Backup: download this project', 'download', async () => { await Store.flush(true); if (await downloadBackup(new HomeVM().backupOf(P.id, slug))) toast('Backup downloaded'); }, 'save export file');
    add('Print script', 'print', () => printNode(scriptPrintNode(P)), 'pdf');
    add('Customize sections…', 'wand', () => openSettings(P), 'tabs menu features fold settings');
    add(railNarrow() ? 'Expand the side menu' : 'Collapse the side menu', railNarrow() ? 'expand' : 'collapse', toggleRail, 'sidebar rail', modKey + ' \\');
    add('Live collaboration…', 'users', () => Collab.panel(), 'share session invite');
    add(OBS.ready ? 'OBS Studio: connection settings…' : 'Connect to OBS Studio…', 'broadcast', () => ObsDesk.settings(), 'obs websocket stream record broadcast');
    if (OBS.ready) {
      add(OBS.S.rec.active ? 'OBS: stop recording' : 'OBS: start recording', 'broadcast', () => OBS.S.rec.active ? OBS.stopRecord() : OBS.startRecord(), 'obs record');
      OBS.S.scenes.forEach(n => add(`OBS scene: ${n}`, 'monitor', () => OBS.setScene(n), 'obs switch scene'));
    }
  } else {
    add('New project…', 'plus', () => newProjectModal(), 'create');
    add('Import a file…', 'upload', () => importProjectModal(), 'open fountain fdx pdf backup');
    [['screenplay', 'film'], ['stage', 'stage'], ['av', 'layout'], ['photo', 'camera'], ['podcast', 'cue']].forEach(([m, ic]) =>
      add(`Try a sample ${m === 'av' ? 'AV script' : HomeModel.modeLabel(m).toLowerCase()}`, ic, () => createSample(m), 'example demo'));
    add('Budgets', 'dollar', () => { location.hash = '#/budgets'; }, 'money finance');
    add('Contacts', 'users', () => { location.hash = '#/contacts'; }, 'people address book');
    add('Inventory', 'box', () => { location.hash = '#/inventory'; }, 'gear assets kit');
    add('OBS remote', 'broadcast', () => { location.hash = '#/obs'; }, 'obs studio record stream scenes control tablet wifi');
    add('Back up all projects', 'download', backupAll, 'export save');
    add('Join a live session…', 'users', () => Collab.sess ? Collab.livePanel() : Collab.joinModal(), 'collaborate share');
    add('Customize sections…', 'wand', () => openSettings(null), 'tabs menu features settings');
  }
  add('Sync…', 'cloud', () => Sync.panel(), 'google drive folder cloud');
  add(dark ? 'Switch to light theme' : 'Switch to dark theme', dark ? 'sun' : 'moon', toggleTheme, 'theme appearance mode dark light night day');
  add('Appearance…', 'palette', showAppearance, 'theme accent colour color sidebar dark light');
  add('Keyboard shortcuts', 'keyboard', showShortcuts, 'help keys', '?');
  return cmds;
}

/* how well some text matches what was typed: 0 = not at all; whole words and prefixes beat scattered letters */
function paletteScore(text, q) {
  if (!q) return 1;
  const t = text.toLowerCase();
  if (t.startsWith(q)) return 4;
  if (t.split(/[\s/&–-]+/).some(w => w.startsWith(q))) return 3;
  if (t.includes(q)) return 2;
  let i = 0; for (const ch of t) if (ch === q[i]) i++;
  return i === q.length && q.length > 1 ? 1 : 0;
}

function openSearch() {
  if ($('.cmdk')) return;
  const P = Store.P, vm = P ? new SearchVM() : null, cmds = paletteCommands(P);
  const projects = P ? [] : new HomeVM().cards;
  let q = '', sel = 0, rows = [];
  const list = h('div', { class: 'sr-list cmdk-list', role: 'listbox', id: 'cmdkList' });
  const input = h('input', { class: 'cmdk-in', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'cmdkList', autocomplete: 'off', spellcheck: 'false',
    placeholder: P ? 'Search scenes, people, props, tasks… or type a command' : 'Search projects or type a command', 'aria-label': 'Search and commands',
    oninput: e => { q = e.target.value; sel = 0; if (vm) vm.setQuery(q); draw(); } });
  function build() {
    const ql = q.toLowerCase().trim(), groups = [];
    const found = vm ? vm.results.map((r, n) => ({ title: r.title, sub: r.sub, ic: r.ic, kind: r.kind, idx: n }))
      : projects.map(c => ({ c, s: paletteScore(c.title, ql) })).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, ql ? 8 : 6)
        .map(({ c }) => ({ title: c.title, sub: c.stats, ic: MODE_ICON[c.mode] || 'film', kind: c.modeLabel, run: () => { location.hash = `#/p/${c.id}`; } }));
    const acts = cmds.map(c => ({ c, s: Math.max(paletteScore(c.title, ql), ql ? paletteScore(c.keys, ql) - 1 : 0) })).filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s).map(({ c }) => ({ title: c.title, ic: c.ic, kind: 'Command', hint: c.hint, run: c.run }));
    const label = vm ? (ql ? 'In this project' : 'Jump to') : (ql ? 'Projects' : 'Recent projects');
    /* a command that starts with what was typed goes first; otherwise results lead */
    const cmdFirst = ql && acts.length && paletteScore(acts[0].title, ql) >= 4;
    const R = [label, found], C = ['Commands', ql ? acts.slice(0, 8) : acts];
    (cmdFirst ? [C, R] : [R, C]).forEach(g => { if (g[1].length) groups.push(g); });
    return groups;
  }
  function pick(r) {
    if (!r) return;
    if (r.idx != null) { const view = vm.go(r.idx); if (view == null) return; dlg.close(); goto(view); return; }
    dlg.close(); setTimeout(() => r.run(), 0);
  }
  function draw() {
    const groups = build(); rows = groups.flatMap(g => g[1]); if (sel >= rows.length) sel = Math.max(0, rows.length - 1);
    let n = 0;
    morph(list, rows.length ? groups.map(([gl, items]) => [h('div', { class: 'cmdk-h' }, gl), ...items.map(r => { const k = n++;
      return h('div', { class: 'sr-row' + (k === sel ? ' on' : ''), role: 'option', id: 'cmdk-' + k, 'aria-selected': String(k === sel), onmousemove: () => { if (sel !== k) { sel = k; draw(); } }, onclick: () => pick(rows[k]) },
        h('span', { class: 'sr-ic' }, icon(r.ic, 16)), h('div', { class: 'sr-t' }, h('b', {}, r.title), r.sub ? h('span', { class: 'small muted' }, r.sub) : null),
        r.hint ? h('span', { class: 'kbd' }, r.hint) : h('span', { class: 'sr-k' }, r.kind)); })]).flat()
      : h('div', { class: 'cmdk-empty' }, icon('search', 22), h('div', {}, `Nothing matches “${q}”.`), h('span', { class: 'small muted' }, P ? 'Try a scene number, a character, a prop, or a section name.' : 'Try a project title, or “new”, “import”, “sample”.')));
    input.setAttribute('aria-activedescendant', rows.length ? 'cmdk-' + sel : '');
    const el = $('#cmdk-' + sel, list); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = rows.length ? (sel + 1) % rows.length : 0; draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = rows.length ? (sel - 1 + rows.length) % rows.length : 0; draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(rows[sel]); }
  });
  const foot = h('div', { class: 'cmdk-foot' }, h('span', {}, h('span', { class: 'kbd' }, '↑'), h('span', { class: 'kbd' }, '↓'), ' to move'), h('span', {}, h('span', { class: 'kbd' }, 'Enter'), ' to open'), h('span', {}, h('span', { class: 'kbd' }, 'Esc'), ' to close'));
  const dlg = modal({ title: 'Search and commands', body: h('div', { class: 'searchbox' }, h('div', { class: 'cmdk-bar' }, icon('search', 18), input), list, foot), buttons: [] });
  dlg.box.classList.add('cmdk');
  draw();
  input.focus(); setTimeout(() => { if (document.activeElement !== input) input.focus(); }, 30);
}
