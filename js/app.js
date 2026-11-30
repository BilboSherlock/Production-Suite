'use strict';
/* ===================================================================
   App shell: router, dashboard, theme, shortcuts, project management
   =================================================================== */
const NAV = [
  { label: 'Project', items: [['overview', 'Overview', 'layout'], ['bible', 'Series bible', 'layers']] },
  { label: 'Write', items: [['script', 'Script', 'pen'], ['story', 'Story & treatment', 'book'], ['beats', 'Beat board', 'sticky'], ['cards', 'Corkboard', 'cards'], ['characters', 'Characters', 'network']] },
  { label: 'Prepare', items: [['breakdown', 'Breakdown', 'tag'], ['shots', 'Shot list', 'camera'], ['board', 'Storyboard', 'image'], ['lookbook', 'Lookbook', 'palette'], ['props', 'Props & wardrobe', 'shirt'], ['pitch', 'Pitch deck', 'deck']] },
  { label: 'Produce', items: [['schedule', 'Schedule', 'calendar'], ['callsheet', 'Call sheets', 'clipboard'], ['people', 'Cast, crew & casting', 'users'], ['locations', 'Locations', 'pin'], ['budget', 'Budget', 'dollar'], ['tasks', 'Tasks', 'tasks'], ['reports', 'Reports', 'chart']] },
  { label: 'Direct', items: [['stage', 'Blocking & cues', 'stage'], ['takes', 'Script supervisor', 'list']] },
];
const MODE_LABEL = HomeModel.MODE_LABEL;   // kept for older callers
const effectiveTheme = () => document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
/* theme: 'light' | 'dark' | 'auto' (follows the system) */
function setTheme(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
  try { localStorage.setItem('sb-theme', t); } catch (e) { } syncThemeColor();
  const b = $('#themeBtn'); if (b) b.replaceChildren(icon(effectiveTheme() === 'dark' ? 'sun' : 'moon'));
}
const themeChoice = () => { try { return localStorage.getItem('sb-theme') || 'auto'; } catch (e) { return 'auto'; } };
function toggleTheme() { setTheme(effectiveTheme() === 'dark' ? 'light' : 'dark'); }
function syncThemeColor() { const m = document.getElementById('themeColor'); if (m) m.content = effectiveTheme() === 'dark' ? '#15171b' : '#ffffff'; }
/* accent colour: one of ACCENTS, kept on this device (css/design.css holds each one's light and dark shades) */
const ACCENTS = [['indigo', 'Indigo', '#4f5bd5'], ['violet', 'Violet', '#7c4dff'], ['teal', 'Teal', '#0f8f86'], ['ember', 'Ember', '#d9541e'], ['rose', 'Rose', '#d6336c'], ['amber', 'Amber', '#b7791f'], ['graphite', 'Graphite', '#4b5563']];
const accentChoice = () => { try { return localStorage.getItem('sb-accent') || 'indigo'; } catch (e) { return 'indigo'; } };
function setAccent(a) { if (a === 'indigo') delete document.documentElement.dataset.accent; else document.documentElement.dataset.accent = a; try { localStorage.setItem('sb-accent', a); } catch (e) { } }
/* the side menu: 'mini' (icons only), 'wide' (names always shown, also on a tablet) or '' (by screen width) */
const railPref = () => { try { return localStorage.getItem('sb-rail') || ''; } catch (e) { return ''; } };
const railNarrow = () => { const r = $('#rail'); return r ? r.getBoundingClientRect().width < 120 : document.documentElement.dataset.rail === 'mini'; };
function setRail(v) { if (v) document.documentElement.dataset.rail = v; else delete document.documentElement.dataset.rail; try { localStorage.setItem('sb-rail', v || ''); } catch (e) { } paintRailToggle(); }
function toggleRail() { setRail(railNarrow() ? 'wide' : 'mini'); }
function paintRailToggle() {
  const b = $('#railToggle'); if (!b) return; const n = railNarrow();
  b.replaceChildren(icon(n ? 'expand' : 'collapse', 18), h('span', { class: 't' }, 'Collapse menu'));
  b.title = (n ? 'Show section names' : 'Collapse the side menu') + ` (${modKey}+\\)`;
}
addEventListener('resize', () => paintRailToggle());
function showAppearance() {
  const box = h('div', { class: 'appear' });
  const seg = (opts, val, set) => h('div', { class: 'seg' }, opts.map(([k, l, ic]) => h('button', { class: val === k ? 'on' : '', onclick: () => { set(k); draw(); } }, ic ? icon(ic, 15) : null, l)));
  const draw = () => morph(box, [
    h('div', { class: 'field' }, h('label', { class: 'lbl' }, 'Theme'), seg([['auto', 'System', 'monitor'], ['light', 'Light', 'sun'], ['dark', 'Dark', 'moon']], themeChoice(), setTheme)),
    h('div', { class: 'field' }, h('label', { class: 'lbl' }, 'Accent colour'), h('div', { class: 'accent-pick', role: 'radiogroup', 'aria-label': 'Accent colour' }, ACCENTS.map(([k, l, c]) =>
      h('button', { class: 'acc' + (accentChoice() === k ? ' on' : ''), role: 'radio', 'aria-checked': String(accentChoice() === k), title: l, style: { '--sw': c }, onclick: () => { setAccent(k); draw(); } }, h('i'), h('span', {}, l))))),
    h('div', { class: 'field' }, h('label', { class: 'lbl' }, 'Side menu'), seg([['', 'Automatic', 'wand'], ['wide', 'Show names', 'sidebar'], ['mini', 'Icons only', 'collapse']], railPref(), setRail)),
    h('p', { class: 'small muted', style: { margin: '4px 0 0' } }, 'Saved on this device. Which sections appear, and how they fold together, is under ',
      h('a', { href: '#', onclick: e => { e.preventDefault(); dlg.close(); openSettings(Store.P); } }, 'Customize sections'), '.')]);
  draw();
  const dlg = modal({ title: 'Appearance', body: box, buttons: [{ label: 'Done', primary: true }] });
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor);
const themeBtn = () => h('button', { class: 'icon-btn', id: 'themeBtn', title: 'Switch light / dark theme', 'aria-label': 'Toggle theme', onclick: toggleTheme }, icon(effectiveTheme() === 'dark' ? 'sun' : 'moon'));
/* the "Search or jump to…" button: opens the command palette */
const modKey = /Mac|iP(hone|ad|od)/.test(navigator.platform || '') ? '⌘' : 'Ctrl';
const cmdTrigger = () => h('button', { class: 'cmdk-trigger', title: `Search, jump to a section or run a command (${modKey}+K)`, 'aria-label': 'Search and commands', onclick: () => openSearch() },
  icon('search', 15), h('span', { class: 'ct' }, Store.P ? 'Search or jump to…' : 'Search projects or run a command…'), h('span', { class: 'kbd' }, modKey + ' K'));
