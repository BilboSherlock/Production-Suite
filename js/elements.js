'use strict';
/* ===================================================================
   Elements — the app's side of the Breakdown, Props & Wardrobe model.
   A breakdown tag is a *mention* ("bright red sack"); it links to an
   element profile ("Sack") that owns the photos, status, cost, scenes,
   per-scene quantity and — for wardrobe — which cast member wears it in
   which scene. Different phrasings of one thing are aliases of one element.

   The rules live in js/models/breakdown.model.js (tagging, matching) and
   js/models/items.model.js (the elements themselves). What is here needs
   the app: the script's scenes, or recording a change (Store.touch).
   =================================================================== */

/** an element's name as written in a scene, with its quantity there ("Bottle ×2") */
const itemLabel = (x, sid) => x.name + (ItemsModel.qtyIn(x, sid) > 1 ? ` ×${ItemsModel.qtyIn(x, sid)}` : '');
/** tag a mention in a scene (linking or creating its element) and record the change → the tag */
function tagElement(P, sceneId, cat, text, o = {}) { const r = BreakdownModel.tag(P, sceneId, cat, text, o); if (r) Store.touch(); return r; }
/** each scene's plain text, for finding mentions → [{ id, text }] */
const sceneTexts = P => getScenes(P).map(s => ({ id: s.id, text: sceneBlocks(P, s).map(b => stripRich(b.text)).join('\n') }));
