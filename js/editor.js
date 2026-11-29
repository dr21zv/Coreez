// Hospital floor-plan editor: walls, rooms, doors, furniture, room names and story markers.
// Two plans: "part1" is the playable hospital (layout/hospital.json), "part2" a new floor drawn from
// a blank page (part2.json) that the story checks leave alone. Each keeps its own draft in the browser.
import {FLOOR, ROOMS, DOORS, STORY_DOORS, KINDS, DEFAULT_LAYOUT, STORY_FURN, PIN_NAMES, checkLayout, footprint, isDoor} from './layout.js';
import {FC} from './data.js';

const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const DRAFT = {part1: 'k5_layout_draft', part2: 'k5_layout_draft_part2'};
// default size of new pieces (tiles); everything else is 1x1
const SIZE = {desk: [2, 1], cdesk: [2, 1], counter: [3, 1], chairs: [2, 1], bench: [2, 1], sofa: [3, 1], bed: [2, 1], ana: [2, 1], shelfL: [2, 1], kitchen: [2, 1],
  lockers: [2, 1], table: [2, 1], crates: [2, 1], stshelf: [3, 1], couch: [1, 2],
  xray: [2, 2], ct: [3, 2], mri: [3, 2], lightbox: [2, 1], crib: [2, 1], toys: [2, 1], rug: [2, 2], screens: [3, 1], conf: [4, 2], server: [1, 1], waste: [2, 1]};
const PIN_COL = {spawn: '#4fd27a', anahit: '#ffffff', aram: '#4f8a6e', guard: '#2f3e5c'};
const pinColor = id => PIN_COL[id] || (id.startsWith('tri') ? '#e86f5f' : id.startsWith('inj') ? '#d8322e' : '#e8a93c');
const pinShort = id => ({spawn: '▶', anahit: 'Ան', aram: 'Ար', guard: 'Պհ'})[id] || (id.startsWith('tri') ? 'Տ' + (+id.slice(3) + 1) : id.startsWith('inj') ? 'Վ' + (+id.slice(3) + 1) : '•');

// ---------- state ----------
let plan = 'part1';
let L = clone(DEFAULT_LAYOUT);
let tool = 'select', room = 'c', doorCh = '5', kind = 'pchair', shape = 'free';
// the selection: any number of pieces ({t:'furn'|'label', i} or {t:'pin', id}) and, after a box
// selection, the rectangle of tiles it covered (for filling, walling or copying an area)
let sel = {items: [], rect: null};
let clip = null;             // copied pieces and tiles
let hoverW = [0, 0];         // last pointer position on the map (paste goes there)
const undo = [], redo = [];
let view = {s: 28, ox: 20, oy: 20};
const story = () => plan === 'part1';

function snapshot() { undo.push(JSON.stringify(L)); if (undo.length > 120) undo.shift(); redo.length = 0; }
function restore(json) { L = JSON.parse(json); clearSel(); changed(false); }
$('undoB').onclick = () => { if (!undo.length) return; redo.push(JSON.stringify(L)); restore(undo.pop()); };
$('redoB').onclick = () => { if (!redo.length) return; undo.push(JSON.stringify(L)); restore(redo.pop()); };

let saveT;
function changed(save = true) {
  if (save) { clearTimeout(saveT); saveT = setTimeout(saveDraft, 300); }
  validate(); props(); draw();
}
function saveDraft() { try { localStorage.setItem(DRAFT[plan], JSON.stringify(L)); } catch (e) { /* storage blocked */ } }
let toastT;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2800); }

// ---------- selection helpers ----------
const same = (a, b) => a.t === b.t && (a.t === 'pin' ? a.id === b.id : a.i === b.i);
const isSel = h => sel.items.some(x => same(x, h));
function clearSel() { sel = {items: [], rect: null}; }
function setSel(items, rect = null) { sel = {items, rect}; props(); draw(); }
function toggleSel(h) { sel.items = isSel(h) ? sel.items.filter(x => !same(x, h)) : [...sel.items, h]; props(); draw(); }
const allItems = () => [...L.furn.map((_, i) => ({t: 'furn', i})), ...L.labels.map((_, i) => ({t: 'label', i})), ...Object.keys(L.pins).map(id => ({t: 'pin', id}))];
const posOf = h => h.t === 'furn' ? [L.furn[h.i].x, L.furn[h.i].y] : h.t === 'pin' ? [...L.pins[h.id]] : [L.labels[h.i][1], L.labels[h.i][2]];
function setPos(h, [x, y]) {
  if (h.t === 'furn') { L.furn[h.i].x = Math.round(x); L.furn[h.i].y = Math.round(y); }
  else if (h.t === 'pin') L.pins[h.id] = [+x.toFixed(2), +y.toFixed(2)];
  else { L.labels[h.i][1] = +x.toFixed(2); L.labels[h.i][2] = +y.toFixed(2); }
}

