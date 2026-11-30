'use strict';
/* Writing tools — Story & treatment, Beat board, Characters, corkboard storylines: model and view-model tests */
const wrProject = () => {
  const P = fakeProject({ mode: 'screenplay', meta: { logline: '' }, settings: {}, sceneMeta: {} });
  P.blocks = [
    { id: 's1', type: 'scene', text: 'INT. CINEMA - NIGHT' }, { id: 'c1', type: 'character', text: 'THEO' }, { id: 'd1', type: 'dialogue', text: 'We are closed?' },
    { id: 'c2', type: 'character', text: 'MARGOT (V.O.)' }, { id: 'p2', type: 'paren', text: '(quietly)' }, { id: 'd2', type: 'dialogue', text: 'Forty years, you would think' },
    { id: 's2', type: 'scene', text: 'EXT. ALLEY - NIGHT' }, { id: 'a2', type: 'action', text: 'Rain.' }, { id: 'c3', type: 'character', text: 'THEO' }, { id: 'd3', type: 'dialogue', text: 'Hello' },
  ];
  return P;
};
const wrScenes = P => { const out = []; P.blocks.forEach((b, i) => { if (b.type === 'scene') out.push({ id: b.id, idx: i, num: String(out.length + 1), label: b.text, act: '', chars: new Map(), color: (P.sceneMeta[b.id] || {}).color || '' }); else if (b.type === 'character' && out.length) out[out.length - 1].chars.set(CharactersModel.key(b.text), 1); }); return out; };

test('story: fields, logline shared with the pitch, completeness', () => {
  const SM = StoryModel, P = wrProject();
  eq([SM.set(P, 'logline', 'A projectionist…'), P.meta.logline, SM.get(P, 'logline')], [true, 'A projectionist…', 'A projectionist…'], 'the logline lives in meta');
  eq([SM.set(P, 'theme', 'Memory'), SM.get(P, 'theme'), SM.set(P, 'zz', 'x')], [true, 'Memory', false]);
  const c = SM.completeness(P); eq([c.done, c.total, c.missing.includes('Synopsis')], [2, SM.FIELDS.length, true]);
  eq(SM.words('  one two   three '), 3);
});

test('story: outline and treatment from the scene synopses', () => {
  const SM = StoryModel, P = wrProject(); P.sceneMeta.s1 = { synopsis: 'Theo arrives.' };
  const sc = wrScenes(P); sc[1].act = 'ACT TWO';
  const o = SM.outline(P, sc); eq([o.length, o[0].scenes[0].synopsis, o[0].scenes[0].chars, o[1].act], [2, 'Theo arrives.', ['THEO', 'MARGOT'], 'ACT TWO']);
  SM.set(P, 'logline', 'L'); const T = SM.treatment(P, sc);
  eq([T.acts.length, T.acts[0].paras, T.missing], [1, ['Theo arrives.'], 1], 'scenes without a synopsis are counted, not printed');
  eq(SM.treatmentText(T), 'TEST\n\nL\n\nTheo arrives.\n');
});

test('story: daily goal, streak, history and sprints', () => {
  const SM = StoryModel, P = wrProject();
  eq([SM.setGoal(P, 500), SM.setGoal(P, 0), P.writing.goal], [true, false, 500]);
  eq([SM.addDays('2026-03-01', -1), SM.addDays('2026-12-31', 1)], ['2026-02-28', '2027-01-01']);
  SM.markDay(P, 1000, '2026-03-01'); eq(SM.markDay(P, 1000, '2026-03-01'), false, 'nothing new');
  SM.markDay(P, 1600, '2026-03-01'); SM.markDay(P, 1600, '2026-03-02'); SM.markDay(P, 2200, '2026-03-02');
  SM.markDay(P, 2200, '2026-03-03'); SM.markDay(P, 2000, '2026-03-03'); SM.markDay(P, 2100, '2026-03-03');
  eq([SM.written(P, '2026-03-01'), SM.written(P, '2026-03-02'), SM.written(P, '2026-03-03')], [600, 600, 100], 'a cut resets the day’s start, never goes negative');
  eq(SM.progress(P, '2026-03-03'), { words: 100, goal: 500, pct: 20, met: false });
  eq([SM.streak(P, '2026-03-03'), SM.streak(P, '2026-03-02'), SM.streak(P, '2026-03-05')], [2, 2, 0], 'today not met yet still counts the run up to yesterday');
  eq(SM.history(P, '2026-03-03', 3).map(d => d.words), [600, 600, 100]);
  SM.addSprint(P, { at: 1, mins: 15, words: 300 }); SM.addSprint(P, { at: 2, mins: 10, words: 100 });
  eq(SM.sprintStats(P), { count: 2, wpm: 16, best: 300 });
});

