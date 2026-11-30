'use strict';
/* ===================================================================
   Settings — which sections (tabs) are shown, with presets per
   production type. Global default, optionally overridden per project.
   VIEW (and where the global choice, Prefs, is stored). Rules:
   js/models/settings.model.js; the dialog's draft and commands:
   js/viewmodels/settings.vm.js.
   =================================================================== */
/* this device's choices; the section lists, presets and folding rules they pick from live in js/models/settings.model.js */
const Prefs = { preset: 'all', on: [...SettingsModel.FEATURE_KEYS], region: 'US', fold: { preset: 'balanced', hubs: null } };
async function loadPrefs() {
  let v = null;
  try { v = await DB.getMeta('prefs'); } catch (e) { }
  if (!v) { try { v = JSON.parse(localStorage.getItem('sb-prefs') || 'null'); } catch (e) { } }
  if (v && Array.isArray(v.on)) { Prefs.preset = v.preset || 'custom'; Prefs.on = v.on; } if (v && v.region) Prefs.region = v.region; if (v && v.fold) Prefs.fold = v.fold;
}
async function savePrefs() {
  try { await DB.setMeta('prefs', { preset: Prefs.preset, on: Prefs.on, region: Prefs.region, fold: Prefs.fold }); } catch (e) { }
  try { localStorage.setItem('sb-prefs', JSON.stringify({ preset: Prefs.preset, on: Prefs.on, region: Prefs.region, fold: Prefs.fold })); } catch (e) { }
}
/* the menu rules, with the global choice filled in */
const featureSet = P => SettingsModel.featureSet(P, Prefs);
const featureOn = (P, key) => featureSet(P).has(key);
const foldedHubs = P => SettingsModel.foldedHubs(P, Prefs);
const hubMembers = (P, hub) => SettingsModel.hubMembers(P, hub, Prefs);
const foldedInfo = (P, key) => SettingsModel.foldedInfo(P, key, Prefs);
const buildNav = (P, o) => SettingsModel.buildNav(P, Prefs, o);

/* the sub-tab bar shown above a folded section */
function hubTabs(P, view) {
  const fi = foldedInfo(P, view); if (!fi) return null; UI.hubLast = UI.hubLast || {}; UI.hubLast[fi.hub.id] = view;
  return h('div', { class: 'hub-tabs', role: 'tablist', 'aria-label': SettingsModel.hubLabel(P, fi.hub) }, h('span', { class: 'hub-name' }, icon(fi.hub.icon, 15), SettingsModel.hubLabel(P, fi.hub)), fi.members.map(k => h('a', { class: 'hub-tab' + (k === view ? ' on' : ''), role: 'tab', href: `#/p/${P.id}/${k}` }, SettingsModel.featureLabel(P, k))));
}
function hubHref(P, item) { const fi = item[3]; UI.hubLast = UI.hubLast || {}; const last = UI.hubLast[fi.hub.id]; return `#/p/${P.id}/${fi.members.includes(last) ? last : fi.members[0]}`; }

