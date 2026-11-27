// Hospital floor-plan editor: walls, rooms, doors, furniture, room names and story markers.
// Saves layout/hospital.json; "Փորձել խաղում" opens the game with the plan being edited.
import {FLOOR, ROOMS, DOORS, STORY_DOORS, KINDS, DEFAULT_LAYOUT, STORY_FURN, PIN_NAMES, checkLayout, footprint, isDoor} from './layout.js';
import {FC} from './data.js';

const $ = id => document.getElementById(id);
const clone = o => JSON.parse(JSON.stringify(o));
const DRAFT = 'k5_layout_draft';
// default size of new pieces (tiles); everything else is 1x1
const SIZE = {desk: [2, 1], cdesk: [2, 1], counter: [3, 1], chairs: [2, 1], bench: [2, 1], sofa: [3, 1], bed: [2, 1], ana: [2, 1], shelfL: [2, 1], kitchen: [2, 1],
  lockers: [2, 1], table: [2, 1], crates: [2, 1], stshelf: [3, 1], couch: [1, 2]};
const PIN_COL = {spawn: '#4fd27a', anahit: '#ffffff', aram: '#4f8a6e', guard: '#2f3e5c'};
const pinColor = id => PIN_COL[id] || (id.startsWith('tri') ? '#e86f5f' : id.startsWith('inj') ? '#d8322e' : '#e8a93c');
const pinShort = id => ({spawn: '▶', anahit: 'Ան', aram: 'Ար', guard: 'Պհ'})[id] || (id.startsWith('tri') ? 'Տ' + (+id.slice(3) + 1) : id.startsWith('inj') ? 'Վ' + (+id.slice(3) + 1) : '•');

// ---------- state ----------
let L = clone(DEFAULT_LAYOUT);
let tool = 'select', room = 'c', doorCh = '5', kind = 'pchair';
let sel = null;            // {t:'furn'|'pin'|'label', i|id}
const undo = [], redo = [];
let view = {s: 28, ox: 20, oy: 20};

function snapshot() { undo.push(JSON.stringify(L)); if (undo.length > 80) undo.shift(); redo.length = 0; }
function restore(json) { L = JSON.parse(json); sel = null; changed(false); }
$('undoB').onclick = () => { if (!undo.length) return; redo.push(JSON.stringify(L)); restore(undo.pop()); };
$('redoB').onclick = () => { if (!redo.length) return; undo.push(JSON.stringify(L)); restore(redo.pop()); };

let saveT;
function changed(save = true) {
  if (save) { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(DRAFT, JSON.stringify(L)); } catch (e) { /* storage blocked */ } }, 300); }
  validate(); props(); draw();
}
let toastT;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); }

// ---------- panel ----------
$('roomS').innerHTML = Object.entries(ROOMS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
$('roomS').value = room; $('roomS').onchange = e => room = e.target.value;
$('doorS').innerHTML = Object.entries(DOORS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
$('doorS').value = doorCh; $('doorS').onchange = e => doorCh = e.target.value;
$('cat').innerHTML = Object.entries(KINDS).map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === kind}"><i style="background:${(FC[k] || ['#aaa'])[0]}"></i>${n}</button>`).join('');
$('cat').onclick = e => { const b = e.target.closest('button'); if (!b) return; kind = b.dataset.k; $('cat').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); };
function setTool(t) {
  tool = t;
  $('tools').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t));
  for (const [id, tt] of [['optFloor', 'floor'], ['optWall', 'wall'], ['optDoor', 'door'], ['optFurn', 'furn'], ['optLabel', 'label']]) $(id).hidden = t !== tt;
  $('cv').style.cursor = t === 'select' ? 'default' : 'crosshair';
}
$('tools').onclick = e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.t); };
$('menuB').onclick = () => $('side').classList.toggle('open');

