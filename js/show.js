'use strict';
/* ===================================================================
   Shows & episodes — VIEW. A show project holds every episode; the
   switcher in the header picks the one every section works on, and the
   Episodes page plans them all: pipeline board, list, release calendar,
   hosts and the bin. Rules: js/models/show.model.js; screen state and
   commands: js/viewmodels/show.vm.js.
   =================================================================== */

/** open an episode on this device, then redraw everything for it */
function selectEpisode(P, id) {
  const e = ShowModel.find(P.show, id); if (!e || e === ShowModel.cur(P)) return;
  if (typeof PodTimer === 'object' && PodTimer.running && PodTimer.pid === ShowModel.key(P)) return toast('Stop or pause the recording clock before switching episodes.', true);
  Store.flush(true);                              // the episode being left is written now
  new ShowVM().select(id); Hist.reset(P);          // undo starts fresh for each episode
  Router.refresh(); toast('Now working on ' + ShowModel.label(P.show, e));
}
/** the episode last opened on this device, when a show is opened */
function rememberedEpisode(P) {
  if (!P.show || P._ep) return;
  try { const id = localStorage.getItem('sb-ep:' + P.id); if (id) ShowModel.select(P, id); } catch (e) { }
}
const epStageDot = s => h('i', { class: 'ep-dot', style: { background: ShowModel.STAGE_TONE[s] } });

/** the header button: the open episode, and a menu to switch, add or manage */
function episodeSwitcher(P) {
  const S = P.show, e = ShowModel.cur(P); if (!S || !e) return null;
  return h('button', { class: 'ep-switch', title: 'Switch episode', 'aria-haspopup': 'menu', onclick: ev => {
    const L = ShowModel.order(S), recent = L.length > 14 ? L.slice().sort((a, b) => b.updated - a.updated).slice(0, 12) : L;
    menu(ev.currentTarget, [
      ...(L.length > 14 ? [{ head: 'Recently worked on' }] : []),
      ...recent.map(x => ({ label: ShowModel.label(S, x), hint: x.status, on: x === e, onClick: () => selectEpisode(P, x.id) })),
      { sep: true },
      { label: 'New episode (same format)', icon: 'plus', onClick: () => newEpisodeDialog(new ShowVM()) },
      { label: `All episodes (${L.length})…`, icon: 'layers', onClick: () => { location.hash = `#/p/${P.id}/episodes`; } },
    ]);
  } }, epStageDot(e.status), h('b', {}, ShowModel.code(S, e)), h('span', { class: 'ep-t' }, e.title || 'Untitled episode'), icon('down', 13));
}