// ---------- panel ----------
$('roomS').innerHTML = Object.entries(ROOMS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
$('roomS').value = room; $('roomS').onchange = e => { room = e.target.value; $('roomS2').value = room; };
$('roomS2').innerHTML = $('roomS').innerHTML; $('roomS2').value = room; $('roomS2').onchange = e => { room = e.target.value; $('roomS').value = room; };
$('doorS').innerHTML = Object.entries(DOORS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
$('doorS').value = doorCh; $('doorS').onchange = e => doorCh = e.target.value;
$('cat').innerHTML = Object.entries(KINDS).map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === kind}"><i style="background:${(FC[k] || ['#aaa'])[0]}"></i>${n}</button>`).join('');
$('cat').onclick = e => { const b = e.target.closest('button'); if (!b) return; kind = b.dataset.k; $('cat').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
document.querySelectorAll('.shape').forEach(g => g.onclick = e => { const b = e.target.closest('button'); if (!b) return; shape = b.dataset.s; document.querySelectorAll('.shape button').forEach(x => x.setAttribute('aria-pressed', x.dataset.s === shape)); });
function setTool(t) {
  tool = t;
  $('tools').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
  for (const [id, tt] of [['optSelect', 'select'], ['optFloor', 'floor'], ['optWall', 'wall'], ['optDoor', 'door'], ['optFurn', 'furn'], ['optLabel', 'label'], ['optRoom', 'room'], ['optErase', 'erase'], ['optPan', 'pan']]) $(id).hidden = t !== tt;
  $('cv').style.cursor = t === 'select' ? 'default' : t === 'pan' ? 'grab' : 'crosshair';
}
$('tools').onclick = e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.t); };
$('menuB').onclick = () => $('side').classList.toggle('open');