/* the project switcher at the top of the side menu */
const MODE_ICON = { screenplay: 'film', stage: 'stage', av: 'layout', photo: 'camera', podcast: 'cue' };
function projectSwitcher(anchor) {
  const cur = Store.P, list = Object.values(Store.projects).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 8);
  menu(anchor, [{ head: 'Recent projects' },
    ...list.map(p => ({ label: p.title || 'Untitled', icon: MODE_ICON[p.mode] || 'film', on: !!cur && p.id === cur.id, hint: cur && p.id === cur.id ? 'Open' : '', onClick: () => { location.hash = `#/p/${p.id}`; } })),
    { sep: true },
    { label: 'All projects', icon: 'home', onClick: () => { location.hash = '#/'; } },
    { label: 'New project…', icon: 'plus', onClick: () => newProjectModal() },
    { label: 'Import…', icon: 'upload', onClick: () => importProjectModal() }]);
}

function showShortcuts() {
  const row = (k, d) => [h('span', {}, ...k.map((x, i) => [i ? ' + ' : '', h('span', { class: 'kbd' }, x)])), h('span', {}, d)];
  modal({ title: 'Keyboard shortcuts', body: h('div', { class: 'help-grid' },
    h('h4', {}, 'Writing'), ...row(['Enter'], 'New line (type follows the flow of the script)'), ...row(['Tab'], 'Cycle element type forward (Shift+Tab: back)'),
    ...row(['Ctrl', '1…8'], 'Set element type directly'), ...row(['Ctrl', 'Enter'], 'Insert a blank line below'), ...row(['↑ ↓ ← →'], 'Move between elements at the edges'),
    ...row(['Ctrl', 'Z'], 'Undo (works in every section)'), ...row(['Ctrl', 'Y'], 'Redo'), ...row(['Ctrl', 'F'], 'Find & replace'), ...row(['Ctrl', 'S'], 'Save now (autosave is always on)'),
    ...row(['Ctrl', 'B / I / U'], 'Bold / italic / underline the selection'), ...row(['Ctrl', 'D'], 'Dual dialogue on a Character line'), ...row(['Ctrl', 'Alt', 'M'], 'Add a note to the current line'),
    h('h4', {}, 'Auto-formatting'), ...row(['INT.  EXT.'], 'Typing these converts an Action line to a Scene Heading'), ...row(['('], 'Starting a line with ( makes a Parenthetical'),
    ...row(['…TO:'], 'A line ending in TO: becomes a Transition'), ...row(['Tab / Enter'], 'Accept a suggested character, location or time'),
    h('h4', {}, 'Navigation'), ...row([modKey, 'K'], 'Command palette: search, jump to a section, run a command'), ...row(['Alt', '1…9'], 'Jump to a section in the side menu'),
    ...row([modKey, '\\'], 'Collapse or expand the side menu'), ...row(['?'], 'Show this list'),
    h('h4', {}, 'Elsewhere'), ...row(['Esc'], 'Close dialogs and presentations'), ...row(['Space'], 'Play / pause storyboard presentation'), ...row(['← →'], 'Previous / next storyboard frame')),
    buttons: [{ label: 'Close', primary: true }] });
}

