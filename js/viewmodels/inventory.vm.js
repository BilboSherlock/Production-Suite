'use strict';
/* ===================================================================
   Inventory — VIEW MODELS. No DOM. See js/mvvm.js.
   - InventoryVM: the Inventory page (items, booking calendar, planned upgrades)
   - GearLinkVM:  a project's gear list ↔ the inventory ("Add from inventory",
                  and keeping its bookings in step with the list)
   The inventory is not part of any project: a change is saved with
   Inventory.save() (the "store" InventoryVM is given).
   =================================================================== */

const inventoryStore = () => ({ touch() { Inventory.save(); } });
const inventoryFx = () => ({ data: () => Inventory.data, save: () => Inventory.save(), projects: () => Store.projects, today: () => localISODate() });

class InventoryVM extends ViewModel {
  /**
   * @param {object} [opts]  see ViewModel (store defaults to saving the inventory); plus opts.fx:
   *   data() → the inventory { items, bookings };  projects() → { id: project };  today() → YYYY-MM-DD
   */
  constructor(opts = {}) {
    super(Object.assign({ project: () => null, store: inventoryStore() }, opts));
    this._fx = Object.assign(inventoryFx(), opts.fx || {});
    this.f = this.uiState('inv', { tab: 'items', kind: 'all', month: '' });
    this.q = '';
  }
  get S() { return this._fx.data(); }
  get today() { return this._fx.today(); }
  get tab() { return ['items', 'calendar', 'upgrades'].includes(this.f.tab) ? this.f.tab : 'items'; }
  get kind() { return InventoryModel.TABS.some(([k]) => k === this.f.kind) ? this.f.kind : 'all'; }
  get month() { return /^\d{4}-\d{2}$/.test(this.f.month) ? this.f.month : this.today.slice(0, 7); }

  /* ---------- what the view shows ---------- */
  get rows() { return InventoryModel.rows(this.S, this.kind, this.q).map(item => ({ item, where: InventoryModel.whereIs(this.S, item, this.today) })); }
  get stats() { return InventoryModel.stats(this.S); }
  get countText() { return `${this.rows.length} of ${this.S.items.length}`; }
  get clashes() { return InventoryModel.clashes(this.S).map(id => InventoryModel.findBooking(this.S, id)).map(b => ({ booking: b, item: InventoryModel.find(this.S, b.item) })); }
  get calendar() { return InventoryModel.month(this.S, this.month); }
  get upgrades() { return InventoryModel.upgrades(this.S); }
  /** projects to book for, newest first → [{ id, title, range }] */
  get projects() { return Object.values(this._fx.projects()).sort((a, b) => (b.updated || 0) - (a.updated || 0)).map(P => ({ id: P.id, title: P.title || 'Untitled', range: InventoryModel.projectRange(P) })); }
  item(id) { return InventoryModel.find(this.S, id); }
  booking(id) { return InventoryModel.findBooking(this.S, id); }
  bookingsOf(id) { return this.S.bookings.filter(b => b.item === id).sort((a, b) => (a.from || '') < (b.from || '') ? 1 : -1); }
  /** how many of an item are free on a booking's dates (leaving that booking out) */
  freeFor(b) { return InventoryModel.available(this.S, this.item(b.item), b.from, b.to, b.id); }
  csv() { return InventoryModel.csv(this.S); }

  /* ---------- screen state ---------- */
  setTab(t) { this.setUi('inv', { tab: t }); }
  setKind(k) { this.setUi('inv', { kind: k }); }
  setQuery(q) { this.q = String(q || ''); this.notify(); }
  shiftMonth(k) { this.setUi('inv', { month: k ? InventoryModel.shiftMonth(this.month, k) : '' }); }

  /* ---------- commands ---------- */
  /** bookings follow project renames, shoot-day changes and deletions (on opening the page) */
  refreshProjects() { const n = InventoryModel.refresh(this.S, this._fx.projects()); if (n) this.commit(() => n, { quiet: true }); return n; }
  add(kind) { return this.commit(() => InventoryModel.add(this.S, kind)); }
  /** typing is quiet; kind, category and condition redraw */
  set(id, k, v) { const it = this.item(id); return this.commit(() => InventoryModel.update(it, k, v), { quiet: !['kind', 'cat', 'condition', 'qty'].includes(k) }); }
  remove(id) { return this.commit(() => InventoryModel.remove(this.S, id)); }
  duplicate(id) { return this.commit(() => InventoryModel.duplicate(this.S, id)); }
  addUpgrade(id) { const it = this.item(id); return it ? this.commit(() => InventoryModel.addUpgrade(it)) : null; }
  setUpgrade(id, uid, k, v) { const it = this.item(id); return this.commit(() => InventoryModel.setUpgrade(it, uid, k, v), { quiet: k !== 'priority' }); }
  removeUpgrade(id, uid) { const it = this.item(id); return it ? this.commit(() => InventoryModel.removeUpgrade(it, uid)) : false; }
  /** o = { item, qty, project, from, to, status, note } → the booking, or null (not gear, or bad dates) */
  book(o) {
    const P = o.project && this._fx.projects()[o.project], pr = P && InventoryModel.projectRange(P);
    return this.commit(() => InventoryModel.addBooking(this.S, Object.assign({}, o, { projectTitle: P ? P.title : (o.projectTitle || ''), auto: !!pr && pr.from === o.from && pr.to === o.to })));
  }
  setBooking(id, k, v) {
    const b = this.booking(id); if (!b) return false;
    if (k === 'project') { const P = this._fx.projects()[v]; return this.commit(() => { b.project = P ? v : ''; b.projectTitle = P ? P.title : ''; return true; }); }
    return this.commit(() => InventoryModel.setBooking(b, k, v), { quiet: k === 'note' });
  }
  removeBooking(id) { return this.commit(() => InventoryModel.removeBooking(this.S, id)); }
}