/* the "Sections & features" dialog: P = the open project (its choice can apply to just this project), or null */
function openSettings(P) {
  const vm = new SettingsVM({ project: () => P || null }), box = h('div');
  const segBtns = (opts, val, set) => h('div', { class: 'seg' }, opts.map(([k, l]) => h('button', { class: val === k ? 'on' : '', onclick: () => set(k) }, l)));
  const device = vm.scoped ? null : deviceSection();
  if (device) device._own = true;   // its own view, redrawn by itself
  const draw = () => morph(box, [
    vm.scoped ? h('div', { class: 'row', style: { marginBottom: '14px' } }, h('span', { class: 'small muted' }, 'Apply to'), segBtns([['project', 'This project only'], ['global', 'All projects']], vm.scope, k => vm.setScope(k)))
      : h('p', { class: 'small muted', style: { marginTop: 0 } }, 'Choose which sections appear in every project’s side menu. Hidden sections keep their data and can be turned back on at any time.'),
    vm.scoped ? null : h('div', { class: 'row', style: { marginBottom: '14px' } }, h('span', { class: 'small muted' }, 'Default standards for new projects'), segBtns(Object.entries(RegionModel.REGIONS).map(([k, r]) => [k, `${r.short} · ${r.label}`]), vm.region, k => vm.setRegion(k))),
    h('div', { class: 'preset-grid' }, Object.entries(SettingsModel.PRESETS).map(([k, p]) => h('button', { class: 'preset' + (vm.preset === k ? ' on' : ''), onclick: () => vm.choosePreset(k) }, h('b', {}, p.label), h('span', { class: 'small muted' }, p.desc)))),
    h('div', { class: 'feat-cols' }, SettingsModel.NAV_GROUPS.map(g => h('div', { class: 'feat-col' }, h('h4', {}, g), SettingsModel.FEATURE_DEFS.filter(f => f[2] === g).map(f => h('label', { class: 'row small' }, h('input', { type: 'checkbox', checked: vm.has(f[0]), disabled: f[0] === 'overview', onchange: e => vm.toggle(f[0], e.target.checked) }), icon(f[3], 14), f[1]))))),
    vm.preset === 'custom' ? h('p', { class: 'small muted' }, 'Custom selection.') : null,
    device,
    h('h3', { style: { fontSize: '15px', margin: '22px 0 4px' } }, 'Fold related tabs together'),
    h('p', { class: 'small muted', style: { margin: '0 0 10px' } }, 'Folded sections share one menu entry with sub-tabs across the top — for example Storyboard, Shot list, Lookbook and Blocking under “Visualize”. What goes together adapts to the project’s format.'),
    h('div', { class: 'preset-grid' }, Object.entries(SettingsModel.FOLD_PRESETS).map(([k, p]) => h('button', { class: 'preset' + (vm.foldPreset === k ? ' on' : ''), onclick: () => vm.chooseFold(k) }, h('b', {}, p.label), h('span', { class: 'small muted' }, p.desc)))),
    h('div', { class: 'feat-cols' }, vm.foldChoices.map(c => h('label', { class: 'fold-opt' }, h('input', { type: 'checkbox', checked: vm.folded(c.hub.id), onchange: e => vm.toggleFold(c.hub.id, e.target.checked) }), h('span', {}, h('b', {}, c.label), h('span', { class: 'small muted', style: { display: 'block' } }, c.members))))),
    vm.canUseGlobal ? h('button', { class: 'btn sm ghost', onclick: () => { vm.useGlobal(); m.close(); Router.refresh(); } }, 'Use the global setting for this project') : null]);
  const unbind = bindView(vm, draw);
  const m = modal({ title: 'Settings — sections & features', wide: true, body: box, onClose: () => { unbind(); if (device && device._unbind) device._unbind(); },
    buttons: [{ label: 'Cancel' }, { label: 'Save', primary: true, onClick: async () => { await vm.save(); Router.refresh(); toast('Settings saved'); } }] });
}

/* the device this copy of the app is laid out for (stored per device, not per project) */
function deviceSection() {
  const vm = new DeviceVM(), box = h('div', { class: 'dev-sec' });
  const verEl = h('b', { class: 'small' }, 'StudioBindahh');
  if (typeof Native === 'object' && Native.active()) Native.version().then(v => { if (v) verEl.textContent = 'StudioBindahh ' + v; });
  const seg = (label, opts, val, set) => h('div', { class: 'row', style: { gap: '10px', flexWrap: 'wrap' } }, h('span', { class: 'small muted' }, label), h('div', { class: 'seg' }, opts.map(([k, l]) => h('button', { class: val === k ? 'on' : '', onclick: () => set(k) }, l))));
  box._unbind = bindView(vm, () => {
    const cur = vm.profile;
    morph(box, [
      h('h3', { style: { fontSize: '15px', margin: '4px 0 4px' } }, 'Device'),
      h('p', { class: 'small muted', style: { margin: '0 0 10px' } }, 'Tailors the layout to the screen this copy of StudioBindahh runs on. Saved on this device only.'),
      h('div', { class: 'dev-grid' }, Object.entries(vm.devices).map(([k, d]) => h('button', { class: 'dev-card' + (cur === k ? ' on' : ''), 'aria-pressed': String(cur === k), onclick: () => vm.setProfile(k) },
        h('span', { class: 'dev-ico' }, icon(k === 'desktop' ? 'monitor' : k === 'ideatab' ? 'tablet' : 'wand', 22)), h('b', {}, d.label), h('span', { class: 'small muted' }, d.desc),
        d.specs ? h('ul', { class: 'dev-specs' }, d.specs.map(x => h('li', {}, x))) : null))),
      h('div', { class: 'small muted', style: { margin: '8px 0 4px' } }, vm.inUse(innerWidth, innerHeight)),
      seg('Touch targets', [['auto', 'Follow device'], ['on', 'Always large'], ['off', 'Always compact']], vm.mode, k => vm.setMode(k)),
      seg('Long tables & lists', [['scroll', 'Scroll'], ['page', 'Pages']], vm.lists, k => vm.setLists(k)),
      typeof Native === 'object' && Native.active() ? h('div', { class: 'row', style: { gap: '10px', flexWrap: 'wrap', marginTop: '6px' } }, h('span', { class: 'small muted' }, 'App'), verEl,
        h('button', { class: 'btn sm', onclick: () => Native.checkNow(true) }, icon('download', 13), 'Check for updates')) : null,
      h('div', { class: 'small muted', style: { margin: '4px 0 0' } }, vm.lists === 'page' ? 'Long tables and lists show a screenful at a time, with ‹ › to turn pages.' : 'Long tables and lists scroll by touch or wheel inside the screen, with no scrollbar — their edges fade where there is more. Short ones still fit or page.')]);
  });
  return box;
}