/* ---------------- router ---------------- */
/* what the shell (rail, top bar, hub tabs) shows; when it is unchanged a refresh only redraws the content */
const shellSig = (P, view) => JSON.stringify([P.id, P.title, P.mode, P.settings.region, view, P.show ? P._ep : 0, window.Collab && Collab.sess ? 1 : 0,
  buildNav(P).map(g => [g.label, g.items.map(it => [it[0], it[1], it[2], it[3] ? it[3].members.includes(view) : 0])])]);
/* scroll positions inside the content, so a redraw doesn't jump back to the top */
function scrollState(root) {
  const out = [[root, root.scrollTop, root.scrollLeft]];
  root.querySelectorAll('*').forEach(el => { if (el.scrollTop || el.scrollLeft) out.push([el.className && typeof el.className === 'string' ? el.className : el.tagName, el.scrollTop, el.scrollLeft]); });
  return out;
}
function restoreScroll(root, st) {
  const apply = () => { const used = new Set(); st.forEach(([k, t, l]) => {
    const el = k === root ? root : [...root.querySelectorAll('*')].find(x => !used.has(x) && (typeof x.className === 'string' && x.className ? x.className : x.tagName) === k);
    if (el) { used.add(el); el.scrollTop = t; el.scrollLeft = l; } }); };
  apply(); requestAnimationFrame(apply);
}
const Router = {
  cleanup: null, shell: null,
  /* redraw the current section in place: same project and menu → only the content is rebuilt, scroll kept */
  refresh() {
    const sh = Router.shell, P = Store.P;
    if (!sh || !P || P.id !== sh.pid || !document.body.contains(sh.main) || shellSig(P, sh.view) !== sh.sig) return Router.render();
    if (Router.cleanup) { try { Router.cleanup(); } catch (e) { console.error(e); } Router.cleanup = null; }
    closeMenu(); $$('.suggest, .palette').forEach(x => x.remove());
    const keep = scrollState(sh.main);
    applyTerms(P);
    const oldHub = $('#content > .hub-tabs'), hub = hubTabs(P, sh.view); if (oldHub) oldHub.replaceWith(hub || '');
    mountView(sh.main, sh.view, sh.arg);
    restoreScroll(sh.main, keep);
    if (window.Collab) Collab.decorate();
  },
  async render() {
    if (Router.cleanup) { try { Router.cleanup(); } catch (e) { console.error(e); } Router.cleanup = null; }
    closeMenu(); $$('.suggest, .palette').forEach(x => x.remove()); Router.shell = null;
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    if (window.Collab) Collab.flush();
    if (Store.P) await Store.flush();
    if (parts[0] !== 'p') Device.awake('view', false);
    if (parts[0] === 'budgets') { Store.P = null; renderBudgets(); document.title = 'Budgets — StudioBindahh'; return; }
    if (parts[0] === 'contacts') { Store.P = null; renderContacts(); document.title = 'Contacts — StudioBindahh'; return; }
    if (parts[0] === 'inventory') { Store.P = null; renderInventory(); document.title = 'Inventory — StudioBindahh'; return; }
    if (parts[0] === 'p' && Store.projects[parts[1]]) {
      Store.P = Store.projects[parts[1]]; rememberedEpisode(Store.P); applyTerms(Store.P);
      if (parts[2] === 'wardrobe') { UI.itemTab = 'wardrobe'; parts[2] = 'props'; }
      if (parts[2] === 'casting') { UI.peopleTab = 'casting'; parts[2] = 'people'; }
      if (parts[2] === 'dpr') { UI.repTab = 'dpr'; if (parts[3]) UI.dprDay = parts[3]; parts[2] = 'reports'; parts[3] = ''; }
      if (Store.P.mode === 'photo' && (parts[2] === 'script' || !parts[2] || parts[2] === 'cards')) parts[2] = 'setups';
      if (Store.P.mode === 'podcast' && !parts[2]) parts[2] = 'rundown';
      const view = Views[parts[2]] ? parts[2] : (Store.P.mode === 'photo' ? 'setups' : Store.P.mode === 'podcast' ? 'rundown' : 'script');
      renderShell(view, parts[3]);
    } else { Store.P = null; applyTerms(null); renderHome(); }
    document.title = (Store.P ? Store.P.title + ' — ' : '') + 'StudioBindahh'; Collab.setView(); Collab.decorate();
  },
};
/* navigating (including Android's back gesture) closes any open dialog or presentation first */
const closeOverlays = () => [...document.querySelectorAll('body > .overlay, body > .present')].reverse().forEach(o => o._close ? o._close() : o.remove());
addEventListener('hashchange', () => { closeOverlays(); Router.render(); });