/* ---------- dialogs ---------- */
function newEpisodeDialog(vm, preset = {}) {
  const S = vm.S, d = Object.assign({ kind: 'episode', season: Math.max(1, ...vm.seasons), title: '', release: vm.plan.suggest || '', format: true }, preset);
  const fld = (t, el) => h('label', { class: 'fld' }, h('span', { class: 'lbl' }, t), el);
  const num = h('span', { class: 'small muted' });
  const showNum = () => { num.textContent = 'It will be ' + ShowModel.code(S, { kind: d.kind, season: d.season, number: ShowModel.nextNumber(S, d.kind, d.season) }) + '.'; };
  const body = h('div', { class: 'inv-form' },
    h('div', { class: 'inv-grid' },
      fld('Title', h('input', { class: 'inp', value: d.title, placeholder: 'Working title (optional)', oninput: e => { d.title = e.target.value; } })),
      fld('Kind', h('select', { class: 'inp', onchange: e => { d.kind = e.target.value; showNum(); } }, ShowModel.KINDS.map(([k, l]) => h('option', { value: k, selected: k === d.kind }, l)))),
      S.numbering === 'seasons' ? fld('Season', h('input', { class: 'inp', type: 'number', min: 1, value: d.season, oninput: e => { d.season = Math.max(1, +e.target.value || 1); showNum(); } })) : h('span'),
      fld('Release date', h('input', { class: 'inp', type: 'date', value: d.release, oninput: e => { d.release = e.target.value; } }))),
    h('label', { class: 'row small', style: { gap: '8px', margin: '4px 0 8px' } }, h('input', { type: 'checkbox', checked: d.format, onchange: e => { d.format = e.target.checked; } }),
      `Start from the format of ${ShowModel.label(S, vm.cur)} — its rundown shape, sponsor slots, video plan, gear and music cues (not its content)`), num);
  showNum();
  modal({ title: 'New episode', body, buttons: [{ label: 'Cancel' }, { label: 'Create and open', primary: true, onClick: () => {
    const { format, ...o } = d; const e = vm.add(o, format); Hist.reset(vm.P);
    location.hash = `#/p/${vm.P.id}/rundown`; Router.refresh(); toast('Created ' + vm.label(e));
  } }] });
}
function episodeDialog(vm, id) {
  const e0 = vm.episode(id); if (!e0) return;
  const body = h('div', { class: 'inv-form' });
  const fld = (t, el, wide) => h('label', { class: 'fld' + (wide ? ' wide' : '') }, h('span', { class: 'lbl' }, t), el);
  const draw = () => {
    const e = vm.episode(id); if (!e || e.deleted) return m.close();
    const L = vm.lineup(e), on = new Set(L.hosts.map(x => x.id));
    morph(body, [
      h('div', { class: 'inv-grid', 'data-key': 'f' },
        fld('Title', h('input', { class: 'inp', value: e.title, placeholder: 'Untitled episode', oninput: x => vm.set(id, 'title', x.target.value) })),
        fld('Kind', h('select', { class: 'inp', onchange: x => vm.set(id, 'kind', x.target.value) }, ShowModel.KINDS.map(([k, l]) => h('option', { value: k, selected: k === e.kind }, l)))),
        fld('Stage', h('select', { class: 'inp', onchange: x => vm.set(id, 'status', x.target.value) }, ShowModel.STAGES.map(s => h('option', { value: s, selected: s === e.status }, s)))),
        vm.S.numbering === 'seasons' ? fld('Season', h('input', { class: 'inp', type: 'number', min: 1, value: e.season, onchange: x => vm.set(id, 'season', x.target.value) })) : null,
        fld('Number', h('input', { class: 'inp', type: 'number', min: 0, value: e.number, onchange: x => vm.set(id, 'number', x.target.value) })),
        fld('Recording date', h('input', { class: 'inp', type: 'date', value: e.recorded, onchange: x => vm.set(id, 'recorded', x.target.value) })),
        fld('Release date', h('input', { class: 'inp', type: 'date', value: e.release, onchange: x => vm.set(id, 'release', x.target.value) })),
        fld('Summary', h('textarea', { class: 'inp', rows: 3, placeholder: 'What this episode is about — the pitch, the angle, the hook', oninput: x => vm.set(id, 'summary', x.target.value) }, e.summary), true)),
      h('div', { class: 'pf-sec', 'data-key': 'who' }, h('h4', {}, `On the mic · ${L.people}`),
        vm.roster.length ? h('div', { class: 'row wrap', style: { gap: '6px' } }, vm.roster.map(x => h('button', { class: 'chip' + (on.has(x.id) ? ' on' : ''), 'aria-pressed': String(on.has(x.id)), onclick: () => vm.setOnEpisode(id, x.id, !on.has(x.id)) }, on.has(x.id) ? icon('check', 12) : null, x.name || 'Unnamed', h('span', { class: 'muted' }, ' · ' + x.role))))
          : h('div', { class: 'small muted' }, 'No hosts yet — add them on Episodes → Hosts.'),
        h('div', { class: 'small muted', style: { marginTop: '6px' } }, e.hosts ? ['This episode has its own line-up. ', h('a', { href: '#', onclick: x => { x.preventDefault(); vm.followRegulars(id); } }, 'Use the regular hosts')] : 'Following the regular hosts.',
          ` · ${L.guests.length ? L.guests.map(g => g.name || 'Unnamed guest').join(', ') : 'No guests'} · `,
          h('a', { href: '#', onclick: x => { x.preventDefault(); m.close(); UI.podTab = 'guests'; selectEpisode(vm.P, id); location.hash = `#/p/${vm.P.id}/rundown`; } }, 'Book guests')))]);
  };
  const off = vm.subscribe(draw);
  const m = modal({ title: vm.label(e0), body, wide: true, onClose: () => { off(); vm.refresh(); }, buttons: [
    { label: 'Delete', danger: true, onClick: () => { if (!vm.remove(id)) { toast('A show keeps at least one episode.', true); return false; } toast('Moved to the bin — restore it from Episodes → Bin'); if (vm.cur && vm.P._ep === id) Router.refresh(); } },
    { label: 'Duplicate', onClick: () => { const c = vm.duplicate(id); toast('Duplicated as ' + vm.label(c)); } },
    { label: 'Open', onClick: () => { selectEpisode(vm.P, id); location.hash = `#/p/${vm.P.id}/rundown`; } },
    { label: 'Done', primary: true }] });
  draw();
}
function combineDialog(vm) {
  const L = vm.linked; if (!L.length) return;
  const picks = new Set(L.map(p => p.id));
  modal({ title: 'Combine the series into this show', body: h('div', {},
    h('p', { style: { marginTop: 0 } }, `These projects are episodes of the same series. Combine them into this show so every episode is in one project and one save file. Each becomes an episode here, numbered from its series number; the projects themselves stay as they are, so you can check the result before deleting them.`),
    h('div', { class: 'ct-list' }, L.map(p => h('label', { class: 'ct-row' }, h('input', { type: 'checkbox', checked: true, onchange: e => { if (e.target.checked) picks.add(p.id); else picks.delete(p.id); } }),
      h('div', { class: 'grow' }, h('b', {}, p.title), h('div', { class: 'small muted' }, p.series ? SeriesModel.epCode(p.series) : '')))))),
  buttons: [{ label: 'Cancel' }, { label: 'Combine', primary: true, onClick: () => { const n = vm.combine([...picks]); toast(`Added ${n} episode${n === 1 ? '' : 's'} to this show`); } }] });
}

