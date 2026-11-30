'use strict';
/* Podcast post-production & publishing: guest kit, track sheet, transcript, chapters, clips, publish checklist, question bank */
const PP = PodPost;
const ppPd = (o = {}) => PP.ensure(Object.assign(PodcastModel.blank(), o));

test('podcast post: the remote guest kit', () => {
  const pd = ppPd({ rundown: [pcSeg('a', 'Intro', 3), pcSeg('b', 'The big one', 20, { guestId: 'g1' }), pcSeg('c', 'Sponsor read', 1, { sponsorId: 's' })] });
  const g = PodcastModel.guest({ id: 'g1', name: 'Ann Lee', link: 'https://studio.example/ann', timeZone: 'CET', questions: '1. Why radio?\n2. What next?', release: 'Signed' });
  pd.guests.push(g);
  eq([PP.questionLines(g.questions), PP.guestTopics(pd, g)], [['Why radio?', 'What next?'], ['The big one']]);
  const k = PP.guestKit(pd, g, { show: 'Signal', episode: '#4', date: '2026-12-03', time: '18:00', hosts: ['Bo', 'Cy'], length: 45, topics: PP.guestTopics(pd, g), questions: true });
  eq([/^Hi Ann,/.test(k), k.includes('2026-12-03 at 18:00 (your time zone noted as CET'), k.includes('Bo and Cy'), k.includes('1. Why radio?'), k.includes('release'), k.includes('Thumb')], [true, true, true, true, false, false]);
  g.release = 'Needed'; pd.medium = 'video';
  const v = PP.guestKit(pd, g, {}); eq([v.includes('SOUND & PICTURE'), v.includes('appearance (audio & video) release'), v.includes('Why radio')], [true, true, false]);
  g.rundownless = 1; eq(PP.guestTopics(ppPd({ rundown: [pcSeg('x', 'Chat', 5), pcSeg('y', 'Ad read: Acme', 1)] }), g), ['Chat'], 'without linked segments: every topic but the ads');
});

test('podcast post: the track sheet and notes from the recording', () => {
  const pd = ppPd({ medium: 'video' }); pd.guests.push(PodcastModel.guest({ name: 'Ann', link: 'x' }), PodcastModel.guest());
  PodcastModel.starterCameras(pd);
  const made = PP.fillTracks(pd, [{ who: 'Bo', role: 'Host', source: 'SM7B' }, { who: 'ann', role: 'Host' }]);
  eq(made.map(t => [t.who, t.role]), [['Bo', 'Host'], ['ann', 'Host'], ['Cam A', 'Camera'], ['Cam B', 'Camera'], ['Cam C', 'Camera']], 'names are matched once; placeholder guests are skipped');
  eq(PP.fillTracks(pd, [{ who: 'Bo' }]).length, 0);
  const t = pd.tracks[0];
  eq([PP.setTrack(pd, t.id, 'status', 'Lost'), PP.setTrack(pd, t.id, 'status', 'Synced'), PP.setTrack(pd, t.id, 'id', 'x'), PP.trackStats(pd).Synced], [false, true, false, 1]);
  const marks = [{ time: 90, label: 'Door slam', kind: 'problem' }, { time: 5, label: 'Clap', kind: 'sync' }, { time: 40, label: 'Cam B', kind: 'cam' }, { time: 60, label: 'Started: Intro', kind: 'segment' }];
  eq(PP.editNotes(marks).map(m => [m.time, m.what]), [[5, 'Sync'], [90, 'Problem']]);
  const sheet = PP.trackSheet('Ep', pd, marks);
  eq([sheet.includes('1. Bo — Host [Synced]'), sheet.includes('Source: SM7B'), sheet.includes('[01:30] Problem: Door slam')], [true, true, true]);
  eq([PP.csv(pd).length, PP.removeTrack(pd, t.id), pd.tracks.length], [6, true, 4]);
});

test('podcast post: reading transcripts', () => {
  const srt = '1\n00:00:01,000 --> 00:00:04,000\nAnn: Welcome to the show.\n\n2\n00:00:04,500 --> 00:00:06,000\nIt is good to be here.\n\n3\n00:00:06,500 --> 00:00:09,000\nBo: Thanks, um, Ann.\n';
  const a = PP.parseTranscript(srt);
  eq(a.map(l => [l.t, l.end, l.who, l.text]), [[1, 6, 'Ann', 'Welcome to the show. It is good to be here.'], [6.5, 9, 'Bo', 'Thanks, um, Ann.']], 'a speaker’s cues join up');
  const vtt = 'WEBVTT\n\n00:01.000 --> 00:03.000\n<v Ann Lee>Hello there\n\n00:03.000 --> 00:05.000\n<v Bo>Hi!';
  eq(PP.parseTranscript(vtt).map(l => [l.t, l.who, l.text]), [[1, 'Ann Lee', 'Hello there'], [3, 'Bo', 'Hi!']]);
  const txt = '[00:00:05] Ann: First line.\n00:01:10 Bo: Second.\nAnn (02:00): Third.\nCy: No time here.\n\nAnn Lee  03:15\nA paragraph\nthat runs on.\n\nJust prose.';
  eq(PP.parseTranscript(txt).map(l => [l.t, l.who, l.text]), [[5, 'Ann', 'First line.'], [70, 'Bo', 'Second.'], [120, 'Ann', 'Third.'], [null, 'Cy', 'No time here.'], [195, 'Ann Lee', 'A paragraph that runs on.'], [null, '', 'Just prose.']]);
  eq([PP.parseTime('1:02:03'), PP.parseTime('2:03.5'), PP.parseTime('90'), PP.parseTime('soon')], [3723, 123.5, 90, null]);
});

