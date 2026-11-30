'use strict';
/* ===================================================================
   Projects home — the dashboard of every project, new project and
   import. VIEW. Rules: js/models/home.model.js; commands:
   js/viewmodels/home.vm.js. (The sample projects are built in js/app.js.)
   =================================================================== */

/* the home screen's filter, format and sort; kept while the app is open */
const HomeUI = { q: '', mode: '', sort: 'recent' };
const SAMPLES = [
  ['screenplay', 'film', 'Screenplay', 'Film & TV, with breakdown, shots and a schedule'],
  ['stage', 'stage', 'Stage play', 'Acts, blocking diagrams and a cue sheet'],
  ['av', 'layout', 'AV script', 'Two-column video / audio explainer'],
  ['photo', 'camera', 'Photo shoot', 'Brief, setups, run of show and gear'],
  ['podcast', 'cue', 'Podcast', 'Episode rundown, guests and sponsor reads'],
];

function renderHome() {
  const app = $('#app'); app.innerHTML = ''; app.style.display = 'block'; app.style.overflow = 'auto';
  const vm = new HomeVM();
  const open = id => { location.hash = `#/p/${id}`; };
  const cardMenu = (e, c) => { e.stopPropagation(); menu(e.currentTarget, [
    { label: 'Open', icon: 'right', onClick: () => open(c.id) },
    { label: 'Duplicate', icon: 'copy', onClick: async () => { await vm.duplicate(c.id); toast('Project duplicated'); } },
    { label: 'Download backup', icon: 'download', onClick: async () => { if (await downloadBackup(vm.backupOf(c.id, slug))) toast('Backup downloaded'); } },
    { sep: true },
    { label: 'Delete…', icon: 'trash', danger: true, onClick: async () => { const p = vm.project(c.id); if (p && await confirmBox(`Delete “${p.title}” and everything in it? This can't be undone — consider downloading a backup first.`)) { await vm.remove(c.id); toast('Project deleted'); } } }]); };
  const projectCard = c => h('div', { class: 'card pcard ' + c.mode, 'data-key': c.id, tabindex: 0, role: 'link', 'aria-label': `Open ${c.title}`, onclick: () => open(c.id), onkeydown: e => { if (e.key === 'Enter' && e.target === e.currentTarget) open(c.id); } },
    h('div', { class: 'cover' }, h('span', { class: 'cv-ic' }, icon(MODE_ICON[c.mode] || 'film', 18)), h('span', { class: 'cv-t' }, c.title)),
    h('div', { class: 'body' },
      h('div', { class: 'row pc-meta' }, h('span', { class: 'pill fmt' }, c.modeLabel), c.series ? h('span', { class: 'pill' }, c.series) : null, h('span', { class: 'grow' }),
        h('button', { class: 'icon-btn', title: 'Project actions', 'aria-label': `Actions for ${c.title}`, onclick: e => cardMenu(e, c) }, icon('more', 16))),
      h('div', { class: 'small pc-stats' }, c.stats),
      h('div', { class: 'small muted pc-ed' }, icon('clock', 13), c.edited)));
  const draw = () => {
    const all = vm.cards, ql = HomeUI.q.toLowerCase().trim(), modes = [...new Set(all.map(c => c.mode))];
    if (HomeUI.mode && !modes.includes(HomeUI.mode)) HomeUI.mode = '';
    let cards = all.filter(c => (!HomeUI.mode || c.mode === HomeUI.mode) && (!ql || (c.title + ' ' + (c.series || '') + ' ' + c.edited).toLowerCase().includes(ql)));
    if (HomeUI.sort === 'az') cards = [...cards].sort((a, b) => a.title.localeCompare(b.title));
    const hr = new Date().getHours(), hello = hr < 5 ? 'Working late' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const navLink = (href, ic, label, on) => h('a', { class: 'hn' + (on ? ' on' : ''), href }, icon(ic, 16), h('span', {}, label));
    morph(app, [
      !Store.persist ? h('div', { class: 'banner warn' }, icon('alert', 16), 'Your browser is blocking local storage, so projects will be lost when you close this tab. Use the Backup button to save your work.') : null,
      h('header', { class: 'home-top' },
        h('span', { class: 'logo' }, h('span', { class: 'mark' }, icon('film', 17)), h('span', {}, 'StudioBindahh')),
        h('nav', { class: 'home-nav', 'aria-label': 'Workspace' }, navLink('#/', 'grid', 'Projects', true), navLink('#/budgets', 'dollar', 'Budgets'),
          navLink('#/contacts', 'users', `Contacts${vm.contactCount ? ' · ' + vm.contactCount : ''}`), navLink('#/inventory', 'box', 'Inventory'), navLink('#/obs', 'broadcast', 'OBS remote')),
        h('span', { class: 'grow' }), cmdTrigger(),
        h('button', { class: 'icon-btn', id: 'syncBtn', title: 'Sync', 'aria-label': 'Sync', onclick: () => Sync.panel() }, icon('cloud'), h('i', { id: 'syncDot', class: 'syncdot' })),
        h('button', { class: 'btn sm collab-btn' + (Collab.sess ? ' live' : ''), onclick: () => Collab.sess ? Collab.livePanel() : Collab.joinModal() }, icon('users', 15), Collab.sess ? 'Live session' : 'Join a session'),
        h('button', { class: 'icon-btn', title: 'Settings', 'aria-label': 'Settings', onclick: e => menu(e.currentTarget, [
          { label: 'Customize sections…', icon: 'wand', onClick: () => openSettings(null) },
          { label: 'Appearance…', icon: 'palette', onClick: showAppearance },
          { label: 'Keyboard shortcuts', icon: 'keyboard', hint: '?', onClick: showShortcuts },
          { sep: true },
          { label: 'Back up all projects', icon: 'download', onClick: backupAll }]) }, icon('gear')),
        themeBtn()),
      location.protocol !== 'file:' ? null : h('div', { class: 'banner' }, icon('alert', 16), h('span', {}, h('b', {}, 'Heads up: '), 'you opened this from a file. Browsers keep file-based projects separate from the localhost version (Start StudioBindahh.bat). Always open it the same way — or use “Back up all” and Import to move projects between the two.')),
      h('div', { class: 'home-body' },
        h('section', { class: 'hero' },
          h('div', { class: 'hero-t' }, h('span', { class: 'eyebrow' }, all.length ? `${hello} · ${HomeModel.plural(all.length, 'project')}` : hello),
            h('h1', {}, 'Write it. Plan it. Direct it.'),
            h('p', {}, 'One workspace for screenplays, stage plays, AV scripts, podcasts and photo shoots — from the first draft through breakdown, scheduling, call sheets and the shoot itself. Saved privately on this device.')),
          h('div', { class: 'hero-a' }, h('button', { class: 'btn primary lg', onclick: () => newProjectModal(vm) }, icon('plus', 17), 'New project'),
            h('button', { class: 'btn lg', onclick: () => importProjectModal(vm) }, icon('upload', 17), 'Import a file'))),
        all.length ? h('section', { class: 'home-sec' },
          h('div', { class: 'sec-h' }, h('h2', {}, 'Projects'),
            h('div', { class: 'home-filter' }, icon('search', 15), h('input', { class: 'inp', type: 'search', placeholder: 'Filter projects', 'aria-label': 'Filter projects', value: HomeUI.q, oninput: e => { HomeUI.q = e.target.value; draw(); } })),
            modes.length > 1 ? h('div', { class: 'seg fmt-seg', role: 'group', 'aria-label': 'Format' }, [['', 'All'], ...modes.map(m => [m, HomeModel.modeLabel(m)])].map(([k, l]) => h('button', { class: HomeUI.mode === k ? 'on' : '', onclick: () => { HomeUI.mode = k; draw(); } }, l))) : null,
            h('span', { class: 'grow' }),
            h('div', { class: 'seg', role: 'group', 'aria-label': 'Sort' }, [['recent', 'Recent'], ['az', 'A–Z']].map(([k, l]) => h('button', { class: HomeUI.sort === k ? 'on' : '', onclick: () => { HomeUI.sort = k; draw(); } }, l)))),
          h('div', { class: 'projects' }, cards.length ? null : h('div', { class: 'empty', style: { gridColumn: '1 / -1' } }, h('h3', {}, 'No projects match'), h('p', {}, 'Clear the filter to see every project.')),
            ...cards.map(projectCard), !ql && !HomeUI.mode ? h('button', { class: 'card pcard newcard', onclick: () => newProjectModal(vm) }, icon('plus', 22), h('span', {}, 'New project')) : null)) : null,
        h('section', { class: 'home-sec' },
          h('div', { class: 'sec-h' }, h('h2', {}, all.length ? 'Start from a sample' : 'Explore with a sample project'), h('span', { class: 'small muted' }, 'Fully filled in, so every section has something to try.')),
          h('div', { class: 'samples' }, SAMPLES.map(([m, ic, t, d]) => h('button', { class: 'sample ' + m, onclick: () => createSample(m) }, h('span', { class: 'sm-ic' }, icon(ic, 18)), h('span', { class: 'sm-t' }, h('b', {}, t), h('span', { class: 'small muted' }, d)))))))]);
  };
  Router.cleanup = bindView(vm, () => { draw(); if (window.Sync && Sync.paint) Sync.paint(); });
}