/* ---------- the Episodes page ---------- */
Views.episodes = function (root) {
  const vm = new ShowVM(), P = () => vm.P;
  if (!P().show) { root.append(h('div', { class: 'page' }, h('div', { class: 'empty' }, h('h3', {}, 'Not a show'), h('p', {}, 'Episodes are part of podcast projects.')))); return () => { }; }
  const wrap = h('div', { class: 'page', style: { maxWidth: '1320px' } }); root.append(wrap);
  const open = id => { selectEpisode(P(), id); location.hash = `#/p/${P().id}/rundown`; };
  const settings = e => menu(e.currentTarget, [
    { head: 'Numbering' },
    { label: 'Plain — #1, #2, #3', on: vm.S.numbering === 'plain', onClick: () => vm.setNumbering('plain') },
    { label: 'By season — S01E01', on: vm.S.numbering === 'seasons', onClick: () => vm.setNumbering('seasons') },
    { label: 'Renumber episodes in order', icon: 'hash', onClick: () => { const n = vm.renumber(vm.f.season || 1); toast(n ? `Renumbered ${n} episode${n === 1 ? '' : 's'}` : 'Already in order'); } },
    { head: 'Release schedule' },
    ...ShowModel.CADENCE.map(([d, l]) => ({ label: l, on: vm.S.cadence === d, onClick: () => vm.setCadence(d) })),
  ]);
  const tone = s => ({ style: { '--c': ShowModel.STAGE_TONE[s] } });
  function boardTab() {
    return h('div', { class: 'ep-board', 'data-key': 'board' }, vm.board.map(({ status, episodes }) => h('div', Object.assign({ class: 'ep-col', 'data-key': status }, tone(status)),
      h('div', { class: 'ep-col-h' }, epStageDot(status), h('b', {}, status), h('span', { class: 'muted small' }, String(episodes.length))),
      episodes.map(e => { const L = vm.lineup(e); return h('div', { class: 'ep-card' + (e === vm.cur ? ' cur' : ''), 'data-key': e.id, onclick: x => { if (!x.target.closest('button')) episodeDialog(vm, e.id); } },
        h('div', { class: 'row', style: { gap: '6px' } }, h('b', { class: 'small' }, vm.code(e)), e === vm.cur ? h('span', { class: 'pill accent' }, 'open') : null, h('span', { class: 'grow' }),
          ibtn('left', 'Back a stage', () => vm.step(e.id, -1)), ibtn('right', 'On to the next stage', () => vm.step(e.id, 1))),
        h('div', { class: 'ep-card-t' }, e.title || h('span', { class: 'muted' }, 'Untitled')),
        h('div', { class: 'small muted' }, [e.release ? 'Out ' + e.release : e.recorded ? 'Recording ' + e.recorded : '', `${L.people} on mic`].filter(Boolean).join(' · '))); }))));
  }
  function listTab() {
    const R = vm.rows;
    return R.length ? h('table', { class: 'tbl', 'data-key': 'list' }, h('thead', {}, h('tr', {}, ['', 'Episode', 'Stage', 'Recording', 'Release', 'On mic', 'Length', ''].map(x => h('th', {}, x)))),
      h('tbody', {}, R.map(({ e, code, hosts, guests, mins }) => h('tr', { 'data-key': e.id, class: 'inv-row' + (e === vm.cur ? ' ep-cur' : ''), onclick: x => { if (!x.target.closest('button,select')) episodeDialog(vm, e.id); } },
        h('td', { style: { width: '74px' } }, h('b', {}, code)), h('td', {}, h('b', {}, e.title || 'Untitled'), e.summary ? h('div', { class: 'small muted ep-sum' }, e.summary) : null),
        h('td', {}, h('select', { class: 'cell', onchange: x => vm.set(e.id, 'status', x.target.value) }, ShowModel.STAGES.map(s => h('option', { selected: s === e.status }, s)))),
        h('td', { class: 'small' }, e.recorded), h('td', { class: 'small' }, e.release),
        h('td', { class: 'small', title: [...hosts.map(x => x.name), ...guests.map(g => g.name)].join(', ') }, `${hosts.length} host${hosts.length === 1 ? '' : 's'}${guests.length ? ` · ${guests.length} guest${guests.length === 1 ? '' : 's'}` : ''}`),
        h('td', { class: 'small' }, mins ? mins + ' min' : ''),
        h('td', { style: { width: '84px', whiteSpace: 'nowrap' } }, ibtn('play', 'Open this episode', () => open(e.id)), ibtn('copy', 'Duplicate', () => vm.duplicate(e.id)))))))
      : h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, 'Nothing matches'), h('p', {}, 'Try another filter.'));
  }
  function calendarTab() {
    const M = vm.calendar, Pl = vm.plan, today = vm.today;
    const cells = [...Array(M.first).fill(null), ...M.days];
    return [
      Pl.overdue.length || Pl.gaps.length ? h('div', { class: 'csalert', 'data-key': 'warn' },
        Pl.overdue.length ? h('div', {}, h('b', {}, 'Past its release date: '), Pl.overdue.map(e => vm.label(e)).join(', ')) : null,
        Pl.gaps.length ? h('div', {}, h('b', {}, 'Gaps in the schedule: '), Pl.gaps.map(g => `${g.days} days between ${vm.code(g.after)} and ${vm.code(g.before)}`).join(' · ')) : null) : null,
      h('div', { class: 'row', 'data-key': 'nav', style: { marginBottom: '10px' } },
        ibtn('left', 'Previous month', () => vm.shiftMonth(-1)), h('h3', { style: { margin: '0 6px', minWidth: '170px', textAlign: 'center' } }, invMonthName(vm.month)), ibtn('right', 'Next month', () => vm.shiftMonth(1)),
        h('button', { class: 'btn sm', onclick: () => vm.shiftMonth(0) }, 'This month'), h('span', { class: 'grow' }),
        h('span', { class: 'small muted' }, h('i', { class: 'ep-chip rel', style: { display: 'inline-block', width: '10px', height: '10px', padding: 0 } }), ' release   ', h('i', { class: 'ep-chip rec', style: { display: 'inline-block', width: '10px', height: '10px', padding: 0 } }), ' recording',
          Pl.suggest ? ` · next release slot ${Pl.suggest}` : '')),
      h('div', { class: 'ep-cal', 'data-key': 'cal' }, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => h('div', { class: 'ep-cal-h' }, d)),
        cells.map((d, i) => d ? h('div', { class: 'ep-cal-d' + (d === today ? ' today' : ''), 'data-key': d }, h('span', { class: 'small muted' }, String(+d.slice(8))),
          (M.items[d] || []).map(({ episode: e, what }) => h('button', { class: 'ep-chip ' + (what === 'release' ? 'rel' : 'rec'), title: `${vm.label(e)} — ${what === 'release' ? 'release' : 'recording'} (${e.status})`, onclick: () => episodeDialog(vm, e.id) }, vm.code(e) + ' ' + (e.title || ''))))
          : h('div', { class: 'ep-cal-d blank', 'data-key': 'b' + i }))),
      Pl.unscheduled.length ? h('div', { class: 'small muted', 'data-key': 'uns', style: { marginTop: '10px' } }, h('b', {}, 'No release date yet: '), Pl.unscheduled.map((e, i) => [i ? ', ' : '', h('a', { href: '#', onclick: x => { x.preventDefault(); episodeDialog(vm, e.id); } }, vm.code(e))])) : null];
  }
  function hostsTab() {
    const cast = vm.castNotOnRoster;
    return [h('p', { class: 'small muted', 'data-key': 'intro', style: { marginTop: 0 } }, 'Everyone who hosts or appears regularly. Regulars are on every episode unless an episode has its own line-up (set it in the episode). Guests are booked per episode, on its Guests tab — any number, or none.'),
      vm.roster.length ? h('table', { class: 'tbl', 'data-key': 'roster' }, h('thead', {}, h('tr', {}, ['Name', 'Role', 'Regular', 'Episodes', ''].map(x => h('th', {}, x)))),
        h('tbody', {}, vm.roster.map(x => h('tr', { 'data-key': x.id },
          h('td', {}, h('input', { class: 'cell', value: x.name, placeholder: 'Name', oninput: e => vm.setHost(x.id, 'name', e.target.value) })),
          h('td', { style: { width: '160px' } }, h('select', { class: 'cell', onchange: e => vm.setHost(x.id, 'role', e.target.value) }, ShowModel.ROLES.map(r => h('option', { selected: r === x.role }, r)))),
          h('td', { style: { width: '90px' } }, h('input', { type: 'checkbox', checked: x.regular, title: 'On every episode by default', onchange: e => vm.setHost(x.id, 'regular', e.target.checked) })),
          h('td', { class: 'small', style: { width: '90px' } }, String(vm.appearances(x.id))),
          h('td', { style: { width: '44px' } }, ibtn('trash', 'Remove from the show', () => vm.removeHost(x.id), 'danger'))))))
        : h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, 'No hosts yet'), h('p', {}, 'Add the show’s hosts and regulars — one, two, a whole panel.')),
      h('div', { class: 'row', 'data-key': 'add', style: { marginTop: '10px', gap: '8px' } }, h('button', { class: 'btn', onclick: () => vm.addHost({ name: '' }) }, icon('plus', 14), 'Add a host'),
        cast.length ? h('button', { class: 'btn', onclick: e => menu(e.currentTarget, cast.map(c => ({ label: c.name, hint: c.role || '', onClick: () => vm.addHost({ name: c.name, personId: c.id }) }))) }, icon('users', 14), 'From cast & guests') : null)];
  }
  function binTab() {
    const B = vm.bin;
    return B.length ? [h('p', { class: 'small muted', 'data-key': 'intro', style: { marginTop: 0 } }, `Deleted episodes stay here for ${ShowModel.BIN_DAYS} days.`),
      h('table', { class: 'tbl', 'data-key': 'bin' }, h('tbody', {}, B.map(e => h('tr', { 'data-key': e.id }, h('td', {}, h('b', {}, vm.label(e))), h('td', { class: 'small muted' }, 'Deleted ' + new Date(e.deleted).toLocaleDateString()),
        h('td', { style: { width: '110px' } }, h('button', { class: 'btn sm', onclick: () => { vm.restore(e.id); toast('Restored ' + vm.label(e)); } }, 'Restore')))))),
      h('button', { class: 'btn sm danger', 'data-key': 'empty', style: { marginTop: '10px' }, onclick: async () => { if (await confirmBox(`Delete ${B.length} episode${B.length === 1 ? '' : 's'} for good? This cannot be undone.`, 'Delete for good')) vm.emptyBin(); } }, 'Empty the bin')]
      : [h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, 'The bin is empty'))];
  }
  function draw() {
    const St = vm.stats, Pl = vm.plan, tab = vm.tab, L = vm.linked;
    morph(wrap, [pageShell('Episodes', 'Every episode of the show — plan them on the board, schedule releases, and choose who is on the mic.',
      h('button', { class: 'btn', onclick: settings }, icon('gear', 15), 'Numbering & schedule'),
      h('button', { class: 'btn primary', onclick: () => newEpisodeDialog(vm) }, icon('plus', 15), 'New episode')),
      L.length ? h('div', { class: 'csalert info', 'data-key': 'combine' }, `${L.length} other project${L.length === 1 ? ' is' : 's are'} in this series. `, h('a', { href: '#', onclick: e => { e.preventDefault(); combineDialog(vm); } }, 'Combine them into this show')) : null,
      h('div', { class: 'sum', 'data-key': 'sum', style: { marginBottom: '12px' } },
        h('div', {}, h('span', {}, 'Episodes'), h('b', {}, String(St.episodes))), h('div', {}, h('span', {}, 'In production'), h('b', {}, String(St.inProgress))),
        h('div', {}, h('span', {}, 'Published'), h('b', {}, String(St.published))),
        h('div', {}, h('span', {}, 'Next release'), h('b', { style: { fontSize: '17px' } }, Pl.next ? `${vm.code(Pl.next)} · ${Pl.next.release}` : '—'))),
      h('div', { class: 'row wrap', 'data-key': 'bar', style: { marginBottom: '12px', gap: '8px' } },
        h('div', { class: 'seg' }, [['board', 'Board'], ['list', 'List'], ['calendar', 'Calendar'], ['hosts', `Hosts (${vm.roster.length})`], ['bin', `Bin${vm.bin.length ? ` (${vm.bin.length})` : ''}`]].map(([k, l]) => h('button', { class: tab === k ? 'on' : '', onclick: () => vm.setTab(k) }, l))),
        tab === 'board' || tab === 'list' ? [
          h('input', { class: 'inp', value: vm.f.q, placeholder: 'Search episodes…', style: { width: '200px' }, oninput: e => vm.setFilter({ q: e.target.value }) }),
          h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setFilter({ kind: e.target.value }) }, h('option', { value: '' }, 'All kinds'), ShowModel.KINDS.map(([k, l]) => h('option', { value: k, selected: k === vm.f.kind }, l))),
          vm.S.numbering === 'seasons' ? h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setFilter({ season: +e.target.value }) }, h('option', { value: 0 }, 'All seasons'), vm.seasons.map(s => h('option', { value: s, selected: s === +vm.f.season }, 'Season ' + s))) : null,
          h('span', { class: 'grow' }), h('span', { class: 'small muted' }, vm.countText)] : null),
      h('div', { 'data-key': 'body:' + tab }, tab === 'list' ? listTab() : tab === 'calendar' ? calendarTab() : tab === 'hosts' ? hostsTab() : tab === 'bin' ? binTab() : boardTab())]);
  }
  return bindView(vm, draw);
};