/** which of a production's gear categories an inventory category goes in */
function invCatFor(cat, cats) {
  if (cats.includes(cat)) return cat;
  const M = { Camera: /camera|video/i, Lenses: /lens|camera|video/i, Lighting: /light|video/i, 'Grip & support': /grip|stand|arm/i, Audio: /micro|audio|mixer/i, Monitoring: /monitor|headphone/i,
    Power: /power|cable/i, 'Media & storage': /media|storage/i, Computers: /tether|digital|interface/i };
  return cats.find(c => M[cat] && M[cat].test(c)) || cats[cats.length - 1];
}

class GearLinkVM extends ViewModel {
  /**
   * @param {object} [opts]  see ViewModel; plus opts.fx: data(), save(), today() as InventoryVM;
   *   holder(P) → the object whose .gear is the project's list;  cats(P) → the project's gear categories
   */
  constructor(opts = {}) {
    super(opts);
    this._fx = Object.assign(inventoryFx(), {
      holder: P => P.mode === 'podcast' ? (P.podcast = P.podcast || {}) : (P.photo = P.photo || blankPhoto()),
      cats: P => GearModel.kind(P.mode).cats,
    }, opts.fx || {});
  }
  get S() { return this._fx.data(); }
  get range() { return InventoryModel.projectRange(this.P); }
  get hasInventory() { return this.S.items.some(InventoryModel.lendable); }
  choices(q, range = this.range) { return InventoryModel.choices(this.S, range, q); }
  /** a gear row that came from the inventory → { text, warn } (null for other rows) */
  status(g) {
    if (!g.inv) return null;
    const it = InventoryModel.find(this.S, g.inv), b = g.book && InventoryModel.findBooking(this.S, g.book);
    if (!it) return { text: 'Inventory item deleted', warn: true };
    if (!b) return { text: 'Not booked — set shoot dates, then book it', warn: true };
    const free = InventoryModel.available(this.S, it, b.from, b.to, b.id), short = (+b.qty || 0) > free;
    return { text: short ? `Clash: only ${free} free ${b.from}–${b.to}` : `Booked from inventory ${b.from}–${b.to}`, warn: short };
  }
  /**
   * add inventory items to the project's gear list and book them → how many were added
   * picks = [{ item: id, qty }]; range = { from, to } (defaults to the shoot days)
   */
  add(picks, range = this.range) {
    const S = this.S, cats = this._fx.cats(this.P); let n = 0;
    const r = this.commit(P => {
      const H = this._fx.holder(P);
      picks.forEach(({ item, qty }) => {
        const it = InventoryModel.find(S, item); if (!InventoryModel.lendable(it)) return;
        const b = range ? InventoryModel.bookForProject(S, P, it.id, qty, range) : null;
        GearModel.add(H, invCatFor(it.cat, cats), { name: InventoryModel.full(it), qty: Math.max(1, +qty || 1), source: 'Owned', status: 'Reserved', notes: it.serial ? 'S/N ' + it.serial : '', inv: it.id, book: b ? b.id : '' });
        n++;
      });
      return n;
    });
    if (r) this._fx.save();
    return r;
  }
  /** a linked row's quantity changed → its booking follows */
  qtyChanged(g) { const b = g.book && InventoryModel.findBooking(this.S, g.book); if (b && InventoryModel.setBooking(b, 'qty', g.qty)) this._fx.save(); }
  /** a linked row is about to be deleted → its booking goes too */
  removing(g) { if (g && g.book && InventoryModel.removeBooking(this.S, g.book)) this._fx.save(); }
  /** a linked row without a booking (no shoot dates when it was added) → book it now */
  bookNow(g, range = this.range) {
    const it = InventoryModel.find(this.S, g.inv); if (!it || !range) return null;
    const b = this.commit(P => { const x = InventoryModel.bookForProject(this.S, P, it.id, g.qty, range); if (x) g.book = x.id; return x; });
    if (b) this._fx.save(); return b;
  }
}