function newProjectModal(vm = new HomeVM()) {
  const title = h('input', { class: 'inp', placeholder: 'Untitled project' });
  const radio = (v, t, d, on) => h('label', {}, h('input', { type: 'radio', name: 'mode', value: v, checked: on }), h('b', {}, t), h('span', { class: 'small muted' }, d));
  const regSel = h('select', { class: 'inp' }, Object.entries(RegionModel.REGIONS).map(([k, r]) => h('option', { value: k, selected: k === vm.defaultRegion }, `${r.short} — ${r.label} standards`)));
  const box = h('div', {}, h('div', { class: 'field' }, h('label', { class: 'lbl' }, 'Title'), title), h('div', { class: 'field' }, h('label', { class: 'lbl' }, 'Industry standards'), regSel),
    h('label', { class: 'lbl' }, 'Format'), h('div', { class: 'typepick' },
      radio('screenplay', 'Screenplay', 'Film & TV. Scene headings, action, dialogue, transitions, shots.', true),
      radio('stage', 'Stage play', 'Acts, scenes, centered dialogue, stage directions, light & sound cues.'),
      radio('av', 'Two-column AV script', 'Video on the left, audio on the right — commercials, corporate films, explainers, documentaries.'),
      radio('podcast', 'Podcast & Audio', 'Episode rundown & clock, guest prep, sponsor reads, audio drama scripts, SFX and show notes.'),
      radio('photo', 'Photo shoot', 'Brief, setups & looks, shot list, run of show, gear, releases and selects — for editorial, campaign and large-scale commercial shoots.')));
  modal({ title: 'New project', body: box, buttons: [{ label: 'Cancel' }, { label: 'Create', primary: true, onClick: async () => {
    const mode = $('input[name=mode]:checked', box).value, p = await vm.create({ mode, title: title.value, region: regSel.value });
    location.hash = `#/p/${p.id}/${HomeModel.startView(mode)}`;
  } }] });
}