function validate() {
  const box = $('chk');
  if (!story()) {
    const rooms = new Set(L.map.join('').replace(/[#1-9e]/g, ''));
    box.className = 'chk ok';
    box.innerHTML = `📐 Նոր հատակագիծ (մաս 2)՝ ${W()}×${H()}, ${rooms.size} տեսակի սենյակ, ${L.furn.length} կահույք, ${L.labels.length} անուն։ Պատմության ստուգումներ չկան։`;
  } else {
    const c = checkLayout(L);
    box.className = 'chk ' + (c.ok ? 'ok' : 'bad');
    box.innerHTML = c.ok ? '✅ Ամեն ինչ տեղում է. խաղը կաշխատի այս հատակագծով։'
      : `⚠️ ${c.doorsOk ? 'Պակասող մասերը խաղը կվերադարձնի իրենց սկզբնական տեղը.' : 'Առանց այս դռների խաղը կօգտագործի սկզբնական հիվանդանոցը.'}<ul>${c.problems.slice(0, 12).map(p => `<li>${p}</li>`).join('')}</ul>`
        + `<button id="fixB" style="margin-top:6px">Վերադարձնել պակասողները</button>`;
    const f = $('fixB'); if (f) f.onclick = () => { snapshot(); const fx = checkLayout(L).fixed; L.furn = fx.furn; L.pins = fx.pins; toast('Կահույքն ու նշիչները վերադարձվեցին։ Դռները նկարիր «Դուռ» գործիքով։'); changed(); };
  }
  $('wI').value = W(); $('hI').value = H();
  $('resetB').textContent = 'Սկզբնականը'; $('blankB').hidden = story();
  $('playB').hidden = !story();
}

function props() {
  const P = $('props'), n = sel.items.length, r = sel.rect;
  if (!n && !r) { P.hidden = true; return; }
  P.hidden = false;
  const furnSel = sel.items.filter(h => h.t === 'furn').map(h => L.furn[h.i]).filter(Boolean);
  const area = r ? `<div class="area"><b>Տարածք՝ ${r.x1 - r.x0 + 1}×${r.y1 - r.y0 + 1}</b>
      <div class="row"><button id="aFill">▢ Ներկել ընտրված տեսակով</button><button id="aRoom">⬚ Դարձնել սենյակ (պատերով)</button><button id="aWall">▦ Դարձնել պատ</button><button id="aClear">Մաքրել կահույքը</button></div></div>` : '';
  if (n === 1 && !r) {
    const h = sel.items[0];
    if (h.t === 'furn') {
      const o = L.furn[h.i]; if (!o) { clearSel(); P.hidden = true; return; }
      const st = story() && STORY_FURN[o.id];
      P.innerHTML = `<b>${KINDS[o.k]}</b>${st ? `<span class="note">⭐ ${st}</span>` : ''}
        <div class="row"><label>Լայն. <input type="number" id="pw" min="1" max="8" value="${o.w}"></label><label>Խոր. <input type="number" id="pd" min="1" max="8" value="${o.d || 1}"></label></div>
        <div class="row"><button id="prot">⟳ Պտտել (R)</button><button id="pdup">Կրկնօրինակել</button><button id="pdel">🗑 Ջնջել</button></div>`;
      $('pw').onchange = e => { snapshot(); o.w = Math.max(1, Math.min(8, +e.target.value || 1)); changed(); };
      $('pd').onchange = e => { snapshot(); const d = Math.max(1, Math.min(8, +e.target.value || 1)); if (d > 1) o.d = d; else delete o.d; changed(); };
    } else if (h.t === 'pin') {
      P.innerHTML = `<b>${PIN_NAMES[h.id] || h.id}</b><span class="note">Պատմության նշիչ։ Քաշիր՝ տեղափոխելու համար։</span>`;
    } else {
      const lb = L.labels[h.i];
      P.innerHTML = `<b>Սենյակի անուն</b><input id="ptxt" value="${lb[0].replace(/"/g, '&quot;')}"><div class="row"><button id="psign" aria-pressed="${lb[4] === 'c'}">Ցուցանակ</button><button id="pdup">Կրկնօրինակել</button><button id="pdel">🗑 Ջնջել</button></div>`;
      $('psign').onclick = () => { snapshot(); if (lb[4] === 'c') lb.length = 3; else { lb[3] = 1.5; lb[4] = 'c'; } changed(); };
      $('ptxt').oninput = e => { lb[0] = e.target.value; changed(); };
      $('ptxt').onfocus = () => snapshot();
    }
  } else {
    const nl = sel.items.filter(h => h.t === 'label').length, np = sel.items.filter(h => h.t === 'pin').length;
    P.innerHTML = n ? `<b>Ընտրված է ${n}</b><span class="note">${[furnSel.length && furnSel.length + ' կահույք', nl && nl + ' անուն', np && np + ' նշիչ'].filter(Boolean).join(', ')}։ Քաշիր ընտրվածներից մեկը՝ բոլորը միասին տեղափոխելու համար, կամ սլաքներով։</span>
      <div class="row">${furnSel.length ? '<button id="prot">⟳ Պտտել (R)</button>' : ''}<button id="pdup">Կրկնօրինակել (Ctrl+D)</button><button id="pcopy">Պատճենել (Ctrl+C)</button><button id="pdel">🗑 Ջնջել (Del)</button></div>` + area : area;
  }
  const on = (id, f) => { const b = $(id); if (b) b.onclick = f; };
  on('prot', rotateSel); on('pdel', deleteSel); on('pdup', duplicateSel); on('pcopy', copySel);
  on('aFill', () => areaDo('fill')); on('aRoom', () => areaDo('room')); on('aWall', () => areaDo('wall')); on('aClear', () => areaDo('clear'));
}
const newId = k => { let i = 1; while (L.furn.some(o => o.id === k + '_' + i)) i++; return k + '_' + i; };
function rotateSel() {
  const fs = sel.items.filter(h => h.t === 'furn'); if (!fs.length) return;
  snapshot(); fs.forEach(h => { const o = L.furn[h.i]; o.r = ((o.r || 0) + 1) % 4; if (!o.r) delete o.r; }); changed();
}
function deleteSel() {
  const fs = sel.items.filter(h => h.t === 'furn').map(h => h.i), ls = sel.items.filter(h => h.t === 'label').map(h => h.i);
  if (!fs.length && !ls.length) { if (sel.items.length) toast('Նշիչները չեն ջնջվում, միայն տեղափոխվում են։'); return; }
  const st = story() ? fs.map(i => STORY_FURN[L.furn[i].id]).filter(Boolean) : [];
  if (st.length && !confirm(`Ընտրվածների մեջ պատմության մասեր կան (${st.join(', ')})։ Եթե ջնջես, խաղը դրանք կվերադարձնի իրենց սկզբնական տեղը։ Ջնջե՞լ։`)) return;
  snapshot();
  fs.sort((a, b) => b - a).forEach(i => L.furn.splice(i, 1));
  ls.sort((a, b) => b - a).forEach(i => L.labels.splice(i, 1));
  toast(`Ջնջվեց՝ ${fs.length + ls.length}`);
  sel.items = sel.items.filter(h => h.t === 'pin'); changed();
}
// copy: the selected furniture and names, plus the tiles of a box selection, relative to its corner
function copySel() {
  const fs = sel.items.filter(h => h.t === 'furn').map(h => clone(L.furn[h.i])), ls = sel.items.filter(h => h.t === 'label').map(h => clone(L.labels[h.i]));
  const r = sel.rect;
  if (!fs.length && !ls.length && !r) return;
  const pts = [...fs.map(o => [o.x, o.y]), ...ls.map(l => [l[1], l[2]])];
  const ox = r ? r.x0 : Math.floor(Math.min(...pts.map(p => p[0]))), oy = r ? r.y0 : Math.floor(Math.min(...pts.map(p => p[1])));
  clip = {furn: fs.map(o => ({...o, x: o.x - ox, y: o.y - oy})), labels: ls.map(l => { const c = [...l]; c[1] -= ox; c[2] -= oy; return c; }),
    tiles: r ? L.map.slice(r.y0, r.y1 + 1).map(row => row.slice(r.x0, r.x1 + 1)) : null};
  toast('Պատճենվեց։ Ctrl+V՝ տեղադրել մկնիկի տեղում։');
}
function paste(at) {
  if (!clip) return toast('Նախ պատճենիր (Ctrl+C)։');
  snapshot();
  const [ax, ay] = at.map(Math.floor), items = [];
  if (clip.tiles) clip.tiles.forEach((row, j) => [...row].forEach((ch, i) => setCell(ax + i, ay + j, ch)));
  clip.furn.forEach(o => { const n = {...clone(o), id: newId(o.k), x: o.x + ax, y: o.y + ay}; L.furn.push(n); items.push({t: 'furn', i: L.furn.length - 1}); });
  clip.labels.forEach(l => { const c = [...l]; c[1] = +(c[1] + ax).toFixed(2); c[2] = +(c[2] + ay).toFixed(2); L.labels.push(c); items.push({t: 'label', i: L.labels.length - 1}); });
  sel = {items, rect: clip.tiles ? {x0: ax, y0: ay, x1: ax + clip.tiles[0].length - 1, y1: ay + clip.tiles.length - 1} : null};
  changed();
}
function duplicateSel() {
  if (!sel.items.some(h => h.t !== 'pin')) return;
  const keep = clip; copySel(); const r = sel.rect;
  const fs = sel.items.filter(h => h.t === 'furn').map(h => L.furn[h.i]), ls = sel.items.filter(h => h.t === 'label').map(h => L.labels[h.i]);
  const pts = [...fs.map(o => [o.x, o.y]), ...ls.map(l => [l[1], l[2]])];
  const ox = r ? r.x0 : Math.floor(Math.min(...pts.map(p => p[0]))), oy = r ? r.y0 : Math.floor(Math.min(...pts.map(p => p[1])));
  clip.tiles = null; paste([ox + 1, oy + 1]); clip = keep;
}
// area actions on the box-selected tiles
function areaDo(what) {
  const r = sel.rect; if (!r) return;
  snapshot();
  if (what === 'clear') {
    const n = L.furn.length;
    L.furn = L.furn.filter(o => { const {W: fw, D: fd} = footprint(o); return story() && STORY_FURN[o.id] || o.x + fw - 1 < r.x0 || o.x > r.x1 || o.y + fd - 1 < r.y0 || o.y > r.y1; });
    sel.items = []; toast(`Հանվեց՝ ${n - L.furn.length} կահույք`);
  } else fillRect(r, what === 'wall' ? '#' : room, what === 'room');
  changed();
}
function fillRect(r, ch, walls) {
  for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
    const edge = x === r.x0 || x === r.x1 || y === r.y0 || y === r.y1;
    if (walls && edge) { if (!isDoor(cell(x, y))) setCell(x, y, '#'); }
    else setCell(x, y, ch);
  }
}
function nudge(dx, dy) {
  if (!sel.items.length) return;
  snapshot(); sel.items.forEach(h => { const [x, y] = posOf(h); setPos(h, [x + dx, y + dy]); }); changed();
}

// ---------- keys ----------
let spaceDown = false;
addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; });
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (e.key === ' ') { spaceDown = true; e.preventDefault(); return; }
  if (mod && k === 'z') { e.preventDefault(); (e.shiftKey ? $('redoB') : $('undoB')).click(); }
  else if (mod && k === 'y') { e.preventDefault(); $('redoB').click(); }
  else if (mod && k === 'a') { e.preventDefault(); setTool('select'); setSel(allItems()); toast('Ընտրվեց ամբողջը'); }
  else if (mod && k === 'c') { e.preventDefault(); copySel(); }
  else if (mod && k === 'v') { e.preventDefault(); paste(hoverW); }
  else if (mod && k === 'd') { e.preventDefault(); duplicateSel(); }
  else if (k === 'r' && !mod) rotateSel();
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); }
  else if (e.key === 'Escape') { clearSel(); props(); draw(); }
  else if (e.key.startsWith('Arrow') && sel.items.length) { e.preventDefault(); nudge(e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0); }
  else if (!mod) { const t = {v: 'select', w: 'wall', f: 'floor', d: 'door', m: 'furn', n: 'label', b: 'room', x: 'erase', h: 'pan'}[k]; if (t) setTool(t); }
});
$('selAllB').onclick = () => setSel(allItems());
$('selNoneB').onclick = () => setSel([]);
$('pasteB').onclick = () => paste([Math.floor(W() / 2) - 1, Math.floor(H() / 2) - 1]);