function renderShell(view, arg) {
  const P = Store.P, app = $('#app'); app.innerHTML = ''; app.style.cssText = '';
  Device.awake('view', view === 'live');   // the on-set dashboard keeps the tablet's screen on
  try { if (P.mode !== 'photo') new StoryVM().markToday(); } catch (e) { console.warn('writing log', e); }   // the day's starting word count, for writing goals
  const histOn = view !== 'script';
  if (histOn && (!Hist.active || Hist.pid !== P.id)) Hist.reset(P);
  Hist.active = histOn; Hist.pid = P.id;
  const hUndo = ibtn('undo', 'Undo (Ctrl+Z)', () => Hist.step(-1)), hRedo = ibtn('redo', 'Redo (Ctrl+Y)', () => Hist.step(1));
  Hist.onchange = () => { hUndo.disabled = !Hist.can(-1); hRedo.disabled = !Hist.can(1); hUndo.style.opacity = hUndo.disabled ? .35 : 1; hRedo.style.opacity = hRedo.disabled ? .35 : 1; };
  const rail = h('nav', { id: 'rail', 'aria-label': 'Project sections' },
    h('button', { class: 'logo ws-switch', title: 'Switch project', 'aria-haspopup': 'menu', onclick: e => projectSwitcher(e.currentTarget) },
      h('span', { class: 'mark' }, icon('film', 17)), h('span', { class: 't' }, 'StudioBindahh'), h('span', { class: 't ws-chev' }, icon('updown', 14))));
  let navN = 0;
  buildNav(P).forEach(g => {
    rail.append(h('div', { class: 'nav-label' }, g.label));
    g.items.forEach(it => { const [k, label, ic, fi] = it, on = fi ? fi.members.includes(view) : k === view, n = ++navN;
      rail.append(h('a', { class: 'nav-a' + (on ? ' on' : ''), 'data-nav': n, 'aria-current': on ? 'page' : null, href: fi ? hubHref(P, it) : `#/p/${P.id}/${k}`,
        title: (fi ? `${label}: ${fi.members.map(m => featureLabel(P, m)).join(', ')}` : label) + (n <= 9 ? ` (Alt+${n})` : '') }, icon(ic, 18), h('span', { class: 't' }, label))); });
  });
  /* settings and the collapse toggle sit at the foot, so the sections always fit the rail */
  rail.append(h('div', { class: 'grow' }), h('div', { class: 'nav-sep' }),
    h('a', { class: 'nav-a', href: '#', title: 'Customize sections, appearance, shortcuts', onclick: e => { e.preventDefault(); menu(e.currentTarget, [
      { label: 'Customize sections…', icon: 'wand', onClick: () => openSettings(P) },
      { label: 'Appearance…', icon: 'palette', onClick: showAppearance },
      { label: 'Keyboard shortcuts', icon: 'keyboard', hint: '?', onClick: showShortcuts },
      { sep: true },
      { label: 'All projects', icon: 'home', onClick: () => { location.hash = '#/'; } },
    ]); } }, icon('gear', 18), h('span', { class: 't' }, 'Settings')),
    h('a', { class: 'nav-a', id: 'railToggle', href: '#', onclick: e => { e.preventDefault(); toggleRail(); } }));
  const title = h('input', { class: 'ptitle', value: P.title, 'aria-label': 'Project title', oninput: e => { P.title = e.target.value; Store.touch(); document.title = P.title + ' — StudioBindahh'; } });
  /* where you are: group › section (a folded hub's tabs show its other sections) */
  const grp = buildNav(P, { flat: true }).find(g => g.items.some(it => it[0] === view));
  const crumb = grp ? h('span', { class: 'crumb', 'aria-label': 'Current section' }, h('span', { class: 'cg' }, grp.label), icon('right', 12), h('b', {}, featureLabel(P, view))) : null;
  const syncBtn = h('button', { class: 'icon-btn', id: 'syncBtn', title: 'Sync', 'aria-label': 'Sync', onclick: () => Sync.panel() }, icon('cloud'), h('i', { id: 'syncDot', class: 'syncdot', style: { position: 'absolute', margin: '10px 0 0 -6px' } }));
  const top = h('header', { id: 'topbar' }, title, h('span', { class: 'pill accent' }, MODE_LABEL[P.mode] || 'Screenplay'), episodeSwitcher(P), regionChip(P), crumb, h('span', { class: 'grow' }),
    cmdTrigger(),
    histOn ? h('span', { class: 'tb-group' }, hUndo, hRedo) : null,
    h('span', { id: 'savestate', role: 'status' }, h('i'), 'All changes saved'),
    syncBtn, Collab.button(),
    h('button', { class: 'btn sm', title: 'Backup, print & clean up', 'aria-label': 'Backup', onclick: e => { const o = orphanReport(P); menu(e.currentTarget, [
      { label: 'Download this project', icon: 'download', onClick: async () => { await Store.flush(true); if (await downloadBackup(new HomeVM().backupOf(P.id, slug))) toast('Backup downloaded'); } },
      { label: 'Download ALL projects', icon: 'download', onClick: async () => { await Store.flush(true); backupAll(); } },
      { label: 'Download as plain JSON (.json)', icon: 'download', onClick: () => { download(slug(P.title) + '.studiobindahh.json', JSON.stringify(P), 'application/json'); toast('JSON downloaded'); } },
      { label: 'Print script', icon: 'print', onClick: () => printNode(scriptPrintNode(P)) },
      { sep: true },
      { label: o.total ? `Clean up unused data (${o.total} items)` : 'No unused data to clean up', icon: 'trash', onClick: async () => {
        if (!o.total) return toast('Nothing to clean up.');
        if (await confirmBox(`Remove ${o.total} item${o.total > 1 ? 's' : ''} (${o.shots} shots, ${o.tags} tags, ${o.boards} storyboard frames, ${o.days} schedule entries, ${o.notes} scene notes, ${o.props} prop links, ${o.tasks} task links) that belong to scenes no longer in the script?`, 'Remove')) { purgeOrphans(P); toast('Cleaned up'); Router.refresh(); }
      } },
    ]); } }, icon('download', 15), 'Backup'),
    themeBtn());
  Hist.onchange();
  const main = h('main', { id: 'main' });
  requestAnimationFrame(paintRailToggle);
  app.append(rail, h('div', { id: 'content' }, ...[top, hubTabs(P, view), main].filter(Boolean)));
  Sync.paint();
  Router.shell = { pid: P.id, view, arg, main, sig: shellSig(P, view) };
  mountView(main, view, arg);
}
function mountView(main, view, arg) {
  const root = h('div', { class: 'view', style: { height: '100%' } });
  main.replaceChildren(root);
  try { Router.cleanup = Views[view](root, arg) || null; }
  catch (e) { console.error(e); root.append(h('div', { class: 'page' }, h('div', { class: 'empty' }, h('h3', {}, 'Something went wrong in this view'), h('p', {}, String(e.message || e))))); }
}