function importProjectModal(vm = new HomeVM()) {
  const info = h('p', { style: { marginTop: 0 }, class: 'muted' }, 'Choose a StudioBindahh backup (.studiobindahh, or an older .json), or a script as a PDF, Fountain (.fountain, .txt), Highland (.highland) or Final Draft (.fdx).');
  const box = h('div', {}, info, h('label', { class: 'lbl' }, 'If importing a script, treat it as'), h('div', { class: 'typepick' },
    h('label', {}, h('input', { type: 'radio', name: 'imode', value: 'screenplay', checked: true }), h('b', {}, 'Screenplay')), h('label', {}, h('input', { type: 'radio', name: 'imode', value: 'stage' }), h('b', {}, 'Stage play'))));
  modal({ title: 'Import', body: box, buttons: [{ label: 'Cancel' }, { label: 'Choose file…', primary: true, onClick: () => { const mode = $('input[name=imode]:checked', box).value; pickFile('.studiobindahh,.json,.fountain,.txt,.fdx,.md,.pdf,.highland,.zip,application/octet-stream').then(f => f && doImport(vm, f, mode)); } }] });
}
async function doImport(vm, f, mode) {
  const open = p => { location.hash = `#/p/${p.id}/script`; };
  if (/\.pdf$/i.test(f.name)) {
    await pdfImportFlow(f, { mode, apply: [{ label: 'Create project', run: async res => { const p = await vm.importPdf(res, f.name); open(p); toast(`Imported “${p.title}” — ${res.blocks.length} elements`); } }] });
    return;
  }
  try {
    const plural = HomeModel.plural;
    const magic = String.fromCharCode(...new Uint8Array(await f.slice(0, 4).arrayBuffer()));   // a tablet may rename an unfamiliar file (….bin)
    if (SaveFile.isBackup(f.name) || magic === 'SBX1') {
      const r = await vm.importFile(new Uint8Array(await f.arrayBuffer()));
      if (!r.complete) setTimeout(() => modal({ title: 'Recovered from a damaged backup', body: h('div', {}, ...r.problems.map(t => h('p', { style: { marginTop: 0 } }, t)),
        h('p', { class: 'muted small' }, 'What could be read was imported as a new project, marked “(recovered)”. If the device that made the backup still has the project, download a fresh backup from it.')), buttons: [{ label: 'OK', primary: true }] }), 400);
      if (r.contacts != null) toast(r.restored == null && !r.project ? `Imported ${plural(r.contacts, 'contact')}` : `Merged ${plural(r.contacts, 'contact')}`);
      if (r.restored != null) toast(`Restored ${plural(r.restored, 'project')}`);
      if (r.inventory) toast(`Added ${plural(r.inventory, 'inventory item')} and their bookings`);
      if (r.project) { open(r.project); toast('Imported “' + r.project.title + '”'); }
      return;
    }
    const p = await vm.importScript(await readScriptFile(f), f.name, mode); open(p); toast('Imported “' + p.title + '”');
  } catch (e) { toast('Import failed: ' + (e.message || e), true); }
}

/* every project and the contacts in one file (also on the project Backup menu) */
async function backupAll() {
  const b = new HomeVM().backupAll(); if (!b) return toast('There are no projects to back up yet.', true);
  if (!(await downloadBackup(b))) return;
  toast(`Backed up ${HomeModel.plural(b.n, 'project')}`);
}
