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
  const S = vm.S, d = Object.assign({ kind: 'episode', season: Math.max(1, ...vm.seasons), title: '', release: vm.plan.suggest || '', from: 'format' }, preset);
  const fld = (t, el) => h('label', { class: 'fld' }, h('span', { class: 'lbl' }, t), el);
  const num = h('span', { class: 'small muted' });
  const showNum = () => { num.textContent = 'It will be ' + ShowModel.code(S, { kind: d.kind, season: d.season, number: ShowModel.nextNumber(S, d.kind, d.season) }) + '.'; };
  const body = h('div', { class: 'inv-form' },
    h('div', { class: 'inv-grid' },
      fld('Title', h('input', { class: 'inp', value: d.title, placeholder: 'Working title (optional)', oninput: e => { d.title = e.target.value; } })),
      fld('Kind', h('select', { class: 'inp', onchange: e => { d.kind = e.target.value; showNum(); } }, ShowModel.KINDS.map(([k, l]) => h('option', { value: k, selected: k === d.kind }, l)))),
      S.numbering === 'seasons' ? fld('Season', h('input', { class: 'inp', type: 'number', min: 1, value: d.season, oninput: e => { d.season = Math.max(1, +e.target.value || 1); showNum(); } })) : h('span'),
      fld('Release date', h('input', { class: 'inp', type: 'date', value: d.release, oninput: e => { d.release = e.target.value; } }))),
    fld('Start from', h('select', { class: 'inp', onchange: e => { d.from = e.target.value; } },
      h('option', { value: 'format', selected: d.from === 'format' }, `The format of ${ShowModel.label(S, vm.cur)}`),
      vm.templates.map(t => h('option', { value: t.id, selected: d.from === t.id }, 'Template: ' + t.name)),
      h('option', { value: 'blank', selected: d.from === 'blank' }, 'A blank episode'))),
    h('p', { class: 'small muted', style: { margin: '4px 0 8px' } }, 'A format or template brings the rundown shape, sponsor slots, video plan, gear and music cues — not the content.'), num);
  showNum();
  modal({ title: 'New episode', body, buttons: [{ label: 'Cancel' }, { label: 'Create and open', primary: true, onClick: () => {
    const { from, ...o } = d; const e = vm.add(o, from); Hist.reset(vm.P);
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

/** a menu of episodes not recorded yet; pick(e) */
function upcomingMenu(vm, anchor, pick, none = 'Every episode is recorded already — add a new one first.') {
  const L = vm.upcoming; if (!L.length) return toast(none, true);
  menu(anchor, L.map(e => ({ label: vm.label(e), hint: e.status + (e.release ? ' · ' + e.release : ''), on: e === vm.cur, onClick: () => pick(e) })));
}
function guestDialog(vm, id) {
  if (!vm.guestOf(id)) return;
  const body = h('div', { class: 'inv-form' });
  const fld = (t, el, wide) => h('label', { class: 'fld' + (wide ? ' wide' : '') }, h('span', { class: 'lbl' }, t), el);
  const inp = (g, k, ph, type = 'text') => h('input', { class: 'inp', type, value: g[k] || '', placeholder: ph, oninput: x => vm.setGuest(id, k, x.target.value) });
  const ta = (g, k, ph) => h('textarea', { class: 'inp', rows: 2, placeholder: ph, oninput: x => vm.setGuest(id, k, x.target.value) }, g[k] || '');
  const draw = () => {
    const g = vm.guestOf(id); if (!g) return m.close();
    const A = vm.appearancesOf(id);
    morph(body, [
      h('div', { class: 'inv-grid', 'data-key': 'f' },
        fld('Name', inp(g, 'name', 'Full name')), fld('Pronouns', inp(g, 'pronouns', 'they/them')),
        fld('Status', h('select', { class: 'inp', onchange: x => vm.setGuest(id, 'status', x.target.value) }, ShowBook.GUEST_STATUS.map(s => h('option', { selected: s === g.status }, s)))),
        fld('Title / organisation', inp(g, 'title', 'e.g. Author of Signal'), true),
        fld('Email', inp(g, 'email', 'name@example.com', 'email')), fld('Phone', inp(g, 'phone', '')), fld('Time zone / location', inp(g, 'timeZone', 'e.g. EST (UTC-5)')),
        fld('Remote recording link', inp(g, 'link', 'https://…'), true),
        fld('Short bio', ta(g, 'bio', 'Read on air when you introduce them'), true),
        fld('Plugs & socials', ta(g, 'plugs', 'Website, handles, the book or show to mention'), true),
        fld('Notes', ta(g, 'notes', 'How you know them, when to ask, what they’d be great for'), true)),
      h('div', { class: 'pf-sec', 'data-key': 'apps' }, h('h4', {}, `Episodes · ${A.length}`),
        A.length ? h('table', { class: 'tbl' }, h('tbody', {}, A.map(({ e, g: eg }) => h('tr', {},
          h('td', {}, h('b', {}, vm.code(e)), ' ', e.title || 'Untitled'), h('td', { class: 'small' }, e.status), h('td', { class: 'small' }, e.release || ''),
          h('td', { class: 'small' }, 'Release: ' + (eg.release || 'Needed')), h('td', { style: { width: '70px' } }, h('button', { class: 'btn sm', onclick: () => { m.close(); selectEpisode(vm.P, e.id); UI.podTab = 'guests'; location.hash = `#/p/${vm.P.id}/rundown`; } }, 'Open'))))))
          : h('p', { class: 'small muted' }, 'Not on an episode yet.'),
        h('div', { class: 'row', style: { gap: '8px', marginTop: '8px' } },
          h('button', { class: 'btn sm', onclick: x => upcomingMenu(vm, x.currentTarget, e => { vm.book(id, e.id); toast(`${g.name || 'Guest'} is on ${vm.code(e)}`); }) }, icon('calendar', 14), 'Book on an episode…'),
          A.length ? h('button', { class: 'btn sm', title: 'Copy name, title, bio, plugs, link and time zone into the episodes not recorded yet', onclick: () => { const n = vm.pushProfile(id).length; toast(n ? `Updated ${n} upcoming episode${n === 1 ? '' : 's'}` : 'No upcoming episodes to update'); } }, icon('rotate', 14), 'Update upcoming episodes') : null))]);
  };
  const off = vm.subscribe(draw);
  const m = modal({ title: 'Guest', body, wide: true, onClose: () => { off(); vm.refresh(); }, buttons: [
    { label: 'Remove from the list', danger: true, onClick: async () => { const g = vm.guestOf(id); if (await confirmBox(`Remove ${g.name || 'this guest'} from the guest list? Their episodes keep their own copy.`, 'Remove')) { vm.removeGuest(id); m.close(); } return false; } },
    { label: 'Done', primary: true }] });
  draw();
}
function dealDialog(vm, id) {
  if (!vm.dealOf(id)) return;
  const body = h('div', { class: 'inv-form' });
  const fld = (t, el, wide) => h('label', { class: 'fld' + (wide ? ' wide' : '') }, h('span', { class: 'lbl' }, t), el);
  const inp = (d, k, ph, type = 'text', ev = 'oninput') => h('input', { class: 'inp', type, value: d[k] === 0 ? '' : d[k] || '', placeholder: ph, min: type === 'number' ? 0 : null, [ev]: x => vm.setDeal(id, k, x.target.value) });
  const ta = (d, k, ph, rows = 2) => h('textarea', { class: 'inp', rows, placeholder: ph, oninput: x => vm.setDeal(id, k, x.target.value) }, d[k] || '');
  const sel = (d, k, list) => h('select', { class: 'inp', onchange: x => vm.setDeal(id, k, x.target.value) }, (list.includes(d[k]) ? list : [d[k], ...list]).map(v => h('option', { selected: v === d[k] }, v)));
  const draw = () => {
    const d = vm.dealOf(id); if (!d) return m.close();
    const R = vm.readsOf(id), st = vm.dealRows.find(r => r.d === d).st;
    morph(body, [
      h('div', { class: 'inv-grid', 'data-key': 'f' },
        fld('Sponsor', inp(d, 'name', 'Brand name')), fld('Contact', inp(d, 'contact', 'Who you deal with')), fld('Email', inp(d, 'email', '', 'email')),
        fld('Reads sold', inp(d, 'reads', '0 = open-ended', 'number', 'onchange')), fld('Rate per read', inp(d, 'rate', '0', 'number', 'onchange')), fld('Reads invoiced', inp(d, 'invoiced', '0', 'number', 'onchange')),
        fld('Runs from', inp(d, 'start', '', 'date', 'onchange')), fld('Runs until', inp(d, 'end', '', 'date', 'onchange')), h('span'),
        fld('Slot', sel(d, 'slot', PodcastModel.SLOTS)), fld('Length', sel(d, 'duration', PodcastModel.LENGTHS)), fld('Promo code', inp(d, 'code', 'e.g. PODCAST20')),
        fld('Landing page', inp(d, 'url', 'brand.com/podcast'), true),
        fld('Talking points', ta(d, 'points', 'What every read must say'), true),
        fld('Ad copy', ta(d, 'copy', 'The read, word for word (or leave it to the host)', 4), true),
        fld('Notes', ta(d, 'notes', 'Contract terms, approvals, who signs off the read'), true)),
      h('div', { class: 'pf-sec', 'data-key': 'reads' }, h('h4', {}, `Reads · ${st.placed} placed${d.reads ? ` of ${d.reads}` : ''} · ${st.recorded} recorded · ${st.published} published`),
        R.length ? h('table', { class: 'tbl' }, h('tbody', {}, R.map(({ e, s }) => h('tr', {}, h('td', {}, h('b', {}, vm.code(e)), ' ', e.title || 'Untitled'), h('td', { class: 'small' }, s.slot), h('td', { class: 'small' }, e.status), h('td', { class: 'small' }, s.recorded ? 'Recorded' : 'Not recorded')))))
          : h('p', { class: 'small muted' }, 'No reads placed yet.'),
        h('div', { class: 'row', style: { gap: '8px', marginTop: '8px' } },
          h('button', { class: 'btn sm', onclick: x => upcomingMenu(vm, x.currentTarget, e => { vm.place(id, e.id); toast(`Read placed in ${vm.code(e)}`); }) }, icon('plus', 14), 'Place a read in an episode…'),
          st.toInvoice ? h('button', { class: 'btn sm', onclick: () => { vm.markInvoiced(id); toast('Marked as invoiced'); } }, icon('check', 14), `Mark ${st.toInvoice} published read${st.toInvoice === 1 ? '' : 's'} invoiced${st.due ? ` (${money(st.due)})` : ''}`) : null))]);
  };
  const off = vm.subscribe(draw);
  const m = modal({ title: 'Sponsor deal', body, wide: true, onClose: () => { off(); vm.refresh(); }, buttons: [
    { label: 'Delete deal', danger: true, onClick: async () => { const d = vm.dealOf(id); if (await confirmBox(`Delete the ${d.name || 'sponsor'} deal? Reads already in episodes stay there.`)) { vm.removeDeal(id); m.close(); } return false; } },
    { label: 'Done', primary: true }] });
  draw();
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
        h('div', { class: 'small muted' }, [e.release ? 'Out ' + e.release : e.recorded ? 'Recording ' + e.recorded : '', `${L.people} on mic`].filter(Boolean).join(' · ')),
        ['Recorded', 'Editing', 'Scheduled'].includes(status) ? (pr => h('div', { class: 'ep-pub', title: `Publish checklist: ${pr.done} of ${pr.total} done` }, h('i', { style: { width: (pr.total ? pr.done / pr.total * 100 : 0) + '%' } }), h('span', {}, `${pr.done}/${pr.total}`)))(vm.publishOf(e)) : null); }))));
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
  function guestsTab() {
    const R = vm.guestRows, n = vm.unlisted;
    return [h('div', { class: 'row wrap', 'data-key': 'gbar', style: { gap: '8px', marginBottom: '10px' } },
        h('button', { class: 'btn primary', onclick: () => guestDialog(vm, vm.addGuest({}).id) }, icon('plus', 14), 'Add a guest'),
        h('input', { class: 'inp', value: vm.f.gq, placeholder: 'Search guests…', style: { width: '200px' }, oninput: e => vm.setFilter({ gq: e.target.value }) }),
        h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setFilter({ gstatus: e.target.value }) }, h('option', { value: '' }, 'Every status'), ShowBook.GUEST_STATUS.map(s => h('option', { selected: s === vm.f.gstatus }, s))),
        h('span', { class: 'grow' }),
        n ? h('button', { class: 'btn', title: 'Add the guests already booked on episodes to the list, matching names', onclick: () => { const r = vm.collectGuests(); toast(`${r.added} added to the guest list · ${r.linked} appearance${r.linked === 1 ? '' : 's'} linked`); } }, icon('users', 14), `Collect ${n} guest${n === 1 ? '' : 's'} from episodes`) : null),
      R.length ? h('table', { class: 'tbl', 'data-key': 'guests' }, h('thead', {}, h('tr', {}, ['Guest', 'Status', 'Episodes', 'Next', 'Releases', ''].map(x => h('th', {}, x)))),
        h('tbody', {}, R.map(({ g, apps, done, next, release }) => h('tr', { 'data-key': g.id, class: 'inv-row', onclick: x => { if (!x.target.closest('button,select')) guestDialog(vm, g.id); } },
          h('td', {}, h('b', {}, g.name || 'Unnamed guest'), g.title ? h('div', { class: 'small muted' }, g.title) : null),
          h('td', { style: { width: '140px' } }, h('select', { class: 'cell', style: { color: ShowBook.GUEST_TONE[g.status], fontWeight: 600 }, onchange: x => vm.setGuest(g.id, 'status', x.target.value) }, ShowBook.GUEST_STATUS.map(s => h('option', { selected: s === g.status }, s)))),
          h('td', { class: 'small' }, apps.length ? `${done.length} recorded${apps.length > done.length ? ` · ${apps.length - done.length} booked` : ''} — ${apps.slice(-4).map(a => vm.code(a.e)).join(', ')}` : '—'),
          h('td', { class: 'small' }, next ? `${vm.code(next.e)}${next.e.recorded ? ' · recording ' + next.e.recorded : ''}` : ''),
          h('td', { class: 'small', style: { color: release === 'Needed' ? 'var(--danger)' : release === 'Sent' ? 'var(--warn)' : '' } }, release ? (release === 'Signed' ? 'All signed' : release === 'Sent' ? 'Sent, not signed' : 'Needed') : ''),
          h('td', { style: { width: '44px' } }, ibtn('calendar', 'Book on an episode', x => upcomingMenu(vm, x.currentTarget, e => { vm.book(g.id, e.id); toast(`${g.name || 'Guest'} is on ${vm.code(e)}`); })))))))
        : h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, vm.S.guests.length ? 'Nobody matches' : 'No guests yet'),
          h('p', {}, 'Everyone who has been on the show, is booked, or is on your wish list — with their history, bookings and release forms across every episode.'))];
  }
  function dealsTab() {
    const R = vm.dealRows, T = vm.dealTotals;
    return [h('div', { class: 'sum', 'data-key': 'dsum', style: { marginBottom: '12px' } },
        h('div', {}, h('span', {}, 'Reads left to place'), h('b', {}, String(T.left))), h('div', {}, h('span', {}, 'Published, not invoiced'), h('b', {}, String(T.toInvoice))),
        h('div', {}, h('span', {}, 'To invoice'), h('b', { style: { color: T.due ? 'var(--accent)' : '' } }, money(T.due))), h('div', {}, h('span', {}, 'Booked value'), h('b', {}, money(T.value)))),
      h('div', { class: 'row', 'data-key': 'dbar', style: { gap: '8px', marginBottom: '10px' } }, h('button', { class: 'btn primary', onclick: () => dealDialog(vm, vm.addDeal({}).id) }, icon('plus', 14), 'Add a sponsor deal'),
        h('span', { class: 'small muted' }, 'A deal is sold once and placed as reads across episodes; each read keeps its own recorded tick.')),
      R.length ? h('table', { class: 'tbl', 'data-key': 'deals' }, h('thead', {}, h('tr', {}, ['Sponsor', 'Runs', 'Placed', 'Recorded', 'Published', 'To invoice', ''].map(x => h('th', {}, x)))),
        h('tbody', {}, R.map(({ d, st }) => h('tr', { 'data-key': d.id, class: 'inv-row', style: { opacity: st.live ? 1 : .6 }, onclick: x => { if (!x.target.closest('button')) dealDialog(vm, d.id); } },
          h('td', {}, h('b', {}, d.name || 'Unnamed sponsor'), d.code ? h('div', { class: 'small muted mono' }, d.code) : null),
          h('td', { class: 'small' }, d.start || d.end ? `${d.start || '…'} → ${d.end || '…'}` : 'Open-ended'),
          h('td', { class: 'small' }, d.reads ? `${st.placed} of ${d.reads}${st.left ? ` · ${st.left} left` : ''}` : String(st.placed)),
          h('td', { class: 'small' }, String(st.recorded)), h('td', { class: 'small' }, String(st.published)),
          h('td', { class: 'small' }, st.toInvoice ? `${st.toInvoice} read${st.toInvoice === 1 ? '' : 's'}${st.due ? ' · ' + money(st.due) : ''}` : '—'),
          h('td', { style: { width: '44px' } }, ibtn('plus', 'Place a read in an episode', x => upcomingMenu(vm, x.currentTarget, e => { vm.place(d.id, e.id); toast(`Read placed in ${vm.code(e)}`); })))))))
        : h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, 'No sponsor deals yet'), h('p', {}, 'Track what each sponsor bought, where the reads go, what has aired and what to invoice.'))];
  }
  function ideasTab() {
    const L = vm.ideaList, Pk = vm.parked, draft = { title: '', kind: 'topic' };
    const addIt = () => { if (!draft.title.trim()) return; vm.addIdea({ title: draft.title.trim(), kind: draft.kind }); };
    const q = h('input', { class: 'inp', placeholder: 'A topic, a guest to ask, an episode idea… (Enter to add)', style: { flex: 1, minWidth: '240px' }, oninput: e => { draft.title = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') addIt(); } });
    return [h('div', { class: 'row wrap', 'data-key': 'iadd', style: { gap: '8px', marginBottom: '10px' } }, q,
        h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => { draft.kind = e.target.value; } }, ShowBook.IDEA_KINDS.map(([k, l]) => h('option', { value: k }, l))),
        h('button', { class: 'btn primary', onclick: addIt }, icon('plus', 14), 'Add idea')),
      Pk.length ? h('div', { class: 'csalert info', 'data-key': 'parked' }, h('b', {}, 'Tangents parked during recordings'),
        Pk.map(({ e, s }) => h('div', { class: 'row', style: { gap: '8px', marginTop: '6px' } }, h('span', { class: 'grow' }, `${s.title} `, h('span', { class: 'muted small' }, `· from ${vm.code(e)}`)),
          h('button', { class: 'btn sm', onclick: () => { vm.keepParked(e.id, s.id); toast('Kept as an idea'); } }, 'Keep as an idea'), h('button', { class: 'btn sm ghost', onclick: () => vm.dismissParked(e.id, s.id) }, 'Dismiss')))) : null,
      h('div', { class: 'row wrap', 'data-key': 'ibar', style: { gap: '8px', marginBottom: '10px' } },
        h('div', { class: 'seg' }, ['Open', 'Used', 'Dropped', ''].map(s => h('button', { class: vm.f.istatus === s ? 'on' : '', onclick: () => vm.setFilter({ istatus: s }) }, s || 'All'))),
        h('input', { class: 'inp', value: vm.f.iq, placeholder: 'Search ideas…', style: { width: '200px' }, oninput: e => vm.setFilter({ iq: e.target.value }) })),
      L.length ? h('div', { class: 'ep-ideas', 'data-key': 'ideas' }, L.map(i => { const from = i.from && vm.episode(i.from), used = i.usedIn && vm.episode(i.usedIn);
        return h('div', { class: 'ep-idea', 'data-key': i.id },
          h('div', { class: 'row', style: { gap: '6px' } }, h('input', { class: 'cell', style: { fontWeight: 600, flex: 1 }, value: i.title, placeholder: 'Idea', oninput: e => vm.setIdea(i.id, 'title', e.target.value) }),
            h('select', { class: 'cell', style: { width: 'auto' }, onchange: e => vm.setIdea(i.id, 'kind', e.target.value) }, ShowBook.IDEA_KINDS.map(([k, l]) => h('option', { value: k, selected: k === i.kind }, l))),
            h('select', { class: 'cell', style: { width: 'auto' }, onchange: e => vm.setIdea(i.id, 'status', e.target.value) }, ShowBook.IDEA_STATUS.map(s => h('option', { selected: s === i.status }, s))),
            ibtn('right', 'Use in an episode', x => upcomingMenu(vm, x.currentTarget, e => { vm.useIdea(i.id, e.id); toast(`Added to ${vm.code(e)}’s rundown`); })),
            ibtn('trash', 'Delete idea', () => vm.removeIdea(i.id), 'danger')),
          h('textarea', { class: 'cell', rows: 1, placeholder: 'Notes, angles, links…', oninput: e => vm.setIdea(i.id, 'notes', e.target.value) }, i.notes),
          from || used ? h('div', { class: 'small muted' }, [from ? `Parked in ${vm.code(from)}` : '', used ? `Used in ${vm.code(used)}` : ''].filter(Boolean).join(' · ')) : null); }))
        : h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, vm.S.ideas.length ? 'Nothing here' : 'No ideas yet'), h('p', {}, 'Park topics, guests to ask and episode ideas here; send one to an episode’s rundown when its time comes.'))];
  }
  function libraryTab() {
    const T = vm.templates, G = vm.segments, cur = vm.cur;
    return [h('h3', { 'data-key': 'th', style: { margin: '0 0 8px' } }, 'Episode templates'),
      h('p', { class: 'small muted', 'data-key': 'tp', style: { marginTop: 0 } }, 'A template is an episode’s format — its rundown shape, sponsor slots, video plan, gear and music cues — to start new episodes from. Use one per kind of episode: interview, solo, panel, live show.'),
      T.length ? h('table', { class: 'tbl', 'data-key': 'tpl' }, h('tbody', {}, T.map(t => h('tr', { 'data-key': t.id },
        h('td', {}, h('input', { class: 'cell', style: { fontWeight: 600 }, value: t.name, oninput: e => vm.setTemplate(t.id, 'name', e.target.value) }), h('div', { class: 'small muted' }, t.desc || ShowBook.summary(t))),
        h('td', { style: { width: '190px' } }, h('button', { class: 'btn sm', onclick: () => newEpisodeDialog(vm, { from: t.id }) }, icon('plus', 13), 'New episode from this')),
        h('td', { style: { width: '44px' } }, ibtn('trash', 'Delete template', async () => { if (await confirmBox(`Delete the template “${t.name}”?`)) vm.removeTemplate(t.id); }, 'danger'))))))
        : null,
      h('button', { class: 'btn', 'data-key': 'tsave', style: { margin: '8px 0 22px' }, onclick: () => { const t = vm.saveTemplate(''); toast(`Saved “${t.name}” — rename it here`); } }, icon('copy', 14), `Save ${vm.code(cur)}’s format as a template`),
      h('h3', { 'data-key': 'sh', style: { margin: '0 0 8px' } }, 'Segment library'),
      h('p', { class: 'small muted', 'data-key': 'sp', style: { marginTop: 0 } }, 'Recurring segments — the cold open, listener mail, the quick-fire round. Save one from any rundown with its ☆ button, then add it to an episode from the rundown’s “From the show” menu.'),
      G.length ? h('table', { class: 'tbl', 'data-key': 'segs' }, h('tbody', {}, G.map(s => h('tr', { 'data-key': s.id },
        h('td', {}, h('input', { class: 'cell', style: { fontWeight: 600 }, value: s.title, oninput: e => vm.setSegment(s.id, 'title', e.target.value) }), s.bullets ? h('div', { class: 'small muted ep-sum' }, s.bullets.split('\n')[0]) : null),
        h('td', { style: { width: '90px' } }, h('input', { class: 'cell', type: 'number', min: 0, step: 0.5, value: s.dur, title: 'Minutes', onchange: e => vm.setSegment(s.id, 'dur', e.target.value) })),
        h('td', { style: { width: '170px' } }, h('button', { class: 'btn sm', onclick: () => { vm.insertSegment(s.id); toast(`Added to ${vm.code(cur)}’s rundown`); } }, icon('plus', 13), `Add to ${vm.code(cur)}`)),
        h('td', { style: { width: '44px' } }, ibtn('trash', 'Remove from the library', () => vm.removeSegment(s.id), 'danger'))))))
        : h('p', { class: 'small muted', 'data-key': 'snone' }, 'No saved segments yet.'),
      ...questionSection()];
  }
  function questionSection() {
    const f = vm.f, Q = vm.questionList({ q: f.qq, tag: f.qtag }), tags = vm.questionTags;
    const add = h('input', { class: 'inp', placeholder: 'Add a question…  (Enter)', onkeydown: e => { if (e.key === 'Enter' && e.target.value.trim()) { if (!vm.addQuestion(e.target.value, f.qtag)) toast('That question is in the bank already', true); else e.target.value = ''; } } });
    return [h('h3', { 'data-key': 'qh', style: { margin: '26px 0 8px' } }, `Question bank${vm.S.questions.length ? ` · ${vm.S.questions.length}` : ''}`),
      h('p', { class: 'small muted', 'data-key': 'qp', style: { marginTop: 0 } }, 'Questions worth asking again — openers, closers, the ones that always get a story. Save a guest’s questions with “Save to bank” on their card, and add from the bank with “Question bank…”. Tag them (comma-separated) to find them by kind.'),
      h('div', { class: 'row', 'data-key': 'qf', style: { gap: '8px', marginBottom: '8px' } },
        h('input', { class: 'inp', style: { maxWidth: '260px' }, placeholder: 'Search questions…', value: f.qq || '', oninput: e => vm.setUi('show', { qq: e.target.value }) }),
        tags.length ? h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setUi('show', { qtag: e.target.value }) }, h('option', { value: '' }, 'All tags'), tags.map(t => h('option', { value: t, selected: t === f.qtag }, t))) : null),
      Q.length ? h('table', { class: 'tbl', 'data-key': 'qs' }, h('tbody', {}, Q.map(q => h('tr', { 'data-key': q.id },
        h('td', {}, h('input', { class: 'cell', value: q.text, oninput: e => vm.setQuestion(q.id, 'text', e.target.value) })),
        h('td', { style: { width: '200px' } }, h('input', { class: 'cell', value: q.tags, placeholder: 'tags', oninput: e => vm.setQuestion(q.id, 'tags', e.target.value) })),
        h('td', { class: 'small muted', style: { width: '80px' } }, q.uses ? `asked ${q.uses}×` : ''),
        h('td', { style: { width: '44px' } }, ibtn('trash', 'Remove from the bank', () => vm.removeQuestion(q.id), 'danger'))))))
        : h('p', { class: 'small muted', 'data-key': 'qnone' }, vm.S.questions.length ? 'Nothing matches.' : 'No questions saved yet.'),
      h('div', { 'data-key': 'qadd', style: { marginTop: '8px', maxWidth: '640px' } }, add)];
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
    morph(wrap, [pageShell('Show & episodes', 'Every episode of the show, and what the show keeps across them: guests, sponsors, ideas and templates.',
      h('button', { class: 'btn', onclick: settings }, icon('gear', 15), 'Numbering & schedule'),
      h('button', { class: 'btn primary', onclick: () => newEpisodeDialog(vm) }, icon('plus', 15), 'New episode')),
      L.length ? h('div', { class: 'csalert info', 'data-key': 'combine' }, `${L.length} other project${L.length === 1 ? ' is' : 's are'} in this series. `, h('a', { href: '#', onclick: e => { e.preventDefault(); combineDialog(vm); } }, 'Combine them into this show')) : null,
      h('div', { class: 'sum', 'data-key': 'sum', style: { marginBottom: '12px' } },
        h('div', {}, h('span', {}, 'Episodes'), h('b', {}, String(St.episodes))), h('div', {}, h('span', {}, 'In production'), h('b', {}, String(St.inProgress))),
        h('div', {}, h('span', {}, 'Published'), h('b', {}, String(St.published))),
        h('div', {}, h('span', {}, 'Next release'), h('b', { style: { fontSize: '17px' } }, Pl.next ? `${vm.code(Pl.next)} · ${Pl.next.release}` : '—'))),
      h('div', { class: 'row wrap', 'data-key': 'bar', style: { marginBottom: '12px', gap: '8px' } },
        ...[[['board', 'Board'], ['list', 'List'], ['calendar', 'Calendar']],
          [['guests', `Guests${vm.S.guests.length ? ` (${vm.S.guests.length})` : ''}`], ['deals', `Sponsors${vm.S.deals.length ? ` (${vm.S.deals.length})` : ''}`], ['ideas', `Ideas${vm.openIdeas.length ? ` (${vm.openIdeas.length})` : ''}`], ['library', 'Library'], ['hosts', `Hosts (${vm.roster.length})`]],
          [['bin', `Bin${vm.bin.length ? ` (${vm.bin.length})` : ''}`]]].map(G => h('div', { class: 'seg' }, G.map(([k, l]) => h('button', { class: tab === k ? 'on' : '', onclick: () => vm.setTab(k) }, l)))),
        tab === 'board' || tab === 'list' ? [
          h('input', { class: 'inp', value: vm.f.q, placeholder: 'Search episodes…', style: { width: '200px' }, oninput: e => vm.setFilter({ q: e.target.value }) }),
          h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setFilter({ kind: e.target.value }) }, h('option', { value: '' }, 'All kinds'), ShowModel.KINDS.map(([k, l]) => h('option', { value: k, selected: k === vm.f.kind }, l))),
          vm.S.numbering === 'seasons' ? h('select', { class: 'inp', style: { width: 'auto' }, onchange: e => vm.setFilter({ season: +e.target.value }) }, h('option', { value: 0 }, 'All seasons'), vm.seasons.map(s => h('option', { value: s, selected: s === +vm.f.season }, 'Season ' + s))) : null,
          h('span', { class: 'grow' }), h('span', { class: 'small muted' }, vm.countText)] : null),
      h('div', { 'data-key': 'body:' + tab }, tab === 'list' ? listTab() : tab === 'calendar' ? calendarTab() : tab === 'guests' ? guestsTab() : tab === 'deals' ? dealsTab() : tab === 'ideas' ? ideasTab() : tab === 'library' ? libraryTab() : tab === 'hosts' ? hostsTab() : tab === 'bin' ? binTab() : boardTab())]);
  }
  return bindView(vm, draw);
};