// ---------- map editing ----------
const W = () => L.map[0].length, H = () => L.map.length;
const cell = (x, y) => (y >= 0 && y < H() && x >= 0 && x < W()) ? L.map[y][x] : null;
function setCell(x, y, ch) {
  if (cell(x, y) === null || cell(x, y) === ch) return false;
  const r = L.map[y]; L.map[y] = r.slice(0, x) + ch + r.slice(x + 1); return true;
}
$('sizeB').onclick = () => {
  const w = Math.max(8, Math.min(80, +$('wI').value || W())), h = Math.max(8, Math.min(80, +$('hI').value || H()));
  if (w === W() && h === H()) return;
  snapshot();
  L.map = Array.from({length: h}, (_, y) => y < L.map.length ? L.map[y].padEnd(w, '#').slice(0, w) : '#'.repeat(w));
  L.furn = L.furn.filter(o => o.x < w && o.y < h);
  changed(); fit();
};
// a blank floor: an outer wall round one big corridor-floored hall
function blank(w = 30, h = 22) {
  return {v: 1, plan: 'part2', map: Array.from({length: h}, (_, y) => y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + 'c'.repeat(w - 2) + '#'),
    labels: [], furn: [], pins: {}};
}

// ---------- plans ----------
// the plan as it is in the repository (layout/hospital.json or layout/part2.json)
async function repoPlan(p) {
  try { const r = await fetch(p === 'part2' ? 'layout/part2.json' : 'layout/hospital.json', {cache: 'no-cache'}); if (r.ok) return await r.json(); } catch (e) { /* none */ }
  return p === 'part2' ? blank() : clone(DEFAULT_LAYOUT);
}
function loadPlan(p, data) {
  saveDraft();
  plan = p; $('planS').value = p; undo.length = 0; redo.length = 0; clearSel();
  try { localStorage.setItem('k5_editor_plan', p); } catch (e) { /* none */ }
  let d = data;
  if (!d) try { d = JSON.parse(localStorage.getItem(DRAFT[p]) || 'null'); } catch (e) { /* none */ }
  if (!d && p === 'part2') d = blank();
  if (d) L = {v: 1, labels: [], furn: [], pins: {}, ...d};
  if (p === 'part2') L.plan = 'part2'; else delete L.plan;
  changed(); fit();
}
$('planS').onchange = async e => {
  const p = e.target.value;
  let has = false; try { has = !!localStorage.getItem(DRAFT[p]); } catch (err) { /* none */ }
  if (!has) { saveDraft(); loadPlan(p, await repoPlan(p)); } else loadPlan(p);
  toast(p === 'part2' ? 'Մաս 2՝ նոր հատակագիծ։ Առաջին մասին չի դիպչում։' : 'Գլուխ 1՝ խաղի հիվանդանոցը։');
};