function validate() {
  const c = checkLayout(L), box = $('chk');
  box.className = 'chk ' + (c.ok ? 'ok' : 'bad');
  box.innerHTML = c.ok ? '✅ Ամեն ինչ տեղում է. խաղը կաշխատի այս հատակագծով։'
    : `⚠️ ${c.doorsOk ? 'Պակասող մասերը խաղը կվերադարձնի իրենց սկզբնական տեղը.' : 'Առանց այս դռների խաղը կօգտագործի սկզբնական հիվանդանոցը.'}<ul>${c.problems.slice(0, 12).map(p => `<li>${p}</li>`).join('')}</ul>`
      + (c.doorsOk ? '' : '') + `<button id="fixB" style="margin-top:6px">Վերադարձնել պակասողները</button>`;
  const f = $('fixB'); if (f) f.onclick = () => { snapshot(); const fx = checkLayout(L).fixed; L.furn = fx.furn; L.pins = fx.pins; toast('Կահույքն ու նշիչները վերադարձվեցին։ Դռները նկարիր «Դուռ» գործիքով։'); changed(); };
  $('wI').value = W(); $('hI').value = H();
}

function props() {
  const P = $('props');
  if (!sel) { P.hidden = true; return; }
  P.hidden = false;
  if (sel.t === 'furn') {
    const o = L.furn[sel.i]; if (!o) { sel = null; P.hidden = true; return; }
    const story = STORY_FURN[o.id];
    P.innerHTML = `<b>${KINDS[o.k]}</b>${story ? `<span class="note">⭐ ${story}</span>` : ''}
      <div class="row"><label>Լայն. <input type="number" id="pw" min="1" max="8" value="${o.w}"></label><label>Խոր. <input type="number" id="pd" min="1" max="8" value="${o.d || 1}"></label></div>
      <div class="row"><button id="prot">⟳ Պտտել (R)</button><button id="pdup">Կրկնօրինակել</button><button id="pdel">🗑 Ջնջել</button></div>`;
    $('pw').onchange = e => { snapshot(); o.w = Math.max(1, Math.min(8, +e.target.value || 1)); changed(); };
    $('pd').onchange = e => { snapshot(); const d = Math.max(1, Math.min(8, +e.target.value || 1)); if (d > 1) o.d = d; else delete o.d; changed(); };
    $('prot').onclick = rotateSel; $('pdel').onclick = deleteSel;
    $('pdup').onclick = () => { snapshot(); const n = {...clone(o), id: newId(o.k), x: o.x + 1}; L.furn.push(n); sel = {t: 'furn', i: L.furn.length - 1}; changed(); };
  } else if (sel.t === 'pin') {
    P.innerHTML = `<b>${PIN_NAMES[sel.id] || sel.id}</b><span class="note">Պատմության նշիչ։ Քաշիր՝ տեղափոխելու համար։</span>`;
  } else if (sel.t === 'label') {
    const lb = L.labels[sel.i];
    P.innerHTML = `<b>Սենյակի անուն</b><input id="ptxt" value="${lb[0].replace(/"/g, '&quot;')}"><div class="row"><button id="psign" aria-pressed="${lb[4] === 'c'}">Ցուցանակ</button><button id="pdel">🗑 Ջնջել</button></div>`;
    $('psign').onclick = () => { snapshot(); if (lb[4] === 'c') lb.length = 3; else { lb[3] = 1.5; lb[4] = 'c'; } changed(); };
    $('ptxt').oninput = e => { lb[0] = e.target.value; changed(); };
    $('ptxt').onfocus = () => snapshot();
    $('pdel').onclick = deleteSel;
  }
}
const newId = k => { let i = 1; while (L.furn.some(o => o.id === k + '_' + i)) i++; return k + '_' + i; };
function rotateSel() { if (!sel || sel.t !== 'furn') return; snapshot(); const o = L.furn[sel.i]; o.r = ((o.r || 0) + 1) % 4; if (!o.r) delete o.r; changed(); }
function deleteSel() {
  if (!sel) return;
  if (sel.t === 'furn') {
    const o = L.furn[sel.i];
    if (STORY_FURN[o.id] && !confirm(`«${STORY_FURN[o.id]}»-ը պատմության մաս է։ Եթե ջնջես, խաղը այն կվերադարձնի իր սկզբնական տեղը։ Ջնջե՞լ։`)) return;
    snapshot(); L.furn.splice(sel.i, 1);
  } else if (sel.t === 'label') { snapshot(); L.labels.splice(sel.i, 1); }
  else return toast('Նշիչները չեն ջնջվում, միայն տեղափոխվում են։');
  sel = null; changed();
}
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? $('redoB') : $('undoB')).click(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); $('redoB').click(); }
  else if (e.key === 'r' || e.key === 'R') rotateSel();
  else if (e.key === 'Delete' || e.key === 'Backspace') deleteSel();
  else if (e.key === 'Escape') { sel = null; props(); draw(); }
});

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
  // room names
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  L.labels.forEach(([t, x, y, size, align], i) => {
    const [sx, sy] = toScreen(x, y), on = sel && sel.t === 'label' && sel.i === i;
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
    if (STORY_FURN[o.id]) { ctx.strokeStyle = '#e8a93c'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.strokeRect(sx + .5, sy + .5, fw * s - 1, fd * s - 1); ctx.setLineDash([]); }
    if (s >= 22) { ctx.fillStyle = '#2b1f17'; ctx.font = `600 ${Math.min(11, s * .3)}px "Noto Sans Armenian",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KINDS[o.k].split(' ')[0].slice(0, Math.max(4, Math.floor(fw * s / 7))), cx, cy); }
    if (sel && sel.t === 'furn' && sel.i === i) { ctx.strokeStyle = '#c0262b'; ctx.lineWidth = 3; ctx.strokeRect(sx, sy, fw * s, fd * s); }
  });
  // pins
  Object.entries(L.pins).forEach(([id, [x, y]]) => {
    const [sx, sy] = toScreen(x, y), r = Math.max(6, s * .28);
    ctx.fillStyle = pinColor(id); ctx.strokeStyle = sel && sel.t === 'pin' && sel.id === id ? '#c0262b' : '#2b1f17'; ctx.lineWidth = sel && sel.id === id ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = id === 'anahit' ? '#2b1f17' : '#fff'; ctx.font = `800 ${r * .9}px "Noto Sans Armenian",system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pinShort(id), sx, sy + 1);
  });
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

cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  pts.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = {d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]}; drag = null; return; }
  $('side').classList.remove('open');
  const [wx, wy] = toWorld(e.offsetX, e.offsetY), tx = Math.floor(wx), ty = Math.floor(wy);
  if (e.button === 1 || e.button === 2) { drag = {pan: true, sx: e.offsetX, sy: e.offsetY, ox: view.ox, oy: view.oy}; return; }
  if (tool === 'select') {
    const h = hit(wx, wy);
    sel = h; props(); draw();
    if (h) {
      snapshot();
      const o = h.t === 'furn' ? L.furn[h.i] : null;
      const start = h.t === 'furn' ? [o.x, o.y] : h.t === 'pin' ? [...L.pins[h.id]] : [L.labels[h.i][1], L.labels[h.i][2]];
      drag = {move: h, wx, wy, start, moved: false};
    } else drag = {pan: true, sx: e.offsetX, sy: e.offsetY, ox: view.ox, oy: view.oy};
    return;
  }
  if (tool === 'wall' || tool === 'floor') { snapshot(); drag = {paint: tool === 'wall' ? '#' : room}; paint(tx, ty, drag.paint); return; }
  if (tool === 'door') {
    const c = cell(tx, ty);
    if (c === null) return;
    snapshot();
    if (STORY_DOORS.includes(doorCh)) for (let y = 0; y < H(); y++) for (let x = 0; x < W(); x++) if (L.map[y][x] === doorCh && (x !== tx || y !== ty)) setCell(x, y, '#');
    setCell(tx, ty, doorCh); changed(); return;
  }
  if (tool === 'furn') {
    if (cell(tx, ty) === null) return;
    snapshot();
    const [w, d] = SIZE[kind] || [1, 1], o = {id: newId(kind), k: kind, x: tx, y: ty, w};
    if (d > 1) o.d = d;
    L.furn.push(o); sel = {t: 'furn', i: L.furn.length - 1};
    if (cell(tx, ty) === '#' || isDoor(cell(tx, ty))) toast('Կահույքը դրվեց պատի կամ դռան վրա. տեղափոխիր այն հատակ։');
    changed(); return;
  }
  if (tool === 'label') {
    const h = hit(wx, wy);
    if (h && h.t === 'label') { sel = h; props(); draw(); return; }
    snapshot(); L.labels.push(['Նոր սենյակ', +wx.toFixed(1), +wy.toFixed(1)]); sel = {t: 'label', i: L.labels.length - 1}; changed();
    setTimeout(() => { const i = $('ptxt'); if (i) { i.focus(); i.select(); } }, 30);
  }
});
cv.addEventListener('pointermove', e => {
  const [wx, wy] = toWorld(e.offsetX, e.offsetY), tx = Math.floor(wx), ty = Math.floor(wy);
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
  if (drag.move) {
    const dx = wx - drag.wx, dy = wy - drag.wy, h = drag.move;
    if (Math.hypot(dx, dy) > .1) drag.moved = true;
    if (h.t === 'furn') { const o = L.furn[h.i]; o.x = Math.round(drag.start[0] + dx); o.y = Math.round(drag.start[1] + dy); }
    else if (h.t === 'pin') L.pins[h.id] = [+(drag.start[0] + dx).toFixed(2), +(drag.start[1] + dy).toFixed(2)];
    else { L.labels[h.i][1] = +(drag.start[0] + dx).toFixed(2); L.labels[h.i][2] = +(drag.start[1] + dy).toFixed(2); }
    draw();
  }
});
const endP = e => {
  pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
  if (drag && drag.move && !drag.moved) undo.pop();          // a plain click is not an edit
  if (drag && (drag.move && drag.moved || drag.paint)) changed();
  drag = null;
};
cv.addEventListener('pointerup', endP); cv.addEventListener('pointercancel', endP);
cv.addEventListener('contextmenu', e => e.preventDefault());
function paint(tx, ty, ch) { if (setCell(tx, ty, ch)) draw(); }