/* the projects home (dashboard), new project and import: js/home.js */
async function createAVSample() {
  const p = blankProject('av', 'Ride the City — 60s Explainer'), B = (t, x) => ({ id: uid(), type: t, text: x });
  p.blocks = [B('scene', 'SEGMENT 1 — THE HOOK'), B('video', 'Drone shot rising over a misty harbour at dawn.'), B('audio', 'NARRATOR: Every morning, thousands of us make the same trip.'), B('super', 'LOWER THIRD: Maya Ortiz, daily commuter'), B('sfx', 'MUSIC: low strings in, building.'),
    B('video', 'CU of a bicycle chain turning; dew on the spokes.'), B('audio', 'MAYA (V.O.): I used to dread it.'),
    B('scene', 'SEGMENT 2 — THE CHANGE'), B('video', 'Tracking shot: Maya rides past a line of stationary cars.'), B('audio', 'NARRATOR: Then the city built something different.'), B('video', 'Wide: a protected bike lane stretches along the river.'), B('audio', 'MAYA (V.O.): Twenty minutes, door to door. No traffic.'),
    B('scene', 'SEGMENT 3 — CALL TO ACTION'), B('super', 'CityBikes.example — Start riding today'), B('audio', 'NARRATOR: Find your route.')];
  p.meta.author = 'Studio Team'; p.meta.credit = 'Prepared for Harbour City Council'; await Store.add(p); location.hash = `#/p/${p.id}/script`;
}
async function createSample(mode) {
  if (mode === 'av') return createAVSample();
  if (mode === 'photo') return createPhotoSample();
  if (mode === 'podcast') return createPodcastSample();
  const res = parseFountain(mode === 'stage' ? SAMPLE_STAGE : SAMPLE_SCREENPLAY, mode), p = blankProject(mode, res.meta.title || 'Sample');
  p.blocks = res.blocks; p.meta.author = res.meta.author || ''; p.meta.credit = res.meta.credit || 'Written by'; p.meta.draft = res.meta['draft date'] || '';
  const actors = ['Helen Okafor', 'Sam Whitfield', 'Marcus Bell', 'Priya Nair', 'Dana Ruiz'];
  [...allCharacters(p).keys()].forEach((c, i) => p.people.push({ id: uid(), type: 'cast', name: actors[i % actors.length], character: c, dept: '', role: '', phone: '', email: '', agent: '', notes: '' }));
  p.people.push({ id: uid(), type: 'crew', name: 'Jo Lindqvist', dept: mode === 'stage' ? 'Stage Management' : 'Direction', role: mode === 'stage' ? 'Stage Manager' : '1st AD', phone: '555-0101', email: '', agent: '', notes: '' },
    { id: uid(), type: 'crew', name: 'Tariq Haddad', dept: mode === 'stage' ? 'Lighting' : 'Camera', role: mode === 'stage' ? 'Lighting Designer' : 'Director of Photography', phone: '555-0102', email: '', agent: '', notes: '' });
  const sc = getScenes(p);
  if (mode === 'screenplay') {
    sc.forEach((s, i) => {
      p.shots.push(newShot(s.id, { size: 'WS', angle: 'Eye level', move: 'Static', lens: '24mm', equip: 'Tripod', desc: 'Master — establish the space and who is in it' }));
      p.shots.push(newShot(s.id, { size: i % 2 ? 'MCU' : 'CU', angle: 'Eye level', move: i % 2 ? 'Handheld' : 'Push in', lens: '50mm', equip: i % 2 ? 'Handheld rig' : 'Dolly', desc: 'Coverage on the key character reacting' }));
    });
    p.sceneMeta[sc[0].id] = { synopsis: 'Theo arrives at a failing cinema, asking for a film that nobody asks for.', dirNotes: 'Warm, nostalgic, a little eerie. Let silence do the work.' };
    p.sceneMeta[sc[1].id] = { synopsis: 'Margot reveals the reel — and that it belongs to Theo\'s grandfather.' };
    p.sceneMeta[sc[2].id] = { synopsis: 'A mysterious man watches the projection booth.' };
    sc.forEach(s => { sceneCast(p, s).forEach(c => p.tags.push({ id: uid(), sceneId: s.id, cat: 'cast', text: c })); });
    p.tags.push({ id: uid(), sceneId: sc[0].id, cat: 'props', text: 'mop' }, { id: uid(), sceneId: sc[0].id, cat: 'props', text: 'camera bag' }, { id: uid(), sceneId: sc[1].id, cat: 'props', text: 'FILM CAN' }, { id: uid(), sceneId: sc[2].id, cat: 'vehicles', text: 'SEDAN' });
    p.locations.push({ id: uid(), name: 'RIVERSIDE CINEMA', address: '14 Quay Street', contact: 'Margot K.', phone: '555-0140', permit: 'Approved', cost: '$800', notes: 'Booth is very hot — plan fan breaks.', photo: '' });
    const d1 = newDay(p, new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)); d1.sceneIds = sc.slice(0, 2).map(s => s.id);
    const d2 = newDay(p, addDays(d1.date, 1, true)); d2.sceneIds = sc.slice(2).map(s => s.id); p.days.push(d1, d2);
    [['Camera & grip', 'Camera package (2 days)', 2, 'Day', 650], ['Lighting', 'Lighting & grip truck', 2, 'Day', 480], ['Locations & travel', 'Riverside Cinema fee', 2, 'Day', 800], ['Cast', 'Lead actors', 2, 'Day', 600], ['Post-production', 'Edit & colour', 1, 'Flat', 2500]].forEach(([cat, desc, qty, unit, rate]) => p.budget.push({ id: uid(), cat, desc, qty, unit, rate }));
  } else {
    p.cues.push({ id: uid(), cue: 'LX 1', type: 'LX', sceneId: sc[0].id, at: 'Top of show', desc: 'Lights up slowly on the waiting room', note: 'Standby 30 sec before house is closed' });
    const plan = { id: uid(), name: 'Waiting room — opening', sceneId: sc[0].id, items: [], frames: [{ id: uid(), name: 'Opening picture', notes: 'Dorothy upright and still. Frank pacing a path across the carpet.', pos: {} }, { id: uid(), name: 'Frank stops', notes: 'On “It\'s been two hours.” Frank crosses downstage left.', pos: {} }], cur: 0, snap: true };
    const mk = (kind, label, color, a, b) => { const it = { id: uid(), kind, label, color }; plan.items.push(it); plan.frames[0].pos[it.id] = a; plan.frames[1].pos[it.id] = b || a; };
    [[250, 330], [450, 330], [650, 330], [850, 330]].forEach((pt, i) => mk('chair', '', '#8a8f98', { x: pt[0], y: pt[1], r: 0 }));
    mk('table', 'Coffee table', '#8a6d3b', { x: 500, y: 210, r: 0 }); mk('door', 'Street', '#8a6d3b', { x: 920, y: 500, r: 90 }); mk('door', 'Doctor', '#8a6d3b', { x: 150, y: 40, r: 0 });
    mk('actor', 'Dorothy', '#d6409f', { x: 450, y: 380, r: 0 }); mk('actor', 'Frank', '#2468d8', { x: 700, y: 260, r: 0 }, { x: 330, y: 470, r: 0 });
    p.stage.plans.push(plan);
  }
  // profile details, props, casting and tasks, so every section has something to explore
  p.people.filter(x => x.type === 'cast').forEach((x, i) => Object.assign(x, { pronouns: ['she/her', 'he/him', 'he/him', 'they/them', 'she/her'][i % 5], union: mode === 'stage' ? 'Equity' : 'SAG-AFTRA', rate: '350', rateUnit: 'Day', emName: 'Sam Doe', emRelation: 'Partner', emPhone: '555-0199', dietary: i === 0 ? 'Vegetarian' : '', docs: { contract: i < 2, eligibility: true, release: i < 1 } }));
  p.people.filter(x => x.type === 'crew').forEach(x => Object.assign(x, { rate: '450', rateUnit: 'Day', docs: { contract: true } }));
  const sc2 = getScenes(p), sid = i => (sc2[i] ? [sc2[i].id] : []);
  if (mode === 'screenplay') p.props.push(
    newProp('Reel 7 film can', { category: 'Hero prop', status: 'Acquired', source: 'Already owned', storage: 'Props truck, shelf A', qty: 2, cost: '40', desc: 'Battered 35mm steel can, label reads REEL 7 - DO NOT SCREEN. One hero, one duplicate.', sceneIds: sid(1) }),
    newProp('Mop', { category: 'Set dressing', status: 'Sourcing', source: 'Borrow', vendor: 'Riverside Cinema', sceneIds: sid(0) }),
    newProp('Camera bag', { category: 'Hand prop', status: 'Needed', source: 'Buy', cost: '85', sceneIds: sid(0) }),
    newProp('Black sedan', { category: 'Vehicle', status: 'Needed', source: 'Rent', vendor: 'City Car Hire', cost: '180', sceneIds: sid(2) }));
  else p.props.push(newProp('Four mismatched chairs', { category: 'Set dressing', qty: 4, status: 'Acquired', sceneIds: sc2.map(x => x.id) }), newProp('Stopped wall clock', { category: 'Hero prop', status: 'Prepped', desc: 'Stopped at 4:10.', sceneIds: sc2.map(x => x.id) }));
  p.casting.roles = [...allCharacters(p).keys()].slice(0, 3).map(c => { const r = newRole(c), per = p.people.find(x => x.type === 'cast' && normChar(x.character) === c); if (per) { const cd = newCandidate(); cd.name = per.name; cd.status = 'cast'; cd.rating = 5; r.candidates.push(cd); r.castId = cd.id; } return r; });
  if (mode === 'screenplay' && sc2.length > 1) {
    p.wardrobe.push(newWardrobe('Grey cardigan', { category: 'Top', characters: ['MARGOT'], look: 'Look 1 — the cinema', status: 'Acquired', source: 'Existing stock', qty: 2, size: 'M', care: 'Delicate wash; needs light ageing', sceneIds: sc2.slice(0, 2).map(x => x.id) }),
      newWardrobe('Soaked raincoat', { category: 'Outerwear', characters: ['THEO'], look: 'Look 1 — in the rain', status: 'Fitting', source: 'Buy', cost: '120', qty: 3, desc: 'Three identical coats: dry, wet and stunt.', sceneIds: sid(0) }),
      newWardrobe('Grey overcoat', { category: 'Outerwear', characters: ['MAN IN GREY COAT'], look: 'Look 1', status: 'Needed', source: 'Rent', sceneIds: sid(2) }));
    p.tags.push({ id: uid(), sceneId: sc2[0].id, cat: 'wardrobe', text: 'cardigan', who: ['MARGOT'] }, { id: uid(), sceneId: sc2[0].id, cat: 'wardrobe', text: 'raincoat', who: ['THEO'] });
  }
  const soon = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  p.tasks.push(Object.assign(newTask('Lock the main location', 'doing'), { dept: 'Production', priority: 'High', due: soon(2) }), Object.assign(newTask('Get insurance certificate', 'todo'), { dept: 'Production', due: soon(5) }), Object.assign(newTask('Source the hero prop', 'done'), { dept: 'Art' }), Object.assign(newTask('Cast the supporting roles', 'todo'), { dept: 'Direction', due: soon(-1) }));
  linkLegacyTags(p);
  await Store.add(p); location.hash = `#/p/${p.id}/script`;
}
/* Ctrl+K: the command palette (search, jump, run) — in a project and on the home screen;
   Ctrl+\: collapse the side menu; Alt+1…9: its sections; ?: the shortcuts */