// ---------- drawing ----------
const cv = $('cv'), ctx = cv.getContext('2d');
let dpr = 1;
function resize() { dpr = Math.min(devicePixelRatio || 1, 2); cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr; draw(); }
addEventListener('resize', resize);
function fit() {
  const w = cv.clientWidth, h = cv.clientHeight;
  view.s = Math.max(8, Math.min(60, Math.min((w - 30) / W(), (h - 30) / H())));
  view.ox = (w - W() * view.s) / 2; view.oy = (h - H() * view.s) / 2; draw();
}
const toScreen = (x, y) => [view.ox + x * view.s, view.oy + y * view.s];
const toWorld = (sx, sy) => [(sx - view.ox) / view.s, (sy - view.oy) / view.s];
const DOOR_COL = {'1': '#b84a3a', '2': '#b58ad6', '3': '#e8a93c', '4': '#5f9ae8', '7': '#7d5636', e: '#7fd0e8', '9': '#4fd27a'};
const tileRect = (ax, ay, bx, by) => ({x0: Math.max(0, Math.floor(Math.min(ax, bx))), y0: Math.max(0, Math.floor(Math.min(ay, by))), x1: Math.min(W() - 1, Math.floor(Math.max(ax, bx))), y1: Math.min(H() - 1, Math.floor(Math.max(ay, by)))});
function rectPath(r, col, dash, fill) {
  const [sx, sy] = toScreen(r.x0, r.y0), w = (r.x1 - r.x0 + 1) * view.s, h = (r.y1 - r.y0 + 1) * view.s;
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(sx, sy, w, h); }
  ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash(dash); ctx.strokeRect(sx + 1, sy + 1, w - 2, h - 2); ctx.setLineDash([]);
}

function draw() {
  const s = view.s;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#1a120d'; ctx.fillRect(0, 0, cv.clientWidth, cv.clientHeight);
  for (let y = 0; y < H(); y++) for (let x = 0; x < W(); x++) {
    const ch = L.map[y][x], [sx, sy] = toScreen(x, y);
    if (ch === '#') { ctx.fillStyle = '#6b5240'; ctx.fillRect(sx, sy, s + .5, s + .5); continue; }
    ctx.fillStyle = FLOOR[ch] || '#ddd'; ctx.fillRect(sx, sy, s + .5, s + .5);
    if (isDoor(ch)) {
      ctx.fillStyle = DOOR_COL[ch] || '#8a5a36'; ctx.fillRect(sx + s * .15, sy + s * .15, s * .7, s * .7);
      ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(8, s * .42)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(ch === 'e' ? 'Մ' : STORY_DOORS.includes(ch) ? ch : '', sx + s / 2, sy + s / 2 + 1);
    }
  }
  // grid
  if (s >= 12) {
    ctx.strokeStyle = '#00000018'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= W(); x++) { const [sx] = toScreen(x, 0); ctx.moveTo(sx + .5, view.oy); ctx.lineTo(sx + .5, view.oy + H() * s); }
    for (let y = 0; y <= H(); y++) { const [, sy] = toScreen(0, y); ctx.moveTo(view.ox, sy + .5); ctx.lineTo(view.ox + W() * s, sy + .5); }
    ctx.stroke();
  }
  if (sel.rect) rectPath(sel.rect, '#e8a93c', [6, 4], '#e8a93c22');
  // room names
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  L.labels.forEach(([t, x, y, size, align], i) => {
    const [sx, sy] = toScreen(x, y), on = isSel({t: 'label', i});
    if (align === 'c') {
      const fs = Math.max(9, s * .36 * (size || 1));
      ctx.font = `800 ${fs}px "Noto Serif Armenian",serif`;
      const tw = ctx.measureText(t).width;
      ctx.fillStyle = on ? '#c0262b' : '#2f6f63'; ctx.fillRect(sx - tw / 2 - fs * .5, sy - fs * .75, tw + fs, fs * 1.5);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t, sx, sy);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    } else {
      ctx.font = `700 ${Math.max(9, s * .42 * (size || 1))}px "Noto Serif Armenian",serif`;
      ctx.fillStyle = on ? '#c0262b' : '#2b1f1799'; ctx.fillText(t, sx, sy);
    }
  });
  // furniture
  L.furn.forEach((o, i) => {
    const {W: fw, D: fd} = footprint(o), [sx, sy] = toScreen(o.x, o.y), [c1, c2] = FC[o.k] || ['#aaa', '#888'];
    ctx.fillStyle = c1; ctx.fillRect(sx + 2, sy + 2, fw * s - 4, fd * s - 4);
    ctx.strokeStyle = c2; ctx.lineWidth = 2; ctx.strokeRect(sx + 2, sy + 2, fw * s - 4, fd * s - 4);
    // front marker (which side people use)
    const r = o.r || 0, f = [[0, 1], [1, 0], [0, -1], [-1, 0]][r];
    ctx.fillStyle = '#2b1f17aa';
    const cx = sx + fw * s / 2, cy = sy + fd * s / 2;
    ctx.beginPath(); ctx.arc(cx + f[0] * (fw * s / 2 - 5), cy + f[1] * (fd * s / 2 - 5), Math.max(2, s * .08), 0, 7); ctx.fill();
    if (story() && STORY_FURN[o.id]) { ctx.strokeStyle = '#e8a93c'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.strokeRect(sx + .5, sy + .5, fw * s - 1, fd * s - 1); ctx.setLineDash([]); }
    if (s >= 22) { ctx.fillStyle = '#2b1f17'; ctx.font = `600 ${Math.min(11, s * .3)}px "Noto Sans Armenian",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KINDS[o.k].split(' ')[0].slice(0, Math.max(4, Math.floor(fw * s / 7))), cx, cy); }
    if (isSel({t: 'furn', i})) { ctx.strokeStyle = '#c0262b'; ctx.lineWidth = 3; ctx.strokeRect(sx, sy, fw * s, fd * s); ctx.fillStyle = '#c0262b22'; ctx.fillRect(sx, sy, fw * s, fd * s); }
  });
  // pins
  Object.entries(L.pins).forEach(([id, [x, y]]) => {
    const [sx, sy] = toScreen(x, y), r = Math.max(6, s * .28), on = isSel({t: 'pin', id});
    ctx.fillStyle = pinColor(id); ctx.strokeStyle = on ? '#c0262b' : '#2b1f17'; ctx.lineWidth = on ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = id === 'anahit' ? '#2b1f17' : '#fff'; ctx.font = `800 ${r * .9}px "Noto Sans Armenian",system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pinShort(id), sx, sy + 1);
  });
  // what is being dragged out right now
  if (drag && drag.box) {
    const [ax, ay] = toScreen(drag.wx, drag.wy), [bx, by] = toScreen(drag.cx, drag.cy);
    ctx.fillStyle = '#5f9ae833'; ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    ctx.strokeStyle = '#5f9ae8'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]); ctx.strokeRect(Math.min(ax, bx) + .5, Math.min(ay, by) + .5, Math.abs(bx - ax), Math.abs(by - ay)); ctx.setLineDash([]);
  }
  if (drag && drag.rectTool) {
    const r = tileRect(drag.wx, drag.wy, drag.cx, drag.cy);
    rectPath(r, drag.rectTool === 'wall' ? '#6b5240' : '#2f6f63', [], drag.rectTool === 'wall' ? '#6b524088' : (FLOOR[room] || '#ddd') + 'aa');
    const [sx, sy] = toScreen(r.x1 + 1, r.y1 + 1);
    ctx.fillStyle = '#1f1712dd'; ctx.font = '700 12px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const t = `${r.x1 - r.x0 + 1}×${r.y1 - r.y0 + 1}`; const tw = ctx.measureText(t).width;
    ctx.fillRect(sx + 4, sy + 4, tw + 10, 18); ctx.fillStyle = '#fff3e2'; ctx.fillText(t, sx + 9, sy + 7);
  }
}

