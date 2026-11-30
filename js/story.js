'use strict';
/* ===================================================================
   Story & treatment — VIEW. Development (logline, premise, theme,
   genre, tone, comparables, audience, synopsis), the outline and the
   treatment built from scene synopses, and writing goals & sprints.
   Rules: js/models/story.model.js; screen state and commands:
   js/viewmodels/story.vm.js. The sprint timer (Sprint) floats above
   every screen of the project while it runs.
   =================================================================== */

Views.story = function (root) {
  const vm = new StoryVM(), P = () => vm.P;
  vm.markToday();
  root.parentElement.classList.remove('noscroll');
  const page = h('div', { class: 'page story-page' });
  root.append(page);
  const field = f => {
    const ta = h('textarea', { class: 'inp auto', rows: f.rows, placeholder: f.hint, 'aria-label': f.label, value: f.value,
      oninput: e => { vm.set(f.k, e.target.value); autosize(e.target); const c = e.target.closest('.sf').querySelector('.wc'); if (c) c.textContent = wc(e.target.value); } });
    const wc = v => { const n = StoryModel.words(v); return n ? `${n} word${n === 1 ? '' : 's'}` : ''; };
    return h('div', { class: 'sf sf-' + f.k, 'data-key': f.k }, h('div', { class: 'sf-h' }, h('label', { class: 'lbl' }, f.label), h('span', { class: 'wc small muted' }, wc(f.value))),
      f.rows === 1 ? h('input', { class: 'inp', placeholder: f.hint, 'aria-label': f.label, value: f.value, oninput: e => vm.set(f.k, e.target.value) }) : ta);
  };
  const open = id => { UI.scene = id; location.hash = `#/p/${P().id}/script`; };

  function develop() {
    const F = Object.fromEntries(vm.fields.map(f => [f.k, f])), c = vm.completeness;
    return h('div', { class: 'story-dev', 'data-key': 'dev' },
      h('div', { class: 'story-main' },
        h('div', { class: 'card story-card' }, field(F.logline), field(F.premise), field(F.theme)),
        h('div', { class: 'card story-card story-facts' }, field(F.genre), field(F.tone), field(F.comps), field(F.audience)),
        h('div', { class: 'card story-card' }, field(F.synopsis))),
      h('aside', { class: 'story-side' },
        h('div', { class: 'card story-card' }, h('div', { class: 'lbl' }, 'Development pack'),
          h('div', { class: 'meter' }, h('i', { style: { width: Math.round(c.done / c.total * 100) + '%' } })),
          h('div', { class: 'small muted', style: { margin: '6px 0 10px' } }, `${c.done} of ${c.total} written`),
          h('ul', { class: 'checklist' }, vm.fields.map(f => h('li', { class: f.value.trim() ? 'done' : '' }, icon(f.value.trim() ? 'check' : 'minus', 14), f.label)))),
        h('div', { class: 'card story-card' }, h('div', { class: 'lbl' }, 'Where this goes'),
          h('p', { class: 'small muted', style: { margin: '6px 0 10px' } }, 'The logline is shared with the pitch deck. The synopsis and scene synopses become the treatment.'),
          h('div', { class: 'row wrap' }, h('a', { class: 'btn sm', href: `#/p/${P().id}/pitch` }, icon('deck', 14), 'Pitch deck'), h('button', { class: 'btn sm', onclick: () => vm.setTab('treatment') }, icon('file', 14), 'Treatment')))));
  }

  function outline() {
    const O = vm.outline;
    if (!O.length) return h('div', { class: 'empty', 'data-key': 'none' }, h('h3', {}, 'No scenes yet'), h('p', {}, 'Write scenes in the script, or lay out beats on the Beat board and send them to the script.'));
    return h('div', { class: 'story-outline', 'data-key': 'outline' }, O.map((g, gi) => h('section', { class: 'ol-act', 'data-key': 'act' + gi },
      g.act ? h('h3', { class: 'ol-act-h' }, g.act) : null,
      g.scenes.map(s => h('div', { class: 'ol-row', 'data-key': s.id },
        h('button', { class: 'ol-num', title: 'Open in the script', onclick: () => open(s.id) }, s.num),
        h('div', { class: 'ol-body' }, h('div', { class: 'ol-head' }, s.heading || '(untitled scene)'),
          h('textarea', { class: 'inp auto ol-syn', rows: 1, placeholder: 'What happens — and what changes — in this scene…', value: s.synopsis, oninput: e => { vm.setSynopsis(s.id, e.target.value); autosize(e.target); } }),
          s.chars.length ? h('div', { class: 'ol-chars' }, s.chars.map(n => h('span', { class: 'pill' }, n))) : null))))));
  }

  function treatment() {
    const T = vm.treatment;
    return h('div', { class: 'story-treat', 'data-key': 'treat' },
      h('div', { class: 'card story-card' }, h('label', { class: 'lbl' }, 'Opening (optional)'),
        h('textarea', { class: 'inp auto', rows: 3, placeholder: 'Set the world and tone before the story begins…', value: vm.intro, oninput: e => { vm.setIntro(e.target.value); autosize(e.target); } }),
        T.missing ? h('p', { class: 'small muted', style: { margin: '8px 0 0' } }, `${T.missing} scene${T.missing === 1 ? ' has' : 's have'} no synopsis yet, so ${T.missing === 1 ? 'it is' : 'they are'} left out. `, h('a', { href: '#', onclick: e => { e.preventDefault(); vm.setTab('outline'); } }, 'Fill them in on the Outline')) : null),
      h('article', { class: 'doc treat-doc' }, h('h1', {}, T.title), T.logline ? h('p', { class: 'treat-log' }, T.logline) : null, vm.intro ? h('p', {}, vm.intro) : null,
        T.acts.length ? T.acts.map(a => [a.act ? h('h2', {}, a.act) : null, a.paras.map(p => h('p', {}, p))]) : h('p', { class: 'muted' }, 'Write scene synopses on the Outline (or the Corkboard) and the treatment writes itself here.')));
  }

  function goals() {
    const pr = vm.progress, ss = vm.sprintStats, hist = vm.history, max = Math.max(vm.goal, ...hist.map(d => d.words)) || 1;
    const R = 34, C = 2 * Math.PI * R;
    return h('div', { class: 'story-goals', 'data-key': 'goals' },
      h('div', { class: 'goal-row' },
        h('div', { class: 'card goal-today' + (pr.met ? ' met' : '') },
          h('span', { class: 'ring', html: `<svg viewBox="0 0 80 80" width="92" height="92" aria-hidden="true"><circle cx="40" cy="40" r="${R}" class="rt"/><circle cx="40" cy="40" r="${R}" class="rv" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pr.pct / 100)}"/></svg>` }),
          h('div', {}, h('div', { class: 'lbl' }, 'Today'), h('div', { class: 'big' }, pr.words.toLocaleString(), h('span', { class: 'muted' }, ` / ${pr.goal.toLocaleString()} words`)),
            h('div', { class: 'small muted' }, pr.met ? 'Goal met — nice work.' : `${(pr.goal - pr.words).toLocaleString()} to go`))),
        h('div', { class: 'card goal-tile' }, h('div', { class: 'lbl' }, 'Streak'), h('div', { class: 'big' }, String(vm.streak), h('span', { class: 'muted' }, vm.streak === 1 ? ' day' : ' days')), h('div', { class: 'small muted' }, 'Days in a row at goal')),
        h('div', { class: 'card goal-tile' }, h('div', { class: 'lbl' }, 'Script'), h('div', { class: 'big' }, vm.words.toLocaleString(), h('span', { class: 'muted' }, ' words')), h('div', { class: 'small muted' }, 'All drafts so far')),
        h('div', { class: 'card goal-tile' }, h('div', { class: 'lbl' }, 'Daily goal'),
          h('div', { class: 'row' }, h('input', { class: 'inp', type: 'number', min: 50, step: 50, value: vm.goal, style: { width: '110px' }, 'aria-label': 'Daily word goal', onchange: e => { if (!vm.setGoal(e.target.value)) toast('Pick a goal between 1 and 100,000 words.', true); } }), h('span', { class: 'small muted' }, 'words')),
          h('div', { class: 'small muted', style: { marginTop: '6px' } }, 'Counted from the script, per day'))),
      h('div', { class: 'card story-card' }, h('div', { class: 'row', style: { marginBottom: '10px' } }, h('div', { class: 'lbl', style: { margin: 0 } }, 'Last 14 days'), h('span', { class: 'grow' }), h('span', { class: 'small muted' }, 'The line is your daily goal')),
        h('div', { class: 'hist' }, h('i', { class: 'hist-goal', style: { bottom: (vm.goal / max * 100) + '%' } }),
          hist.map(d => h('div', { class: 'hb' + (d.met ? ' met' : '') + (d.day === vm.today ? ' today' : ''), title: `${d.day}: ${d.words.toLocaleString()} words` }, h('i', { style: { height: Math.max(d.words ? 3 : 0, d.words / max * 100) + '%' } }), h('span', {}, d.day.slice(8)))))),
      h('div', { class: 'card story-card' }, h('div', { class: 'row wrap', style: { marginBottom: '10px' } }, h('div', { class: 'lbl', style: { margin: 0 } }, 'Writing sprint'), h('span', { class: 'grow' }),
          ss.count ? h('span', { class: 'small muted' }, `${ss.count} sprint${ss.count === 1 ? '' : 's'} · ${ss.wpm} words/min · best ${ss.best.toLocaleString()}`) : null),
        h('p', { class: 'small muted', style: { margin: '0 0 10px' } }, 'A timed burst of writing. The timer floats over the script so you can keep typing; words are counted from the script when it ends.'),
        h('div', { class: 'row wrap' }, [10, 15, 25, 45, 60].map(m => h('button', { class: 'btn' + (m === 25 ? ' primary' : ''), onclick: () => { Sprint.start(m); location.hash = `#/p/${P().id}/script`; } }, icon('timer', 15), `${m} min`))),
        vm.sprints.length ? h('table', { class: 'tbl', style: { marginTop: '12px' } }, h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'Minutes'), h('th', {}, 'Words'), h('th', {}, 'Pace'))),
          h('tbody', {}, vm.sprints.slice(0, 8).map((s, i) => h('tr', { 'data-key': 'sp' + s.at + i }, h('td', {}, new Date(s.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })), h('td', {}, String(s.mins)), h('td', {}, s.words.toLocaleString()), h('td', {}, `${Math.round(s.words / s.mins * 10) / 10}/min`))))) : null));
  }

  function printOut() {
    const tab = vm.tab;
    if (tab === 'treatment') { const T = vm.treatment; printNode(h('div', { class: 'print-doc treat-print' }, h('h1', {}, T.title), h('div', { class: 'sub' }, 'Treatment' + (P().meta.author ? ' · ' + P().meta.author : '')), T.logline ? h('p', {}, h('i', {}, T.logline)) : null, vm.intro ? h('p', {}, vm.intro) : null, T.acts.map(a => [a.act ? h('h2', {}, a.act) : null, a.paras.map(p => h('p', {}, p))]))); return; }
    if (tab === 'outline') { printNode(h('div', { class: 'print-doc' }, h('h1', {}, P().title), h('div', { class: 'sub' }, 'Scene outline'), vm.outline.map(g => [g.act ? h('h2', {}, g.act) : null, h('table', {}, h('tbody', {}, g.scenes.map(s => h('tr', {}, h('td', { style: { width: '32pt', fontWeight: 700 } }, s.num), h('td', {}, h('b', {}, s.heading), h('div', {}, s.synopsis))))))]))); return; }
    printNode(h('div', { class: 'print-doc' }, h('h1', {}, P().title), h('div', { class: 'sub' }, 'Story development'), vm.fields.filter(f => f.value.trim()).map(f => [h('h2', {}, f.label), h('p', { style: { whiteSpace: 'pre-wrap' } }, f.value)])));
  }

  function draw() {
    const tab = vm.tab;
    morph(page, [
      h('div', { class: 'page-h', 'data-key': 'h' }, h('h2', {}, 'Story & treatment'), h('span', { class: 'grow' }),
        tab === 'treatment' ? [h('button', { class: 'btn', onclick: async () => { try { await navigator.clipboard.writeText(vm.treatmentText); toast('Treatment copied'); } catch (e) { toast('Could not copy — use Download instead.', true); } } }, icon('copy', 15), 'Copy'),
          h('button', { class: 'btn', onclick: () => { download(slug(P().title) + '-treatment.txt', vm.treatmentText); toast('Treatment downloaded'); } }, icon('download', 15), 'Download')] : null,
        tab !== 'goals' ? h('button', { class: 'btn', onclick: printOut }, icon('print', 15), 'Print') : null),
      h('div', { class: 'tabs', role: 'tablist', 'data-key': 'tabs' }, StoryVM.TABS.map(([k, l, ic]) => h('button', { class: tab === k ? 'on' : '', role: 'tab', 'aria-selected': String(tab === k), onclick: () => vm.setTab(k) }, icon(ic, 15), ' ', l))),
      tab === 'outline' ? outline() : tab === 'treatment' ? treatment() : tab === 'goals' ? goals() : develop()]);
    autosizeAll(page);
  }
  return bindView(vm, draw);
};