test('beats: cards, arrows, layout, templates and sending to the script', () => {
  const BM = BeatsModel, P = wrProject();
  const a = BM.add(P, { title: 'Meet', x: 10.4, y: 20 }), b = BM.add(P, { title: 'Lose', color: 'red' });
  eq([a.x, b.color, BM.items(P).length], [10, '', 2]);
  eq([BM.update(P, a.id, { text: 'They meet', color: '#30a46c' }), BM.update(P, a.id, { text: 'They meet' }), a.color], [true, false, '#30a46c']);
  const l = BM.link(P, a.id, b.id, 'causes'); eq([!!l, BM.link(P, b.id, a.id), BM.link(P, a.id, a.id)], [true, null, null], 'one arrow per pair, never to itself');
  eq([BM.setLinkLabel(P, l.id, 'so'), BM.links(P)[0].label], [true, 'so']);
  const d = BM.duplicate(P, a.id); eq([d.title, d.x, d.y], ['Meet', 34, 44]);
  eq(BM.remove(P, b.id) && BM.links(P).length, 0, 'arrows go with the beat');
  eq(BM.nextSpot(P).x > a.x, true);
  BM.tidy(P, 5); eq(BM.ordered(P).map(x => [x.x, x.y]), [[40, 40], [288, 40]]);
  const made = BM.fromTemplate(P, CardsModel.STRUCTURES.three, 5); eq([made.length, BM.links(P).length, made[0].y > 40], [7, 6, true], 'template beats are chained in order, below the board');
  const fx = { newBlock: (P, t) => ({ id: 'n' + t, type: t, text: '' }), defType: () => 'action' };
  const head = BM.toScene(P, a.id, null, fx);
  eq([head.text, P.blocks.slice(-2).map(x => x.type), P.sceneMeta[head.id].synopsis, a.sceneId], ['MEET', ['scene', 'action'], 'They meet', head.id]);
  eq([BM.prune(P, new Set()), a.sceneId], [1, '']);
});

test('characters: profiles, script numbers, relationships', () => {
  const CM = CharactersModel, P = wrProject();
  eq([CM.key("theo (cont'd)"), CM.key('MARGOT ^')], ['THEO', 'MARGOT']);
  const st = CM.stats(P.blocks);
  eq(st.get('THEO'), { speeches: 2, words: 4, scenes: [1, 2], first: 1, last: 2 });
  eq(st.get('MARGOT'), { speeches: 1, words: 5, scenes: [1], first: 1, last: 1 }, 'parentheticals do not break a speech');
  eq(CM.sync(P, ['THEO', 'Margot', 'THEO']), 2);
  const theo = CM.byName(P, 'theo'), mar = CM.byName(P, 'MARGOT');
  eq([CM.update(P, theo.id, { role: 'Protagonist', want: 'The reel' }), CM.update(P, theo.id, { role: 'Wizard' }), theo.role], [true, false, 'Protagonist']);
  eq(CM.update(P, theo.id, { name: 'margot' }), false, 'names stay unique');
  const r = CM.relate(P, theo.id, mar.id, 'family', 'grandfather’s friend');
  eq([r.kind, CM.relate(P, mar.id, theo.id), CM.relsOf(P, mar.id)[0].other.name], ['family', null, 'THEO']);
  CM.updateRel(P, r.id, { kind: 'nonsense' }); eq(r.kind, 'other');
  const ro = CM.roster(P); eq(ro.map(x => [x.name, x.share]), [['MARGOT', 55.6], ['THEO', 44.4]], 'most dialogue first, with share of all dialogue');
  CM.add(P, 'GHOST'); eq(CM.roster(P).map(x => x.name), ['MARGOT', 'THEO', 'GHOST'], 'silent profiles are listed too');
  eq(CM.sharedScenes(P, 'THEO', wrScenes(P)), [{ name: 'MARGOT', scenes: 1 }]);
  eq([CM.autoPlace(P), theo.x != null, CM.autoPlace(P)], [true, true, false]);
  eq([CM.remove(P, mar.id), CM.rels(P).length], [true, 0]);
});

test('cards: storylines, plot grid and filters', () => {
  const CRM = CardsModel, P = wrProject(), sc = wrScenes(P);
  const A = CRM.addLine(P), B = CRM.addLine(P, 'Romance');
  eq([A.name, B.name, B.color !== A.color], ['A story', 'Romance', true]);
  eq([CRM.toggleLine(P, 's1', A.id), CRM.toggleLine(P, 's1', B.id), CRM.toggleLine(P, 's2', B.id), CRM.toggleLine(P, 's1', A.id), CRM.toggleLine(P, 's1', 'zz')], [true, true, true, false, false]);
  eq(CRM.linesOf(P, 's1').map(l => l.name), ['Romance']);
  eq(CRM.grid(P, sc).map(r => [r.line.name, r.cells, r.count]), [['A story', [false, false], 0], ['Romance', [true, true], 2]]);
  eq([CRM.filterScenes(P, sc, { line: B.id }).length, CRM.filterScenes(P, sc, { char: 'MARGOT' }).map(s => s.id)], [2, ['s1']]);
  eq([CRM.updateLine(P, A.id, { name: ' Heist ', color: 'blue' }), A.name, A.color], [true, 'Heist', '#0091ff']);
  CRM.removeLine(P, B.id); eq([CRM.lines(P).length, 'lines' in P.sceneMeta.s1], [1, false], 'removed from every scene');
});
