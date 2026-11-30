'use strict';
/* ===================================================================
   Podcast post-production & publishing — MODEL
   What happens to an episode after it is planned: the remote guest kit,
   the track sheet for the editor, notes from the recording, the
   transcript, chapters and clips, and the publish checklist.
   Pure functions: no DOM, no Store.

   Kept on the episode's plan (P.podcast, see PodcastModel), so it is saved,
   undone and synced with it — and never copied into templates:
   pd.tracks     [{ id, who, role, source, file, offset, status, notes }]
   pd.transcript null | { lines: [{ id, t, end, who, text }], name, imported }
   pd.chapters   null (automatic: the recording's, else the plan's) | [{ sec, title }] (edited)
   pd.clips      [{ id, in, out, label, status, platform, notes }]
   pd.publish    { done: { itemKey: true }, extra: [{ id, label, done }], skip: { itemKey: true } }
   A guest's kitSent ('YYYY-MM-DD') says when the remote guest kit went out.
   =================================================================== */

const PodPost = (() => {
  const ROLES = ['Host', 'Co-host', 'Guest', 'Remote guest', 'Room / ambient', 'Camera', 'Music & FX', 'Backup'];
  const TRACK_STATUS = ['Expected', 'Received', 'Synced', 'Edited'];
  const TRACK_TONE = { Expected: '#8a8f98', Received: '#3b7dd8', Synced: '#7c4dff', Edited: '#1e8e54' };
  const TRACK_FIELDS = ['who', 'role', 'source', 'file', 'offset', 'status', 'notes'];
  const CLIP_STATUS = ['Idea', 'Cutting', 'Ready', 'Posted'];
  const CLIP_TONE = { Idea: '#8a8f98', Cutting: '#e8830c', Ready: '#3b7dd8', Posted: '#1e8e54' };
  const CLIP_FIELDS = ['in', 'out', 'label', 'status', 'platform', 'notes'];
  const PLATFORMS = ['YouTube Shorts', 'TikTok', 'Instagram Reels', 'X', 'LinkedIn', 'Audiogram'];
  /** words left out of a clean transcript */
  const FILLER = /\b(?:um+|uh+|erm+|er|ah+|hmm+|mm+)\b[,.]?\s*/gi;

  const num = v => Math.max(0, +v || 0);
  const setField = (o, fields, k, v) => { if (!fields.includes(k)) return false; o[k] = v; return true; };

  /** the post sections on a plan, filled in (for changes) */
  function ensure(pd) {
    if (!Array.isArray(pd.tracks)) pd.tracks = [];
    if (!Array.isArray(pd.clips)) pd.clips = [];
    if (pd.transcript === undefined) pd.transcript = null;
    if (pd.chapters === undefined) pd.chapters = null;
    const p = pd.publish = pd.publish && typeof pd.publish === 'object' ? pd.publish : {};
    p.done = p.done || {}; p.skip = p.skip || {}; p.extra = Array.isArray(p.extra) ? p.extra : [];
    return pd;
  }
  const blank = () => ({ tracks: [], transcript: null, chapters: null, clips: [], publish: { done: {}, skip: {}, extra: [] } });

  /* ---------- time stamps ---------- */
  const stamp = s => PodcastModel.stamp(s);
  /** "1:02:03", "02:03", "2:03.5", "123" or "00:02:03,500" → seconds (null when it isn't a time) */
  function parseTime(v) {
    const s = String(v == null ? '' : v).trim().replace(',', '.'); if (!s) return null;
    if (/^\d+(\.\d+)?$/.test(s)) return +s;
    const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(s); if (!m) return null;
    return (+m[1] || 0) * 3600 + (+m[2]) * 60 + (+m[3]);
  }

  /* ---------- the remote guest kit ---------- */
  const AUDIO_TECH = ['Wear wired headphones (earbuds are fine) so we don’t record ourselves through your speakers.',
    'Use a plugged-in microphone if you have one; otherwise sit close to your laptop.',
    'Pick a small, soft room — carpets, curtains and a sofa beat a kitchen.',
    'Plug into the router with a cable if you can, and close other apps and tabs.',
    'Use Chrome or Edge on a laptop or desktop, and keep it on mains power.',
    'Turn off notifications and silence your phone.'];
  const VIDEO_TECH = ['Put the camera at eye level, about an arm’s length away.',
    'Face a window or a soft light; avoid a bright window behind you.',
    'Plain, solid colours on camera — no thin stripes or big logos.',
    'Tidy what’s in frame behind you (a bookshelf or plant is perfect).'];
  /**
   * the note to send a remote guest → text.
   * o: { show, episode, date, time, hosts: [names], length (min), topics: [titles], questions (true = include) }
   */
  function guestKit(pd, g, o = {}) {
    const first = (g.name || '').trim().split(/\s+/)[0] || 'there', vid = PodcastModel.isVideo(pd), what = o.show ? `${o.show}${o.episode ? ' — ' + o.episode : ''}` : (o.episode || 'the show');
    const L = [`Hi ${first},`, '', `Thanks for joining us on ${what}. Here is everything you need for the recording.`, ''];
    const when = [o.date, o.time].filter(Boolean).join(' at ');
    L.push('WHEN & WHERE');
    L.push(`• ${when ? when + (g.timeZone ? ` (your time zone noted as ${g.timeZone} — tell us if that’s wrong)` : '') : 'Date and time: to confirm'}`);
    L.push(`• Studio link: ${g.link || 'we’ll send it before the day'}`);
    if (o.length) L.push(`• We’ll talk for about ${Math.round(o.length)} minutes; please allow 15 extra for a sound check.`);
    if (o.hosts && o.hosts.length) L.push(`• You’ll be talking with ${list(o.hosts)}.`);
    L.push('');
    if (o.topics && o.topics.length) { L.push('WHAT WE’LL TALK ABOUT'); o.topics.forEach(t => L.push(`• ${t}`)); L.push(''); }
    const qs = o.questions ? questionLines(g.questions) : [];
    if (qs.length) { L.push('QUESTIONS WE MAY ASK (no need to prepare answers — it’s a conversation)'); qs.forEach((q, i) => L.push(`${i + 1}. ${q}`)); L.push(''); }
    L.push(vid ? 'SOUND & PICTURE' : 'SOUND CHECKLIST');
    AUDIO_TECH.forEach(t => L.push(`☐ ${t}`)); if (vid) VIDEO_TECH.forEach(t => L.push(`☐ ${t}`));
    if (vid && g.onCamera) L.push(`☐ ${g.onCamera.replace(/\n/g, ' ')}`);
    L.push('');
    if (g.release !== 'Signed') L.push('THE PAPERWORK', `Please sign the ${vid ? 'appearance (audio & video)' : 'appearance'} release before we record — we’ll send it over.`, '');
    L.push('AFTERWARDS', 'Send us the links you’d like in the show notes (your site, socials, book), and we’ll let you know when the episode is out.', '');
    if (g.nogo) L.push('We have a note not to discuss: ' + g.nogo.replace(/\n/g, '; ') + '. Tell us if anything else is off-limits.', '');
    L.push('Thank you — see you soon!');
    return L.join('\n');
  }
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  /** a guest's questions as lines without numbers or bullets */
  const questionLines = text => String(text || '').split('\n').map(q => q.replace(/^\s*(?:\d+[.)]|[•\-*])\s*/, '').trim()).filter(Boolean);
  /** the topics a guest will be part of: the segments they're linked to, else the whole rundown */
  function guestTopics(pd, g) {
    const act = PodcastModel.active(pd), mine = act.filter(s => s.guestId === g.id);
    return (mine.length ? mine : act.filter(s => !s.sponsorId && !/sponsor|ad read|mid-roll/i.test(s.title))).map(s => s.title).filter(Boolean);
  }

  /* ---------- track sheet ---------- */
  const track = (o = {}) => Object.assign({ id: newId(), who: '', role: 'Host', source: '', file: '', offset: '', status: 'Expected', notes: '' }, o);
  function addTrack(pd, o) { ensure(pd); const t = track(o); pd.tracks.push(t); return t; }
  function setTrack(pd, id, k, v) {
    const t = (pd.tracks || []).find(x => x.id === id); if (!t) return false;
    if (k === 'status' && !TRACK_STATUS.includes(v)) return false;
    return setField(t, TRACK_FIELDS, k, v);
  }
  function removeTrack(pd, id) { const n = (pd.tracks || []).length; pd.tracks = (pd.tracks || []).filter(t => t.id !== id); return pd.tracks.length < n; }
  /**
   * a track for everyone who isn't on the sheet yet → the new tracks.
   * people: [{ who, role, source }] (hosts from the show's roster, say); guests and cameras come from the plan
   */
  function fillTracks(pd, people = []) {
    ensure(pd); const have = new Set(pd.tracks.map(t => t.who.trim().toLowerCase())), out = [];
    const add = o => { const k = String(o.who || '').trim().toLowerCase(); if (!k || have.has(k)) return; have.add(k); out.push(addTrack(pd, o)); };
    people.forEach(add);
    pd.guests.filter(g => g.name && g.name !== 'Guest Name').forEach(g => add({ who: g.name, role: g.link ? 'Remote guest' : 'Guest', source: g.link ? 'Remote — local recording' : '' }));
    if (PodcastModel.isVideo(pd)) pd.video.cameras.forEach(c => add({ who: c.name, role: 'Camera', source: c.shot }));
    return out;
  }
  const trackStats = pd => { const T = pd.tracks || []; return Object.assign({ total: T.length }, Object.fromEntries(TRACK_STATUS.map(s => [s, T.filter(t => t.status === s).length]))); };
  /** the sheet for the editor → text */
  function trackSheet(title, pd, markers = []) {
    const L = [`${String(title || '').toUpperCase()} — TRACK SHEET`, '='.repeat(40), ''];
    (pd.tracks || []).forEach((t, i) => {
      L.push(`${i + 1}. ${t.who || 'Unnamed'} — ${t.role}${t.status ? ` [${t.status}]` : ''}`);
      if (t.source) L.push(`   Source: ${t.source}`); if (t.file) L.push(`   File: ${t.file}`); if (t.offset) L.push(`   Sync: ${t.offset}`); if (t.notes) L.push(`   Notes: ${t.notes}`);
    });
    const ed = editNotes(markers);
    if (ed.length) { L.push('', 'NOTES FROM THE RECORDING'); ed.forEach(m => L.push(`[${stamp(m.time)}] ${m.what}: ${m.label}`)); }
    return L.join('\n');
  }
  const csv = pd => [['Who', 'Role', 'Source', 'File', 'Sync', 'Status', 'Notes'], ...(pd.tracks || []).map(t => [t.who, t.role, t.source, t.file, t.offset, t.status, t.notes])];
  /** the recording's markers the editor needs (problems, retakes, sync, notes), oldest first → [{ time, label, what }] */
  const MARK_WHAT = { sync: 'Sync', problem: 'Problem', custom: 'Note', marker: 'Note', retake: 'Retake', cut: 'Cut', bleep: 'Bleep' };
  const editNotes = markers => [...(markers || [])].filter(m => MARK_WHAT[m.kind || 'marker']).sort((a, b) => a.time - b.time).map(m => ({ time: m.time, label: m.label, what: MARK_WHAT[m.kind || 'marker'], obs: m.obs || '' }));

  /* ---------- transcript ---------- */
  const TIME = String.raw`(?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?`;
  const CUE = new RegExp(String.raw`^\s*(${TIME})\s*-->\s*(${TIME})`);
  /**
   * read a transcript: SubRip (.srt), WebVTT (.vtt), or text with lines like
   * "[00:01:02] Ann: …", "00:01:02 Ann: …", "Ann (01:02): …", "Ann  01:02" over its paragraph, or "Ann: …" → [{ t, end, who, text }]
   */
  function parseTranscript(src) {
    const text = String(src || '').replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
    const cues = /-->/.test(text) ? parseCues(text) : parseText(text);
    const out = [];
    cues.forEach(c => {
      c.text = c.text.replace(/\s+/g, ' ').trim(); if (!c.text) return;
      const last = out[out.length - 1];
      if (last && c.who && last.who === c.who && c.fromCue && c.t - last.t < 45) { last.text += ' ' + c.text; if (c.end != null) last.end = c.end; return; }   // subtitle cues of one speaker become paragraphs (under 45s, so they stay easy to find)
      out.push(c);
    });
    return out.map(c => ({ id: newId(), t: c.t, end: c.end == null ? null : c.end, who: c.who || '', text: c.text }));
  }
  function parseCues(text) {
    const out = []; let who = '';
    text.split(/\n\s*\n/).forEach(block => {
      const lines = block.split('\n').filter(l => l.trim()); const i = lines.findIndex(l => CUE.test(l)); if (i < 0) return;
      const m = CUE.exec(lines[i]); let body = lines.slice(i + 1).join(' ');
      const v = /^<v(?:\.[^ >]*)?\s+([^>]+)>/.exec(body); if (v) { who = v[1].trim(); body = body.replace(/<v[^>]*>/, ''); }
      else { const s = /^\s*(?:\[([^\]]{1,40})\]|([A-Z][\w .'’-]{0,30}?)\s*:)\s+/.exec(body); if (s) { who = (s[1] || s[2]).trim(); body = body.slice(s[0].length); } }   // unlabelled cues carry on the last speaker
      body = body.replace(/<[^>]+>/g, '');
      out.push({ t: parseTime(m[1]), end: parseTime(m[2]), who, text: body, fromCue: true });
    });
    return out;
  }
  function parseText(text) {
    const out = []; let pending = null;
    const head = new RegExp(String.raw`^\s*([^\d\s:][^:()\[\]]{0,40}?)\s+\(?\[?(${TIME})\]?\)?\s*$`);   // "Ann Lee  01:02" on its own line (Descript, Otter)
    const lead = new RegExp(String.raw`^\s*\[?(${TIME})\]?\s*[-–—]?\s*(?:([^:]{1,40}):\s*)?(.*)$`);    // "[01:02] Ann: …"
    const named = new RegExp(String.raw`^\s*([^:()\[\]]{1,40}?)\s*(?:\(\s*(${TIME})\s*\)|\[\s*(${TIME})\s*\])?\s*:\s+(.*)$`);   // "Ann (01:02): …" or "Ann: …"
    text.split('\n').forEach(raw => {
      const line = raw.trim(); if (!line) { pending = pending && pending.text ? null : pending; return; }
      let m;
      if ((m = head.exec(line)) && !/[.!?,]$/.test(m[1])) { pending = { t: parseTime(m[2]), who: m[1].trim(), text: '' }; out.push(pending); return; }
      if ((m = lead.exec(line)) && /\d:\d/.test(line.slice(0, 12))) { out.push({ t: parseTime(m[1]), who: (m[2] || '').trim(), text: m[3] }); pending = null; return; }
      if ((m = named.exec(line)) && m[1].split(/\s+/).length <= 4) { out.push({ t: parseTime(m[2] || m[3]), who: m[1].trim(), text: m[4] }); pending = null; return; }
      if (pending) { pending.text += (pending.text ? ' ' : '') + line; return; }
      const last = out[out.length - 1];
      if (last && !last.t && last.who === '' ) last.text += ' ' + line; else out.push({ t: null, who: '', text: line });
    });
    return out;
  }
  /** put a transcript on the plan → it */
  function setTranscript(pd, src, name = '', now = 0) {
    const lines = Array.isArray(src) ? src : parseTranscript(src); if (!lines.length) return null;
    pd.transcript = { lines, name: String(name || ''), imported: now }; return pd.transcript;
  }
  const speakers = tr => { const m = new Map(); ((tr && tr.lines) || []).forEach(l => { const k = l.who || ''; m.set(k, (m.get(k) || 0) + 1); }); return [...m.keys()]; };
  /** rename a speaker everywhere ("Speaker 1" → "Ann Lee") → how many lines */
  function renameSpeaker(tr, from, to) { let n = 0; to = String(to || '').trim(); ((tr && tr.lines) || []).forEach(l => { if ((l.who || '') === from) { l.who = to; n++; } }); return n; }
  function setLine(tr, id, k, v) { const l = ((tr && tr.lines) || []).find(x => x.id === id); if (!l || !['text', 'who', 't'].includes(k)) return false; l[k] = k === 't' ? parseTime(v) : String(v); return true; }
  const words = s => (String(s || '').match(/[\w’']+/g) || []).length;
  /** who spoke how much → [{ who, words, share (0-1), sec }] (seconds when the transcript has times) */
  function talkTime(tr) {
    const L = (tr && tr.lines) || [], by = new Map(); let all = 0;
    L.forEach((l, i) => {
      const k = l.who || 'Unknown', w = words(l.text), nx = L[i + 1], end = l.end != null ? l.end : nx && nx.t != null ? nx.t : null;
      const r = by.get(k) || { who: k, words: 0, sec: 0 }; r.words += w; if (l.t != null && end != null && end > l.t) r.sec += end - l.t; by.set(k, r); all += w;
    });
    return [...by.values()].map(r => Object.assign(r, { share: all ? r.words / all : 0 })).sort((a, b) => b.words - a.words);
  }
  /** lines matching a search → [line] */
  const search = (tr, q) => { q = String(q || '').trim().toLowerCase(); const L = (tr && tr.lines) || []; return q ? L.filter(l => (l.text + ' ' + l.who).toLowerCase().includes(q)) : L; };
  const clean = s => String(s || '').replace(FILLER, '').replace(/\b(\w+)( \1\b)+/gi, '$1').replace(/\s{2,}/g, ' ').replace(/^\s*[,.]\s*/, '').replace(/^\w/, c => c.toUpperCase()).trim();
  /** the transcript as text. o: { times, clean (no ums and repeated words), title } */
  function transcriptText(tr, o = {}) {
    const L = ((tr && tr.lines) || []).map(l => { const t = o.clean ? clean(l.text) : l.text; return t ? `${o.times && l.t != null ? `[${stamp(l.t)}] ` : ''}${l.who ? l.who + ': ' : ''}${t}` : ''; }).filter(Boolean);
    return (o.title ? [o.title, '='.repeat(40), ''] : []).concat(L.join('\n\n')).join('\n');
  }
  /** subtitles from a timed transcript → SubRip text ('' when it has no times) */
  function srt(tr) {
    const L = ((tr && tr.lines) || []).filter(l => l.t != null); if (!L.length) return '';
    const ts = s => { const ms = Math.round(s * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
    return L.map((l, i) => { const end = l.end != null ? l.end : (L[i + 1] ? L[i + 1].t : l.t + Math.max(2, words(l.text) / 2.5)); return `${i + 1}\n${ts(l.t)} --> ${ts(Math.max(end, l.t + 0.5))}\n${l.who ? l.who + ': ' : ''}${l.text}\n`; }).join('\n');
  }

  /* ---------- chapters ---------- */
  /** the chapters to publish: edited ones, else the recording's, else the plan's → { source: 'edited' | 'recorded' | 'planned', list } */
  function chapters(pd, markers = []) {
    if (Array.isArray(pd.chapters)) return { source: 'edited', list: pd.chapters.slice().sort((a, b) => a.sec - b.sec) };
    return PodcastModel.chapters(pd, markers);
  }
  /** start editing: a copy of the automatic chapters on the plan */
  function editChapters(pd, markers = []) { if (!Array.isArray(pd.chapters)) pd.chapters = PodcastModel.chapters(pd, markers).list.map(c => ({ sec: c.sec, title: c.title })); return pd.chapters; }
  function resetChapters(pd) { pd.chapters = null; }
  function addChapter(pd, sec, title = 'New chapter') { if (!Array.isArray(pd.chapters)) pd.chapters = []; const c = { sec: num(sec), title: String(title).trim() || 'New chapter' }; pd.chapters.push(c); sortCh(pd); return c; }
  const sortCh = pd => pd.chapters.sort((a, b) => a.sec - b.sec);
  function setChapter(pd, i, k, v) {
    const c = (pd.chapters || [])[i]; if (!c) return false;
    if (k === 'sec') { const s = parseTime(v); if (s == null) return false; c.sec = s; sortCh(pd); return true; }
    if (k === 'title') { c.title = String(v); return true; }
    return false;
  }
  function removeChapter(pd, i) { if (!(pd.chapters || [])[i]) return false; pd.chapters.splice(i, 1); return true; }
  /** what podcast apps and YouTube will reject → [message] */
  function chapterProblems(list, video) {
    const out = []; if (!list.length) return out;
    if (list[0].sec !== 0) out.push('The first chapter must start at 0:00.');
    if (video && list.length < 3) out.push('YouTube needs at least three chapters.');
    list.forEach((c, i) => { const nx = list[i + 1]; if (nx && nx.sec - c.sec < 10) out.push(`“${c.title || 'Untitled'}” is shorter than 10 seconds.`); if (!String(c.title || '').trim()) out.push(`The chapter at ${stamp(c.sec)} has no title.`); });
    return [...new Set(out)];
  }
  /** chapters from a timed transcript: a chapter wherever there's a line from a different speaker after a gap, or every few minutes — a starting point to edit */
  function chaptersFromTranscript(tr, every = 300) {
    const L = ((tr && tr.lines) || []).filter(l => l.t != null); if (!L.length) return [];
    const out = [{ sec: 0, title: 'Intro' }];
    L.forEach(l => { if (l.t - out[out.length - 1].sec >= every) out.push({ sec: Math.floor(l.t), title: firstWords(l.text) }); });
    return out;
  }
  const firstWords = (s, n = 6) => { const w = clean(s).replace(/[.!?].*$/, '').split(/\s+/).filter(Boolean); return w.slice(0, n).join(' ') + (w.length > n ? '…' : ''); };

  /* ---------- clips ---------- */
  const clip = (o = {}) => Object.assign({ id: newId(), in: 0, out: 30, label: '', status: 'Idea', platform: '', notes: '' }, o);
  function addClip(pd, o = {}) { ensure(pd); const c = clip(o); c.in = num(c.in); c.out = Math.max(c.in + 1, num(c.out) || c.in + 30); pd.clips.push(c); pd.clips.sort((a, b) => a.in - b.in); return c; }
  function setClip(pd, id, k, v) {
    const c = (pd.clips || []).find(x => x.id === id); if (!c) return false;
    if (k === 'in' || k === 'out') { const s = parseTime(v); if (s == null) return false; c[k] = s; if (c.out <= c.in) { if (k === 'in') c.out = c.in + 30; else return false; } pd.clips.sort((a, b) => a.in - b.in); return true; }
    if (k === 'status' && !CLIP_STATUS.includes(v)) return false;
    return setField(c, CLIP_FIELDS, k, v);
  }
  function removeClip(pd, id) { const n = (pd.clips || []).length; pd.clips = (pd.clips || []).filter(c => c.id !== id); return pd.clips.length < n; }
  /** clips marked while recording that aren't on the list yet → [{ in, out, label }] */
  function suggestions(pd, markers = []) { const have = new Set((pd.clips || []).map(c => Math.round(c.in))); return PodcastModel.clips(markers).filter(c => !have.has(Math.round(c.in))); }
  /** a clip around a transcript line: from its start to the end of the next few lines (about 30-60s) */
  function clipFromLine(tr, id) {
    const L = (tr && tr.lines) || [], i = L.findIndex(l => l.id === id), l = L[i]; if (!l || l.t == null) return null;
    let out = l.end != null ? l.end : l.t + 30;
    for (let j = i + 1; j < L.length && L[j].t != null && L[j].t - l.t < 60; j++) out = L[j].end != null ? L[j].end : L[j].t;
    return { in: l.t, out: Math.max(out, l.t + 15), label: firstWords(l.text, 8) };
  }
  /** the lines a clip covers → text (for captions) */
  const clipWords = (tr, c) => ((tr && tr.lines) || []).filter(l => l.t != null && l.t >= c.in - 0.5 && l.t < c.out).map(l => (l.who ? l.who + ': ' : '') + clean(l.text)).join('\n');
  const clipText = clips => clips.map((c, i) => `${i + 1}. ${stamp(c.in)}–${stamp(c.out)} (${Math.round(c.out - c.in)}s) ${c.label || 'Clip'}${c.platform ? ` → ${c.platform}` : ''}${c.status && c.status !== 'Idea' ? ` [${c.status}]` : ''}`).join('\n');

  /* ---------- the publish checklist ---------- */
  /**
   * the standard steps; auto(pd, ctx) checks itself where the app can tell. ctx: { chapters, release, title }.
   * video: filmed shows only; audio: audio-only shows only
   */
  const ITEMS = [
    { key: 'edit', group: 'Edit & master', label: 'Edit locked — retakes, problems and cuts from the recording dealt with' },
    { key: 'tracks', group: 'Edit & master', label: 'Every track received and synced', auto: pd => (pd.tracks || []).length ? (pd.tracks || []).every(t => ['Synced', 'Edited'].includes(t.status)) : null },
    { key: 'master', group: 'Edit & master', label: 'Mastered to loudness (about −16 LUFS stereo / −19 mono, peaks under −1 dBTP)' },
    { key: 'reads', group: 'Edit & master', label: 'Sponsor reads in and checked against the brief', auto: pd => pd.sponsors.length ? pd.sponsors.every(s => s.recorded) : null },
    { key: 'listen', group: 'Edit & master', label: 'Final listen-through, start to finish' },
    { key: 'video', group: 'Edit & master', label: 'Video edit, graphics and captions checked', video: true },
    { key: 'title', group: 'Words & art', label: 'Episode title chosen', auto: (pd, c) => c.title ? true : null },
    { key: 'notes', group: 'Words & art', label: 'Show notes written', auto: pd => !!String(pd.notes.summary || '').trim() },
    { key: 'chapters', group: 'Words & art', label: 'Chapters checked', auto: (pd, c) => c.chapters ? c.chapters.length > 0 && !chapterProblems(c.chapters, PodcastModel.isVideo(pd)).length : null },
    { key: 'transcript', group: 'Words & art', label: 'Transcript added', auto: pd => !!(pd.transcript && pd.transcript.lines.length) },
    { key: 'art', group: 'Words & art', label: 'Episode artwork', audio: true },
    { key: 'thumb', group: 'Words & art', label: 'Thumbnail', video: true },
    { key: 'releases', group: 'Words & art', label: 'Guest releases signed', auto: pd => { const g = pd.guests.filter(x => x.name && x.name !== 'Guest Name'); return g.length ? g.every(x => x.release === 'Signed') : null; } },
    { key: 'upload', group: 'Release', label: 'Uploaded to the host and scheduled', auto: (pd, c) => c.release ? true : null },
    { key: 'youtube', group: 'Release', label: 'Video uploaded and scheduled', video: true },
    { key: 'feed', group: 'Release', label: 'Checked in the feed / a podcast app once it’s live' },
    { key: 'guests', group: 'Spread the word', label: 'Guests told the date, with the links and clips to share' },
    { key: 'clips', group: 'Spread the word', label: 'Clips posted', auto: pd => (pd.clips || []).length ? (pd.clips || []).every(c => c.status === 'Posted') : null },
    { key: 'social', group: 'Spread the word', label: 'Announced (socials, newsletter, community)' },
  ];
  const GROUPS = ['Edit & master', 'Words & art', 'Release', 'Spread the word'];
  /** the checklist for this plan → [{ key, group, label, done, auto (true when the app decided), skipped, extra }] */
  function checklist(pd, ctx = {}) {
    ensure(pd); const vid = PodcastModel.isVideo(pd), p = pd.publish;
    const rows = ITEMS.filter(it => !(it.video && !vid) && !(it.audio && vid)).map(it => {
      const a = it.auto ? it.auto(pd, ctx) : null, manual = !!p.done[it.key];
      return { key: it.key, group: it.group, label: it.label, done: manual || a === true, auto: a === true && !manual, skipped: !!p.skip[it.key], extra: false };
    });
    p.extra.forEach(x => rows.push({ key: x.id, group: x.group || 'Release', label: x.label, done: !!x.done, auto: false, skipped: false, extra: true }));
    return rows;
  }
  const progress = (pd, ctx = {}) => { const L = checklist(pd, ctx).filter(r => !r.skipped); return { done: L.filter(r => r.done).length, total: L.length }; };
  /** tick or untick a step → true when it changed */
  function check(pd, key, on) {
    ensure(pd); const x = pd.publish.extra.find(e => e.id === key); if (x) { x.done = !!on; return true; }
    if (!ITEMS.some(it => it.key === key)) return false;
    if (on) pd.publish.done[key] = true; else delete pd.publish.done[key]; return true;
  }
  /** this step doesn't apply to this episode (or does again) */
  function skip(pd, key, on) { ensure(pd); if (!ITEMS.some(it => it.key === key)) return false; if (on) pd.publish.skip[key] = true; else delete pd.publish.skip[key]; return true; }
  function addStep(pd, label, group = 'Release') { ensure(pd); label = String(label || '').trim(); if (!label) return null; const x = { id: newId(), label, group: GROUPS.includes(group) ? group : 'Release', done: false }; pd.publish.extra.push(x); return x; }
  function removeStep(pd, id) { ensure(pd); const n = pd.publish.extra.length; pd.publish.extra = pd.publish.extra.filter(x => x.id !== id); return pd.publish.extra.length < n; }

  return { ROLES, TRACK_STATUS, TRACK_TONE, CLIP_STATUS, CLIP_TONE, PLATFORMS, ITEMS, GROUPS, ensure, blank, parseTime, stamp,
    guestKit, questionLines, guestTopics,
    track, addTrack, setTrack, removeTrack, fillTracks, trackStats, trackSheet, csv, editNotes,
    parseTranscript, setTranscript, speakers, renameSpeaker, setLine, talkTime, search, clean, transcriptText, srt, words,
    chapters, editChapters, resetChapters, addChapter, setChapter, removeChapter, chapterProblems, chaptersFromTranscript,
    clip, addClip, setClip, removeClip, suggestions, clipFromLine, clipWords, clipText,
    checklist, progress, check, skip, addStep, removeStep };
})();