test('podcast post: transcript tools', () => {
  const pd = ppPd();
  eq(PP.setTranscript(pd, '', 'x'), null);
  const tr = PP.setTranscript(pd, '[00:00] Speaker 1: Um, hello hello everyone.\n[00:10] Speaker 2: Hi.\n[00:12] Speaker 1: So, uh, today we talk radio.\n[06:00] Speaker 2: Back after the break with the mailbag.', 'ep.txt', 7);
  eq([tr.lines.length, tr.name, PP.speakers(tr)], [4, 'ep.txt', ['Speaker 1', 'Speaker 2']]);
  eq([PP.renameSpeaker(tr, 'Speaker 1', 'Ann'), PP.speakers(tr)], [2, ['Ann', 'Speaker 2']]);
  eq(PP.talkTime(tr).map(r => [r.who, r.words, r.sec]), [['Ann', 10, 358], ['Speaker 2', 8, 2]]);
  eq(PP.search(tr, 'RADIO').length, 1);
  eq(PP.clean('Um, hello hello everyone. So, uh, today'), 'Hello everyone. So, today');
  eq(PP.transcriptText(tr, { times: true, clean: true }).split('\n\n')[0], '[00:00] Ann: Hello everyone.');
  const s = PP.srt(tr).split('\n');
  eq([s[0], s[1], s[2]], ['1', '00:00:00,000 --> 00:00:10,000', 'Ann: Um, hello hello everyone.']);
  eq(PP.chaptersFromTranscript(tr, 300), [{ sec: 0, title: 'Intro' }, { sec: 360, title: 'Back after the break with the…' }]);
  eq([PP.setLine(tr, tr.lines[1].id, 't', '0:11'), tr.lines[1].t, PP.setLine(tr, tr.lines[1].id, 'id', 'z')], [true, 11, false]);
});

test('podcast post: chapters you can edit', () => {
  const pd = ppPd({ rundown: [pcSeg('a', 'Intro', 1), pcSeg('b', 'Main', 10), pcSeg('c', 'Outro', 2)] });
  eq(PP.chapters(pd).source, 'planned');
  PP.editChapters(pd);
  eq([PP.chapters(pd).source, pd.chapters.map(c => c.sec)], ['edited', [0, 60, 660]]);
  eq([PP.setChapter(pd, 1, 'sec', '0:05'), PP.setChapter(pd, 1, 'sec', 'later'), PP.chapterProblems(PP.chapters(pd).list, true)], [true, false, ['“Intro” is shorter than 10 seconds.']]);
  PP.addChapter(pd, 300, 'Mailbag'); PP.removeChapter(pd, 0);
  eq([pd.chapters.map(c => c.title), PP.chapterProblems(pd.chapters, true)], [['Main', 'Mailbag', 'Outro'], ['The first chapter must start at 0:00.']]);
  PP.resetChapters(pd); eq(PP.chapters(pd).list.length, 3);
});

test('podcast post: clips', () => {
  const pd = ppPd(), marks = [{ time: 100, label: 'Great line', kind: 'quote' }, { time: 200, label: 'Story', kind: 'clipIn' }, { time: 245, label: '', kind: 'clipOut' }];
  eq(PP.suggestions(pd, marks).map(c => [c.in, c.out]), [[80, 140], [200, 245]]);
  const c = PP.addClip(pd, PP.suggestions(pd, marks)[1]);
  eq([PP.suggestions(pd, marks).length, c.status], [1, 'Idea'], 'clips on the list aren’t suggested again');
  eq([PP.setClip(pd, c.id, 'out', '3:00'), PP.setClip(pd, c.id, 'in', '3:30'), c.out, PP.setClip(pd, c.id, 'status', 'Posted'), PP.setClip(pd, c.id, 'status', 'Viral')], [false, true, 240, true, false], 'an in after the out moves the out');
  const tr = PP.setTranscript(pd, '[03:30] Ann: Here is the story.\n[03:50] Bo: Wow.\n[05:00] Ann: Later.');
  eq(PP.clipFromLine(tr, tr.lines[0].id), { in: 210, out: 230, label: 'Here is the story' });
  eq(PP.clipWords(tr, c), 'Ann: Here is the story.\nBo: Wow.');
  eq(PP.clipText(pd.clips), '1. 03:30–04:00 (30s) Story [Posted]');
});