// ---------- files ----------
function pretty(o) {
  const j = a => a.map(r => '    ' + JSON.stringify(r)).join(',\n');
  return `{\n  "v": 1,\n  "map": [\n${j(o.map)}\n  ],\n  "labels": [\n${j(o.labels)}\n  ],\n  "furn": [\n${j(o.furn)}\n  ],\n  "pins": {\n${Object.entries(o.pins).map(([k, v]) => '    ' + JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n')}\n  }\n}\n`;
}
$('saveB').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([pretty(L)], {type: 'application/json'}));
  a.download = 'hospital.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('hospital.json-ը պահպանվեց։ Ուղարկիր այն կամ դիր layout/ թղթապանակում։');
};
$('openB').onclick = () => $('fileI').click();
$('fileI').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try { const o = JSON.parse(await f.text()); if (!Array.isArray(o.map)) throw 0; snapshot(); L = {v: 1, labels: [], furn: [], pins: {}, ...o}; sel = null; changed(); fit(); toast('Ֆայլը բացվեց։'); }
  catch (err) { toast('Այս ֆայլը հատակագիծ չէ։'); }
  e.target.value = '';
};
$('resetB').onclick = () => { if (!confirm('Վերադառնա՞լ սկզբնական հիվանդանոցին։ Քո փոփոխությունները կկորչեն (եթե չես պահպանել ֆայլը)։')) return; snapshot(); L = clone(DEFAULT_LAYOUT); sel = null; changed(); fit(); };
$('playB').onclick = () => {
  try { localStorage.setItem('k5_layout', JSON.stringify(L)); } catch (e) { return toast('Բրաուզերը թույլ չի տալիս պահել, փորձիր այլ բրաուզերով։'); }
  window.open('index.html?layout=local', '_blank');
};

// ---------- start: draft > layout/hospital.json > default ----------
(async () => {
  let start = null;
  try { start = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) { /* none */ }
  if (!start) try { const r = await fetch('layout/hospital.json', {cache: 'no-cache'}); if (r.ok) start = await r.json(); } catch (e) { /* none */ }
  if (start && Array.isArray(start.map)) L = {v: 1, labels: [], furn: [], pins: {}, ...start};
  setTool('select'); resize(); fit(); changed(false);
  if (document.fonts) document.fonts.ready.then(draw);
})();
window.ED = {get L() { return L; }, setTool, draw};
