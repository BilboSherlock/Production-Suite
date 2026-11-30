'use strict';
/* ===================================================================
   Inventory — MODEL. What you own, shared by every production (like
   Contacts): gear, music, artwork and other assets, with specs, value,
   condition and a list of planned upgrades — and a booking system that
   lends gear to projects on dates, so you can see what is in use where,
   and clashes (more booked than you own) are caught.
   Pure functions: no DOM, no Store, no UI state. See js/mvvm.js.

   S (the inventory)  { items: [item], bookings: [booking] }
   item     { id, kind: 'gear'|'music'|'artwork'|'other', cat, name, make, model, serial, qty,
              value, purchased, location, condition, specs, notes, licence, expires,
              upgrades: [{ id, name, why, cost, link, priority }] }
   booking  { id, item, qty, project, projectTitle, from, to (YYYY-MM-DD, inclusive),
              status: 'Booked'|'Out'|'Returned', note, auto }
              auto: the dates follow the project's shoot days (made from a project's gear list)
   =================================================================== */
const InventoryModel = (() => {
  const KINDS = [['gear', 'Gear'], ['music', 'Music'], ['artwork', 'Artwork'], ['other', 'Other']];
  const CATS = {
    gear: ['Camera', 'Lenses', 'Lighting', 'Grip & support', 'Audio', 'Monitoring', 'Power', 'Media & storage', 'Computers', 'Other'],
    music: ['Track', 'Score', 'Stem pack', 'Sound effects', 'Library'],
    artwork: ['Logo', 'Graphics', 'Photography', 'Illustration', 'Font', 'Template'],
    other: ['Props', 'Costume', 'Set dressing', 'Vehicle', 'Other'],
  };
  const CONDITIONS = ['Good', 'Needs service', 'Broken', 'Retired'];
  const STATUSES = ['Booked', 'Out', 'Returned'];
  const PRIORITIES = ['Must have', 'Next purchase', 'Nice to have'];
  const ITEM_FIELDS = ['kind', 'cat', 'name', 'make', 'model', 'serial', 'qty', 'value', 'purchased', 'location', 'condition', 'specs', 'notes', 'licence', 'expires'];
  const UP_FIELDS = ['name', 'why', 'cost', 'link', 'priority'];
  const BOOK_FIELDS = ['qty', 'project', 'projectTitle', 'from', 'to', 'status', 'note'];
  const MAX_DAYS = 400;

  const kindLabel = k => (KINDS.find(x => x[0] === k) || KINDS[3])[1];
  const lendable = it => it && it.kind === 'gear';
  const title = it => it ? (it.name || [it.make, it.model].filter(Boolean).join(' ') || 'Untitled item') : 'Deleted item';
  const full = it => it ? [title(it), it.name && (it.make || it.model) ? [it.make, it.model].filter(Boolean).join(' ') : ''].filter(Boolean).join(' — ') : 'Deleted item';

  /* ---------- the store ---------- */
  function blank(kind = 'gear', o = {}) {
    const k = CATS[kind] ? kind : 'gear';
    return Object.assign({ id: newId(), kind: k, cat: CATS[k][0], name: '', make: '', model: '', serial: '', qty: 1, value: '', purchased: '', location: '', condition: 'Good', specs: '', notes: '', licence: '', expires: '', upgrades: [] }, o);
  }
  function normalize(S) {
    S = S && typeof S === 'object' ? S : {};
    S.items = Array.isArray(S.items) ? S.items.filter(Boolean) : [];
    S.bookings = Array.isArray(S.bookings) ? S.bookings.filter(b => b && b.item) : [];
    S.items.forEach(it => { const b = blank(it.kind); for (const k in b) if (it[k] === undefined) it[k] = b[k]; if (!Array.isArray(it.upgrades)) it.upgrades = []; });
    return S;
  }
  const find = (S, id) => S.items.find(x => x.id === id) || null;
  const findBooking = (S, id) => S.bookings.find(x => x.id === id) || null;
  function add(S, kind, o) { const it = blank(kind, o); S.items.push(it); return it; }
  function update(it, k, v) {
    if (!it || !ITEM_FIELDS.includes(k)) return false;
    if (k === 'qty') v = Math.max(0, Math.floor(+v || 0));
    if (k === 'kind') { if (!CATS[v]) return false; if (!CATS[v].includes(it.cat)) it.cat = CATS[v][0]; }
    it[k] = v; return true;
  }
  /** delete an item and its bookings → how many bookings went with it */
  function remove(S, id) { const n = S.bookings.length; S.items = S.items.filter(x => x.id !== id); S.bookings = S.bookings.filter(b => b.item !== id); return n - S.bookings.length; }
  function duplicate(S, id) { const it = find(S, id); if (!it) return null; const c = JSON.parse(JSON.stringify(it)); c.id = newId(); c.name = title(it) + ' (copy)'; c.serial = ''; c.upgrades.forEach(u => { u.id = newId(); }); S.items.splice(S.items.indexOf(it) + 1, 0, c); return c; }

  /* ---------- planned upgrades ---------- */
  function addUpgrade(it, o = {}) { const u = Object.assign({ id: newId(), name: '', why: '', cost: '', link: '', priority: PRIORITIES[1] }, o); it.upgrades.push(u); return u; }
  function setUpgrade(it, uid, k, v) { const u = it && it.upgrades.find(x => x.id === uid); if (!u || !UP_FIELDS.includes(k) || (k === 'priority' && !PRIORITIES.includes(v))) return false; u[k] = v; return true; }
  function removeUpgrade(it, uid) { const n = it.upgrades.length; it.upgrades = it.upgrades.filter(x => x.id !== uid); return it.upgrades.length < n; }
  /** every planned upgrade, most wanted first → { groups: [{ priority, rows: [{ item, up }], total }], total } */
  function upgrades(S) {
    const groups = PRIORITIES.map(priority => {
      const rows = S.items.filter(it => it.condition !== 'Retired').flatMap(item => item.upgrades.filter(u => (u.priority || PRIORITIES[1]) === priority).map(up => ({ item, up })));
      return { priority, rows, total: rows.reduce((a, r) => a + (+r.up.cost || 0), 0) };
    }).filter(g => g.rows.length);
    return { groups, total: groups.reduce((a, g) => a + g.total, 0) };
  }

  /* ---------- dates ---------- */
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const dayNum = d => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5);
  const fromNum = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const addDays = (d, n) => fromNum(dayNum(d) + n);
  const validRange = (from, to) => ISO.test(from || '') && ISO.test(to || '') && from <= to;
  /** a project's shoot dates → { from, to } or null when it has no dated days */
  function projectRange(P) {
    const ds = ((P && P.days) || []).map(d => d && d.date).filter(d => ISO.test(d || '')).sort();
    return ds.length ? { from: ds[0], to: ds[ds.length - 1] } : null;
  }

  /* ---------- bookings, availability and clashes ---------- */
  const live = b => b.status !== 'Returned';
  function booking(o = {}) { return Object.assign({ id: newId(), item: '', qty: 1, project: '', projectTitle: '', from: '', to: '', status: 'Booked', note: '', auto: false }, o); }
  function addBooking(S, o) { const it = find(S, o.item); if (!lendable(it) || !validRange(o.from, o.to)) return null; const b = booking(Object.assign({}, o, { qty: Math.max(1, Math.floor(+o.qty || 1)) })); S.bookings.push(b); return b; }
  function setBooking(b, k, v) {
    if (!b || !BOOK_FIELDS.includes(k)) return false;
    if (k === 'qty') v = Math.max(1, Math.floor(+v || 1));
    if (k === 'status' && !STATUSES.includes(v)) return false;
    if ((k === 'from' || k === 'to') && !ISO.test(v || '')) return false;
    b[k] = v;
    if (k === 'from' && b.to < v) b.to = v;
    if (k === 'to' && b.from > v) b.from = v;
    if (k === 'from' || k === 'to') b.auto = false;           // set by hand: no longer follows the shoot days
    return true;
  }
  function removeBooking(S, id) { const n = S.bookings.length; S.bookings = S.bookings.filter(b => b.id !== id); return S.bookings.length < n; }
  /** most of an item booked on any one day between from and to, leaving out one booking */
  function booked(S, itemId, from, to, except) {
    const bs = S.bookings.filter(b => b.item === itemId && b.id !== except && live(b) && validRange(b.from, b.to) && b.from <= to && from <= b.to);
    if (!bs.length) return 0;
    const a = Math.max(dayNum(from), Math.min(...bs.map(b => dayNum(b.from)))), z = Math.min(dayNum(to), a + MAX_DAYS);
    let most = 0;
    for (let d = a; d <= z; d++) { const iso = fromNum(d); let n = 0; for (const b of bs) if (b.from <= iso && iso <= b.to) n += +b.qty || 0; if (n > most) most = n; }
    return most;
  }
  /** how many are free on every day from–to (leaving out one booking, e.g. the one being edited) */
  function available(S, it, from, to, except) {
    if (!it || it.condition === 'Retired' || it.condition === 'Broken') return 0;
    return validRange(from, to) ? Math.max(0, (+it.qty || 0) - booked(S, it.id, from, to, except)) : +it.qty || 0;
  }
  /** bookings that take more than is free → [booking id] */
  function clashes(S) {
    return S.bookings.filter(b => live(b) && validRange(b.from, b.to)).filter(b => {
      const it = find(S, b.item); if (!it) return false;
      return (+b.qty || 0) + booked(S, it.id, b.from, b.to, b.id) > (+it.qty || 0) || it.condition === 'Broken' || it.condition === 'Retired';
    }).map(b => b.id);
  }
  /** where an item is today → { tone: 'ok'|'busy'|'warn'|'off', text, booking } */
  function whereIs(S, it, today) {
    if (it.condition === 'Retired') return { tone: 'off', text: 'Retired' };
    if (it.condition === 'Broken') return { tone: 'warn', text: 'Broken' };
    if (!lendable(it)) return { tone: 'ok', text: it.expires && it.expires < today ? 'Licence expired' : 'Owned' };
    const bs = S.bookings.filter(b => b.item === it.id && live(b) && validRange(b.from, b.to)).sort((a, b) => a.from < b.from ? -1 : 1);
    const late = bs.find(b => b.status === 'Out' && b.to < today);
    if (late) return { tone: 'warn', text: `Overdue from ${late.projectTitle || late.note || 'a loan'} (due ${late.to})`, booking: late };
    const now = bs.filter(b => b.from <= today && today <= b.to), n = now.reduce((a, b) => a + (+b.qty || 0), 0);
    if (now.length) return { tone: n >= (+it.qty || 0) ? 'busy' : 'ok', text: `${n >= (+it.qty || 0) ? 'In use' : `${n} of ${it.qty} in use`} — ${[...new Set(now.map(b => b.projectTitle || b.note || 'a loan'))].join(', ')} until ${now.map(b => b.to).sort()[0]}`, booking: now[0] };
    const next = bs.find(b => b.from > today);
    return { tone: 'ok', text: next ? `Available · next: ${next.projectTitle || next.note || 'a loan'} from ${next.from}` : 'Available', booking: next || null };
  }

  /* ---------- a project's gear list linked to the inventory ---------- */
  /** book an item for a project (the dates follow its shoot days when it has any) → the booking or null */
  function bookForProject(S, P, itemId, qty, range) {
    const r = range || projectRange(P); if (!r) return null;
    const pr = projectRange(P);
    return addBooking(S, { item: itemId, qty, project: P.id, projectTitle: P.title || '', from: r.from, to: r.to, auto: !!pr && r.from === pr.from && r.to === pr.to });
  }
  /**
   * keep bookings in step with the projects: titles follow renames, automatic dates follow the shoot
   * days, and bookings of projects that no longer exist are dropped → how many changed
   */
  function refresh(S, projects) {
    let n = 0;
    S.bookings = S.bookings.filter(b => { if (!b.project || projects[b.project]) return true; n++; return false; });
    S.bookings.forEach(b => {
      const P = b.project && projects[b.project]; if (!P) return;
      if (P.title && b.projectTitle !== P.title) { b.projectTitle = P.title; n++; }
      const r = b.auto && projectRange(P);
      if (r && (r.from !== b.from || r.to !== b.to)) { b.from = r.from; b.to = r.to; n++; }
    });
    return n;
  }
  const bookingsFor = (S, projectId) => S.bookings.filter(b => b.project === projectId);
  /** inventory gear to choose from for a project → [{ item, free, total }] (free on the given dates) */
  function choices(S, range, q = '') {
    q = String(q).toLowerCase();
    return S.items.filter(it => lendable(it) && it.condition !== 'Retired' && (!q || [it.name, it.make, it.model, it.cat, it.serial].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => a.cat === b.cat ? title(a).localeCompare(title(b)) : CATS.gear.indexOf(a.cat) - CATS.gear.indexOf(b.cat))
      .map(item => ({ item, total: +item.qty || 0, free: range ? available(S, item, range.from, range.to) : available(S, item) }));
  }

  /* ---------- the list ---------- */
  const TABS = [['all', 'Everything'], ...KINDS];
  function rows(S, tab = 'all', q = '') {
    q = String(q).toLowerCase();
    return S.items.filter(it => (tab === 'all' || it.kind === tab) && (!q || ITEM_FIELDS.map(k => it[k]).join(' ').toLowerCase().includes(q)))
      .sort((a, b) => a.kind !== b.kind ? KINDS.findIndex(k => k[0] === a.kind) - KINDS.findIndex(k => k[0] === b.kind) : a.cat !== b.cat ? CATS[a.kind].indexOf(a.cat) - CATS[a.kind].indexOf(b.cat) : title(a).localeCompare(title(b)));
  }
  const stats = S => ({ items: S.items.length, units: S.items.reduce((a, it) => a + (+it.qty || 0), 0), value: S.items.reduce((a, it) => a + (+it.value || 0) * Math.max(1, +it.qty || 1), 0),
    out: new Set(S.bookings.filter(b => b.status === 'Out').map(b => b.item)).size, service: S.items.filter(it => it.condition === 'Needs service' || it.condition === 'Broken').length });

  /* ---------- the booking calendar (one month) ---------- */
  /**
   * → { from, to, days: [YYYY-MM-DD], rows: [{ item, bars: [{ booking, start, span, clash }] }] }
   * start is the bar's first column (0-based) in the month; only items booked in the month are listed.
   */
  function month(S, ym, clashIds = clashes(S)) {
    const from = ym + '-01', to = addDays(shiftMonth(ym, 1) + '-01', -1), n = dayNum(to) - dayNum(from) + 1;
    const days = Array.from({ length: n }, (_, i) => addDays(from, i)), bad = new Set(clashIds);
    const rowsOut = S.items.filter(lendable).map(item => ({
      item,
      bars: S.bookings.filter(b => b.item === item.id && validRange(b.from, b.to) && b.from <= to && from <= b.to)
        .sort((a, b) => a.from < b.from ? -1 : 1)
        .map(b => { const s = Math.max(0, dayNum(b.from) - dayNum(from)), e = Math.min(n - 1, dayNum(b.to) - dayNum(from)); return { booking: b, start: s, span: e - s + 1, clash: bad.has(b.id) }; }),
    })).filter(r => r.bars.length);
    return { from, to, days, rows: rowsOut };
  }
  const shiftMonth = (ym, k) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1)); return d.toISOString().slice(0, 7); };

  /* ---------- files ---------- */
  function csv(S) {
    return [['Kind', 'Category', 'Name', 'Make', 'Model', 'Serial', 'Qty', 'Value', 'Purchased', 'Location', 'Condition', 'Specs', 'Licence', 'Expires', 'Planned upgrades', 'Notes'],
      ...rows(S).map(it => [kindLabel(it.kind), it.cat, title(it), it.make, it.model, it.serial, it.qty, it.value, it.purchased, it.location, it.condition, it.specs, it.licence, it.expires, it.upgrades.map(u => `${u.name} (${u.priority}${u.cost ? ', ' + u.cost : ''})`).join('; '), it.notes])];
  }
  /** add another inventory's items and bookings (from a backup) that are not here yet → how many items were added */
  function merge(S, inc) {
    inc = normalize(JSON.parse(JSON.stringify(inc || {})));
    const have = new Set(S.items.map(x => x.id)), haveB = new Set(S.bookings.map(x => x.id)); let n = 0;
    inc.items.forEach(it => { if (!have.has(it.id)) { S.items.push(it); n++; } });
    inc.bookings.forEach(b => { if (!haveB.has(b.id) && find(S, b.item)) S.bookings.push(b); });
    return n;
  }

  return { KINDS, CATS, CONDITIONS, STATUSES, PRIORITIES, TABS, ITEM_FIELDS, kindLabel, lendable, title, full, blank, normalize, find, findBooking, add, update, remove, duplicate,
    addUpgrade, setUpgrade, removeUpgrade, upgrades, dayNum, addDays, validRange, projectRange, booking, addBooking, setBooking, removeBooking, booked, available, clashes, whereIs,
    bookForProject, refresh, bookingsFor, choices, rows, stats, month, shiftMonth, csv, merge };
})();