test('podcast post: the publish checklist', () => {
  const pd = ppPd(), ctx = { chapters: [{ sec: 0, title: 'A' }], title: 'Ep', release: '' };
  const keys = PP.checklist(pd, ctx).map(r => r.key);
  eq([keys.includes('art'), keys.includes('thumb'), keys.includes('youtube')], [true, false, false], 'audio shows get artwork, not a thumbnail');
  let p = PP.progress(pd, ctx); const startDone = p.done;
  eq(PP.checklist(pd, ctx).filter(r => r.auto).map(r => r.key), ['title', 'chapters']);
  pd.notes.summary = 'About'; pd.sponsors.push(PodcastModel.sponsor({ recorded: false }));
  eq(PP.checklist(pd, ctx).find(r => r.key === 'reads').done, false);
  eq([PP.check(pd, 'master', true), PP.check(pd, 'nope', true), PP.skip(pd, 'feed', true)], [true, false, true]);
  const x = PP.addStep(pd, 'Send to network', 'Release'); PP.check(pd, x.id, true);
  p = PP.progress(pd, ctx);
  eq([p.done, p.total, PP.addStep(pd, '  '), PP.removeStep(pd, x.id)], [startDone + 3, keys.length, null, true]);
  pd.medium = 'video'; const v = PP.checklist(pd, ctx).map(r => r.key);
  eq([v.includes('thumb'), v.includes('art'), v.includes('video')], [true, false, true]);
});

test('show records: the question bank', () => {
  const P = { id: 'p', mode: 'podcast', title: 'Show' }; SHM.attach(P, shBlank, 1); const S = P.show;
  const q = ShowBook.addQuestion(S, '1. What surprised you most?', 'opener, any');
  eq([q.text, ShowBook.addQuestion(S, 'what surprised you most'), ShowBook.addQuestion(S, '  ')], ['What surprised you most?', null, null]);
  eq(ShowBook.bankQuestions(S, '1. Why radio?\n2. What surprised you most?\n• Where next?', 'closer'), 2);
  eq([ShowBook.questionTags(S), ShowBook.questions(S, { tag: 'closer' }).length, ShowBook.questions(S, { q: 'radio' }).length], [['any', 'closer', 'opener'], 2, 1]);
  const g = PodcastModel.guest({ questions: '1. First?' });
  eq([ShowBook.ask(S, q.id, g), ShowBook.ask(S, q.id, g), g.questions, q.uses], [true, false, '1. First?\n2. What surprised you most?', 1]);
  eq(ShowBook.questions(S)[0], q, 'most asked first');
  eq([ShowBook.setQuestion(S, q.id, 'uses', 9), ShowBook.removeQuestion(S, q.id), S.questions.length], [false, true, 2]);
});

test('podcast vm: post-production and publishing on a single-episode project', () => {
  const { vm } = makePcVM();
  vm.useTemplate('interview'); const g = vm.addGuest(); vm.setGuest(g.id, 'name', 'Ann Lee');
  eq([vm.episode, vm.hostNames, /^Hi Ann,/.test(vm.guestKit(g.id)), vm.guestKit('nope')], [null, [], true, '']);
  eq([vm.fillTracks(), vm.tracks.map(t => t.who)], [1, ['Ann Lee']]);
  eq([vm.importTranscript('nothing to see', 'x') > 0, vm.importTranscript('', 'x')], [true, 0]);
  eq([vm.importTranscript('[00:10] Ann Lee: Hello.\n[00:20] Bo: Hi.', 'ep.txt'), vm.speakers, vm.transcript.name], [2, ['Ann Lee', 'Bo'], 'ep.txt']);
  const c = vm.clipFromLine(vm.transcript.lines[0].id); eq([c.in, vm.clips.length], [10, 1]);
  eq([vm.chapterAtLine(vm.transcript.lines[1].id), vm.chapters.source, vm.chapters.list.some(x => x.sec === 20 && x.title === 'Hi')], [true, 'edited', true]);
  const p0 = vm.publishProgress; vm.checkStep('master', true); vm.skipStep('feed', true);
  eq([vm.publishProgress.done, vm.publishProgress.total, vm.tabs.pop()[1]], [p0.done + 1, p0.total - 1, `Publish ${p0.done + 1}/${p0.total - 1}`]);
  vm.kitSent(g.id, '2026-11-30'); eq(vm.guests[0].kitSent, '2026-11-30');
});