const typingIn = t => !!(t && t.closest && t.closest('input,textarea,select,[contenteditable]'));
document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey, k = (e.key || '').toLowerCase(), open = !!document.querySelector('.overlay');
  if (mod && k === 'k' && !open) { e.preventDefault(); openSearch(); return; }
  if (mod && (e.key === '\\' || e.code === 'Backslash') && Store.P) { e.preventDefault(); toggleRail(); return; }
  if (e.altKey && !mod && /^Digit[1-9]$/.test(e.code) && Store.P && !open) { const a = $(`#rail .nav-a[data-nav="${e.code.slice(5)}"]`); if (a) { e.preventDefault(); location.hash = a.getAttribute('href'); } return; }
  if (e.key === '?' && !mod && !e.altKey && !typingIn(e.target) && !open) { e.preventDefault(); showShortcuts(); }
});
/* Ctrl+Z / Ctrl+Y outside the script editor */
document.addEventListener('keydown', e => {
  if (!Hist.active || !(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return;
  if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
  if (document.querySelector('.overlay')) return;
  e.preventDefault(); Hist.step(k === 'y' || e.shiftKey ? 1 : -1);
});

/* ---------------- boot ---------------- */
addEventListener('pagehide', () => Store.flush(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Store.flush(true); });
(async function boot() {
  await Store.init(); await Contacts.load(); await Inventory.load(); await loadPrefs(); applyTerms(null); Device.init(); if (typeof Native === 'object') Native.autoCheck();
  Router.render();
  Sync.init();
})();