/* ---------- the sprint timer: floats above the project until it ends ---------- */
const Sprint = {
  s: null, el: null, iv: 0,
  words: () => Store.P ? ScriptModel.stats(Store.P).words : 0,
  async start(mins) {
    if (!Store.P) return;
    if (Sprint.s && !(await confirmBox('A sprint is already running. End it and start a new one?', 'Start new sprint', 'Sprint running'))) return;
    Sprint.stop(false);
    Sprint.s = { pid: Store.P.id, mins, end: Date.now() + mins * 60000, w0: Sprint.words(), at: Date.now(), paused: 0 };
    Sprint.el = h('div', { class: 'sprint', role: 'timer', 'aria-live': 'off' }); document.body.append(Sprint.el);
    Sprint.iv = setInterval(Sprint.tick, 1000); Sprint.tick();
    toast(`${mins}-minute sprint started — go!`);
  },
  pause() { const s = Sprint.s; if (!s) return; if (s.paused) { s.end += Date.now() - s.paused; s.paused = 0; } else s.paused = Date.now(); Sprint.tick(); },
  tick() {
    const s = Sprint.s; if (!s) return;
    if (!Store.P || Store.P.id !== s.pid) return Sprint.stop(true);
    const now = s.paused || Date.now(), left = Math.max(0, s.end - now), w = Math.max(0, Sprint.words() - s.w0);
    const mm = Math.floor(left / 60000), ss = Math.floor(left / 1000) % 60, pct = 100 - left / (s.mins * 600);
    morph(Sprint.el, [h('span', { class: 'sp-ic' }, icon('timer', 16)), h('b', { class: 'sp-t' }, `${mm}:${String(ss).padStart(2, '0')}`),
      h('span', { class: 'sp-w' }, `${w.toLocaleString()} words`), h('i', { class: 'sp-bar' }, h('i', { style: { width: Math.min(100, pct) + '%' } })),
      h('button', { class: 'icon-btn', title: s.paused ? 'Resume' : 'Pause', onclick: Sprint.pause }, icon(s.paused ? 'play' : 'pause', 15)),
      h('button', { class: 'icon-btn', title: 'End the sprint now', onclick: () => Sprint.stop(true) }, icon('x', 15))]);
    if (!s.paused && left <= 0) Sprint.stop(true);
  },
  /** end it; `record`: keep the result (words counted from the script) */
  stop(record) {
    const s = Sprint.s; clearInterval(Sprint.iv); Sprint.iv = 0; if (Sprint.el) Sprint.el.remove(); Sprint.el = null; Sprint.s = null;
    if (!s || !record || !Store.P || Store.P.id !== s.pid) return;
    const ms = Math.min((s.paused || Date.now()) - s.at, s.mins * 60000), mins = Math.max(1, Math.round(ms / 60000)), w = Math.max(0, Sprint.words() - s.w0);
    if (!w && ms < 60000) { toast('Sprint ended'); return; }   // a false start isn't worth keeping
    new StoryVM().addSprint({ at: s.at, mins, words: w }); toast(`Sprint done: ${w.toLocaleString()} words in ${mins} min`);
  },
};
/* the day's word count is noted while a project is open, so goals count what was written today */
setInterval(() => { try { if (Store.P && Store.P.mode !== 'photo') new StoryVM().markToday(); } catch (e) { } }, 60000);
document.addEventListener('visibilitychange', () => { try { if (document.visibilityState === 'hidden' && Store.P && Store.P.mode !== 'photo') new StoryVM().markToday(); } catch (e) { } });