// ---------- hit testing ----------
function hit(wx, wy) {
  const r = .35;
  for (const [id, [x, y]] of Object.entries(L.pins)) if (Math.hypot(wx - x, wy - y) < r) return {t: 'pin', id};
  for (let i = L.furn.length - 1; i >= 0; i--) { const o = L.furn[i], {W: fw, D: fd} = footprint(o); if (wx >= o.x && wx < o.x + fw && wy >= o.y && wy < o.y + fd) return {t: 'furn', i}; }
  for (let i = 0; i < L.labels.length; i++) {
    const [t, x, y, size, align] = L.labels[i], half = t.length * .14 * (size || 1);
    if (align === 'c' ? Math.abs(wx - x) < half + .2 && Math.abs(wy - y) < .4 : wx >= x && wx < x + t.length * .3 && wy > y - .5 && wy < y + .1) return {t: 'label', i};
  }
  return null;
}
// everything inside a box (furniture that overlaps it, names and markers whose point is in it)
function inBox(ax, ay, bx, by) {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by), out = [];
  L.furn.forEach((o, i) => { const {W: fw, D: fd} = footprint(o); if (o.x < x1 && o.x + fw > x0 && o.y < y1 && o.y + fd > y0) out.push({t: 'furn', i}); });
  L.labels.forEach((l, i) => { if (l[1] >= x0 && l[1] <= x1 && l[2] >= y0 && l[2] <= y1) out.push({t: 'label', i}); });
  Object.entries(L.pins).forEach(([id, [x, y]]) => { if (x >= x0 && x <= x1 && y >= y0 && y <= y1) out.push({t: 'pin', id}); });
  return out;
}

// ---------- pointer ----------
const pts = new Map();
let drag = null, pinch = null;
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, e.deltaY > 0 ? 1 / 1.15 : 1.15); }, {passive: false});
function zoomAt(sx, sy, f) {
  const [wx, wy] = toWorld(sx, sy);
  view.s = Math.max(6, Math.min(90, view.s * f));
  view.ox = sx - wx * view.s; view.oy = sy - wy * view.s; draw();
}
$('zInB').onclick = () => zoomAt(cv.clientWidth / 2, cv.clientHeight / 2, 1.25);
$('zOutB').onclick = () => zoomAt(cv.clientWidth / 2, cv.clientHeight / 2, 1 / 1.25);
$('fitB').onclick = fit;
const panStart = e => ({pan: true, sx: e.offsetX, sy: e.offsetY, ox: view.ox, oy: view.oy});

cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  pts.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = {d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]}; if (drag && drag.paint) undo.pop(); drag = null; return; }
  $('side').classList.remove('open');
  const [wx, wy] = toWorld(e.offsetX, e.offsetY), tx = Math.floor(wx), ty = Math.floor(wy);
  if (e.button === 1 || e.button === 2 || spaceDown || tool === 'pan') { drag = panStart(e); cv.style.cursor = 'grabbing'; return; }
  if (tool === 'select') {
    const h = hit(wx, wy);
    if (h && (e.shiftKey || e.ctrlKey || e.metaKey)) { toggleSel(h); return; }
    if (h) {
      if (!isSel(h)) setSel([h]);
      snapshot();
      drag = {move: sel.items.map(x => ({h: x, start: posOf(x)})), wx, wy, moved: false};
    } else {
      // empty floor: drag out a box to select (Shift adds to what is selected)
      drag = {box: true, add: e.shiftKey, wx, wy, cx: wx, cy: wy};
    }
    return;
  }
  if (tool === 'wall' || tool === 'floor') {
    snapshot();
    if (shape === 'rect' || e.shiftKey) { drag = {rectTool: tool, wx, wy, cx: wx, cy: wy}; draw(); return; }
    drag = {paint: tool === 'wall' ? '#' : room}; paint(tx, ty, drag.paint); return;
  }
  if (tool === 'room') { snapshot(); drag = {rectTool: 'room', wx, wy, cx: wx, cy: wy}; draw(); return; }
  if (tool === 'erase') { snapshot(); drag = {erase: true, n: 0}; eraseAt(wx, wy); return; }
  if (tool === 'door') {
    const c = cell(tx, ty);
    if (c === null) return;
    snapshot();
    if (story() && STORY_DOORS.includes(doorCh)) for (let y = 0; y < H(); y++) for (let x = 0; x < W(); x++) if (L.map[y][x] === doorCh && (x !== tx || y !== ty)) setCell(x, y, '#');
    setCell(tx, ty, doorCh); changed(); return;
  }
  if (tool === 'furn') {
    if (cell(tx, ty) === null) return;
    snapshot();
    const [w, d] = SIZE[kind] || [1, 1], o = {id: newId(kind), k: kind, x: tx, y: ty, w};
    if (d > 1) o.d = d;
    L.furn.push(o); sel = {items: [{t: 'furn', i: L.furn.length - 1}], rect: null};
    if (cell(tx, ty) === '#' || isDoor(cell(tx, ty))) toast('Կահույքը դրվեց պատի կամ դռան վրա. տեղափոխիր այն հատակ։');
    changed(); return;
  }
  if (tool === 'label') {
    const h = hit(wx, wy);
    if (h && h.t === 'label') { setSel([h]); return; }
    snapshot(); L.labels.push(['Նոր սենյակ', +wx.toFixed(1), +wy.toFixed(1)]); sel = {items: [{t: 'label', i: L.labels.length - 1}], rect: null}; changed();
    setTimeout(() => { const i = $('ptxt'); if (i) { i.focus(); i.select(); } }, 30);
  }
});
function eraseAt(wx, wy) {
  const h = hit(wx, wy);
  if (!h || h.t === 'pin') return;
  if (h.t === 'furn') {
    if (story() && STORY_FURN[L.furn[h.i].id]) { if (!drag.warned) toast('Պատմության կահույքը ռետինով չի ջնջվում. ընտրիր այն և սեղմիր «Ջնջել»։'); drag.warned = true; return; }
    L.furn.splice(h.i, 1);
  } else L.labels.splice(h.i, 1);
  drag.n++; clearSel(); draw();
}
cv.addEventListener('pointermove', e => {
  const [wx, wy] = toWorld(e.offsetX, e.offsetY), tx = Math.floor(wx), ty = Math.floor(wy);
  hoverW = [wx, wy];
  const c = cell(tx, ty);
  $('hover').textContent = c === null ? '' : `${tx}, ${ty} · ${c === '#' ? 'պատ' : isDoor(c) ? DOORS[c] || 'դուռ' : ROOMS[c] || c}`;
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (pinch && pts.size === 2) {
    const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    view.ox += m[0] - pinch.m[0]; view.oy += m[1] - pinch.m[1]; zoomAt(m[0], m[1], d / pinch.d); pinch = {d, m}; return;
  }
  if (!drag) return;
  if (drag.pan) { view.ox = drag.ox + e.offsetX - drag.sx; view.oy = drag.oy + e.offsetY - drag.sy; draw(); return; }
  if (drag.paint) { paint(tx, ty, drag.paint); return; }
  if (drag.erase) { eraseAt(wx, wy); return; }
  if (drag.box || drag.rectTool) { drag.cx = wx; drag.cy = wy; draw(); return; }
  if (drag.move) {
    const dx = wx - drag.wx, dy = wy - drag.wy;
    if (Math.hypot(dx, dy) > .1) drag.moved = true;
    drag.move.forEach(({h, start}) => setPos(h, [start[0] + dx, start[1] + dy]));
    draw();
  }
});
const endP = e => {
  pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
  const d = drag; drag = null;
  setTool(tool);                                             // restores the cursor after a pan
  if (!d) return;
  if (d.move && !d.moved) undo.pop();                        // a plain click is not an edit
  if (d.move && d.moved || d.paint) changed();
  if (d.erase) { if (d.n) { toast(`Ջնջվեց՝ ${d.n}`); changed(); } else undo.pop(); }
  if (d.box) {
    const big = Math.abs(d.cx - d.wx) > .3 || Math.abs(d.cy - d.wy) > .3;
    if (!big) { if (!d.add) setSel([]); return; }
    const items = inBox(d.wx, d.wy, d.cx, d.cy), r = tileRect(d.wx, d.wy, d.cx, d.cy);
    if (d.add) { items.forEach(h => { if (!isSel(h)) sel.items.push(h); }); sel.rect = r; props(); draw(); }
    else setSel(items, r);
  }
  if (d.rectTool) {
    const r = tileRect(d.wx, d.wy, d.cx, d.cy);
    if (d.rectTool === 'room') { if (r.x1 - r.x0 < 2 || r.y1 - r.y0 < 2) { undo.pop(); draw(); return toast('Սենյակը պետք է լինի առնվազն 3×3՝ պատերով հանդերձ։'); } fillRect(r, room, true); }
    else fillRect(r, d.rectTool === 'wall' ? '#' : room, false);
    changed();
  }
};
cv.addEventListener('pointerup', endP); cv.addEventListener('pointercancel', endP);
cv.addEventListener('contextmenu', e => e.preventDefault());
function paint(tx, ty, ch) { if (setCell(tx, ty, ch)) draw(); }

// ---------- files ----------
function pretty(o) {
  const j = a => a.map(r => '    ' + JSON.stringify(r)).join(',\n');
  return `{\n  "v": 1,${o.plan ? `\n  "plan": ${JSON.stringify(o.plan)},` : ''}\n  "map": [\n${j(o.map)}\n  ],\n  "labels": [\n${j(o.labels)}\n  ],\n  "furn": [\n${j(o.furn)}\n  ],\n  "pins": {\n${Object.entries(o.pins).map(([k, v]) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n')}\n  }\n}\n`;
}
$('saveB').onclick = () => {
  const name = story() ? 'hospital.json' : 'part2.json', a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([pretty(L)], {type: 'application/json'}));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(`${name}-ը պահպանվեց։ Ուղարկիր այն կամ դիր layout/ թղթապանակում։`);
};
$('openB').onclick = () => $('fileI').click();
$('fileI').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const o = JSON.parse(await f.text()); if (!Array.isArray(o.map)) throw 0;
    const p = o.plan === 'part2' ? 'part2' : 'part1';
    if (p !== plan) loadPlan(p, o); else { snapshot(); L = {v: 1, labels: [], furn: [], pins: {}, ...o}; clearSel(); changed(); fit(); }
    toast('Ֆայլը բացվեց։');
  } catch (err) { toast('Այս ֆայլը հատակագիծ չէ։'); }
  e.target.value = '';
};
$('resetB').onclick = async () => {
  if (story()) {
    if (!confirm('Վերադառնա՞լ սկզբնական հիվանդանոցին։ Քո փոփոխությունները կկորչեն (եթե չես պահպանել ֆայլը)։')) return;
    snapshot(); L = clone(DEFAULT_LAYOUT);
  } else {
    if (!confirm('Բեռնե՞լ մաս 2-ի սկզբնական հատակագիծը (layout/part2.json)։ Քո փոփոխությունները կփոխարինվեն (Հետ կոճակով կարելի է վերադարձնել)։')) return;
    const d = await repoPlan('part2'); snapshot(); L = {v: 1, labels: [], furn: [], pins: {}, ...d, plan: 'part2'};
  }
  clearSel(); changed(); fit();
};
$('blankB').onclick = () => {
  if (!confirm(`Սկսե՞լ դատարկ էջից (${W()}×${H()})։ Ներկայիս հատակագիծը կջնջվի (Հետ կոճակով կարելի է վերադարձնել)։`)) return;
  snapshot(); L = blank(W(), H()); if (story()) { delete L.plan; } clearSel(); changed(); fit();
};
$('playB').onclick = () => {
  try { localStorage.setItem('k5_layout', JSON.stringify(L)); } catch (e) { return toast('Բրաուզերը թույլ չի տալիս պահել, փորձիր այլ բրաուզերով։'); }
  window.open('index.html?layout=local', '_blank');
};

// ---------- start: draft > layout/hospital.json > default ----------
(async () => {
  let start = null, p = 'part1';
  try { p = localStorage.getItem('k5_editor_plan') === 'part2' ? 'part2' : 'part1'; } catch (e) { /* none */ }
  try { start = JSON.parse(localStorage.getItem(DRAFT[p]) || 'null'); } catch (e) { /* none */ }
  if (!start && p === 'part1') try { const r = await fetch('layout/hospital.json', {cache: 'no-cache'}); if (r.ok) start = await r.json(); } catch (e) { /* none */ }
  if (!start && p === 'part2') start = await repoPlan('part2');
  plan = p; $('planS').value = p;
  if (start && Array.isArray(start.map)) L = {v: 1, labels: [], furn: [], pins: {}, ...start};
  setTool('select'); resize(); fit(); changed(false);
  if (document.fonts) document.fonts.ready.then(draw);
})();
window.ED = {get L() { return L; }, get sel() { return sel; }, get plan() { return plan; }, setTool, draw};
