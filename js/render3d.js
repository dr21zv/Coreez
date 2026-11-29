// 3D view of the hospital floor (Three.js). Game logic lives in game.js;
// this file only turns the current game state into a picture and answers "what did I tap?".
import * as THREE from 'three';
import {MAP, MW, MH, FLOOR, LABELS, FH, FC, CH} from './data.js';
import {footprint, ambulanceBay, furn as furnFor, FLOOR_NO} from './layout.js';
import {iconC} from './icons.js';
import {makeModel, hasModel, makeFurnModel, ensureModel} from './models.js';

let WH = 1.0;              // wall height (low "cut-away" walls so rooms stay visible); 2.6 in the third-person view
const PITCH = 30 * Math.PI / 180;   // camera tilt: low, close to the characters' eye level

const shade = (c, k) => {
  const n = parseInt(c.slice(1), 16);
  const f = v => Math.min(255, Math.round(v * k));
  return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`;
};

export function createRenderer(canvas) {
  // Trial: on the second floor the camera stands behind the player's back, walls are full height
  // and there is a ceiling, so only the room you are in can be seen (like a third-person game).
  const THIRD = FLOOR_NO === 2;
  WH = THIRD ? 2.6 : 1.0;
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  // phones and tablets draw at most 1.5x: sharp enough, and much lighter for the GPU
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a2019');
  const camera = new THREE.PerspectiveCamera(38, 1, .1, 200);

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight('#fff4e2', '#6b5844', 1.5));
  const sun = new THREE.DirectionalLight('#ffe9c9', 1.7);
  sun.position.set(MW / 2 - 8, 22, MH / 2 + 12);
  sun.target.position.set(MW / 2, 0, MH / 2);
  sun.castShadow = true;
  const small = Math.min(innerWidth, innerHeight) < 700;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, {left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70});
  sun.shadow.bias = -.0015;
  scene.add(sun, sun.target);

  // ---------- materials ----------
  const MC = {};
  const mat = (c, extra) => {
    const k = c + (extra ? JSON.stringify(extra) : '');
    return MC[k] || (MC[k] = new THREE.MeshStandardMaterial({color: c, roughness: .85, ...extra}));
  };
  const boxG = new THREE.BoxGeometry(1, 1, 1);
  const box = (parent, w, h, d, c, x, y, z, opts = {}) => {
    const m = new THREE.Mesh(boxG, Array.isArray(c) ? c.map(q => mat(q)) : mat(c));
    m.scale.set(w, h, d); m.position.set(x, y, z);
    m.castShadow = opts.cast !== false; m.receiveShadow = true;
    parent.add(m); return m;
  };
  // box with a different colour on top: [+x,-x,+y,-y,+z,-z]
  const box2 = (p, w, h, d, top, side, x, y, z) => box(p, w, h, d, [side, side, top, side, side, side], x, y, z);
  const cyl = (p, r, h, c, x, y, z, seg = 16) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat(c));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; p.add(m); return m;
  };
  const sph = (p, r, c, x, y, z) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat(c));
    m.position.set(x, y, z); m.castShadow = true; p.add(m); return m;
  };

  // ---------- floor (painted canvas with room names) ----------
  const FP = 64;
  const floorCv = document.createElement('canvas');
  floorCv.width = MW * FP; floorCv.height = MH * FP;
  const paintFloor = () => {
    const c = floorCv.getContext('2d');
    c.fillStyle = '#3a2c21'; c.fillRect(0, 0, floorCv.width, floorCv.height);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const ch = MAP[y][x]; if (ch === '#') continue;
      c.fillStyle = (x + y) % 2 ? FLOOR[ch] : shade(FLOOR[ch], .965);
      c.fillRect(x * FP, y * FP, FP, FP);
      c.strokeStyle = '#00000010'; c.strokeRect(x * FP + .5, y * FP + .5, FP - 1, FP - 1);
    }
    LABELS.filter(([t]) => !/^[★🔒▶]/u.test(t)).forEach(([t, x, y, size, align]) => {   // ★ 🔒 ▶ are the editor's notes
      if (align === 'c') {       // floor sign: a painted plate with the name, centred on (x, y)
        const fs = Math.round(FP * .36 * (size || 1));
        c.font = `800 ${fs}px "Noto Serif Armenian",serif`;
        const tw = c.measureText(t).width, pw = tw + fs * 1.2, ph = fs * 1.5, px = x * FP - pw / 2, py = y * FP - ph / 2;
        c.fillStyle = '#2f6f63'; c.beginPath(); c.roundRect ? c.roundRect(px, py, pw, ph, fs * .35) : c.rect(px, py, pw, ph); c.fill();
        c.strokeStyle = '#ffffffcc'; c.lineWidth = fs * .08; c.stroke();
        c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x * FP, y * FP + fs * .06);
        c.textBaseline = 'alphabetic';
      } else {
        // room names go on open floor inside the room, away from the furniture and from the wall
        // nearest the camera (which hides the row along it), so they can be read while playing
        let fs = Math.round(FP * .4 * (size || 1)), spot = null;
        for (let k = 0; k < 3 && !spot; k++, fs = Math.round(fs * .85)) {
          c.font = `700 ${fs}px "Noto Serif Armenian",serif`;
          spot = labelSpot(MAP[Math.floor(y)]?.[Math.floor(x)], c.measureText(t).width / FP + .3);
        }
        c.fillStyle = '#2b1f17a8'; c.textAlign = spot ? 'center' : 'left'; c.textBaseline = 'middle';
        if (spot) c.fillText(t, spot[0] * FP, spot[1] * FP);
        else { c.font = `700 ${Math.round(FP * .34 * (size || 1))}px "Noto Serif Armenian",serif`; c.fillText(t, x * FP, y * FP); }
        c.textBaseline = 'alphabetic';
      }
    });
    floorTex.needsUpdate = true;
  };
  // the best free strip of floor (w tiles long) in room `ch`: every tile it touches is this room and
  // free of furniture (in either position of the movable wardrobe); nearest the room's middle, and
  // not on the bottom row, which the wall in front of the camera covers
  function labelSpot(ch, w) {
    if (!ch || ch === '#') return null;
    const busy = new Set();
    for (const S of [{lvl: 1, f: {}}, {lvl: 2, f: {}}]) furnFor(S).forEach(o => { const {W, D} = footprint(o); for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) busy.add((o.x + i) + ',' + (o.y + j)); });
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (MAP[y][x] === ch) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
    if (x1 < 0 || w > x1 - x0) return null;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - .3;
    let best = null, bd = 1e9;
    for (let ty = y0; ty < y1; ty++) {
      if (y1 - y0 > 2 && ty === y1 - 1) continue;
      for (let sx = x0; sx + w <= x1 + 1e-6; sx += .25) {
        let ok = true;
        for (let tx = Math.floor(sx); tx < Math.ceil(sx + w - 1e-6) && ok; tx++) if (MAP[ty][tx] !== ch || busy.has(tx + ',' + ty)) ok = false;
        if (!ok) continue;
        const d = Math.hypot(sx + w / 2 - cx, (ty + .5 - cy) * 1.4);
        if (d < bd) { bd = d; best = [sx + w / 2, ty + .5]; }
      }
    }
    return best;
  }
  const floorTex = new THREE.CanvasTexture(floorCv);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.anisotropy = 4;
  paintFloor();
  if (document.fonts) document.fonts.ready.then(paintFloor);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), new THREE.MeshStandardMaterial({map: floorTex, roughness: .95}));
  floor.rotation.x = -Math.PI / 2; floor.position.set(MW / 2, 0, MH / 2); floor.receiveShadow = true;
  scene.add(floor);

  // ---------- walls ----------
  const wallCells = [];
  const BAY = ambulanceBay();          // the emergency door in the top wall (see the street section below)
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (MAP[y][x] === '#' && !(BAY && x === BAY.x && y === BAY.y)) wallCells.push([x, y]);
  const wallBody = new THREE.InstancedMesh(boxG, mat('#d8c6a8'), wallCells.length);
  const wallCap = new THREE.InstancedMesh(boxG, mat('#7a5f4b'), wallCells.length);
  const wallBase = new THREE.InstancedMesh(boxG, mat('#6f9c92'), wallCells.length);
  const M4 = new THREE.Matrix4();
  wallCells.forEach(([x, y], i) => {
    wallBody.setMatrixAt(i, M4.compose(new THREE.Vector3(x + .5, WH / 2, y + .5), new THREE.Quaternion(), new THREE.Vector3(1, WH, 1)));
    wallCap.setMatrixAt(i, M4.compose(new THREE.Vector3(x + .5, WH + .04, y + .5), new THREE.Quaternion(), new THREE.Vector3(1.001, .08, 1.001)));
    wallBase.setMatrixAt(i, M4.compose(new THREE.Vector3(x + .5, .09, y + .5), new THREE.Quaternion(), new THREE.Vector3(1.02, .18, 1.02)));
  });
  for (const w of [wallBody, wallCap, wallBase]) { w.castShadow = true; w.receiveShadow = true; scene.add(w); }
  // Walls between the camera and the player are lowered (like a doll's house), so the low camera can see inside.
  const CUT_H = .14, Q0 = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3();
  let cutKey = '';
  const isCut = (x, y, px, py) => y + 1 > py + .25 && y < py + 7 && Math.abs(x + .5 - px) < 7.5;
  function cutWalls(px, py) {
    const key = Math.round(px * 2) + ',' + Math.round(py * 2);
    if (key === cutKey) return; cutKey = key;
    wallCells.forEach(([x, y], i) => {
      const h = isCut(x, y, px, py) ? CUT_H : WH;
      wallBody.setMatrixAt(i, M4.compose(V.set(x + .5, h / 2, y + .5), Q0, Sc.set(1, h, 1)));
      wallCap.setMatrixAt(i, M4.compose(V.set(x + .5, h + .04, y + .5), Q0, Sc.set(1.001, .08, 1.001)));
      wallBase.setMatrixAt(i, M4.compose(V.set(x + .5, Math.min(.09, h / 2), y + .5), Q0, Sc.set(1.02, Math.min(.18, h), 1.02)));
    });
    wallBody.instanceMatrix.needsUpdate = wallCap.instanceMatrix.needsUpdate = wallBase.instanceMatrix.needsUpdate = true;
    doors.forEach(d => { d.g.scale.y = isCut(d.x, d.y, px, py) ? CUT_H / WH : 1; });
  }

  if (THIRD) {             // a ceiling: it takes no part in shadows, so the sun still lights the rooms
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), new THREE.MeshStandardMaterial({color: '#efe9df', emissive: '#8a8276', roughness: 1, side: THREE.DoubleSide})   /* lit from below it would be dark: a little glow */);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(MW / 2, WH, MH / 2); scene.add(ceil);
  }
  // ---------- doors ----------
  const doors = [];
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const ch = MAP[y][x]; if (!/[1-9e]/.test(ch)) continue;
    const horiz = MAP[y][x - 1] === '#' || MAP[y][x + 1] === '#';
    const g = new THREE.Group(); g.position.set(x + .5, 0, y + .5); if (!horiz) g.rotation.y = Math.PI / 2;
    if (ch === 'e') {
      box(g, .96, WH * .95, .08, '#bfe0ea', 0, WH * .475, 0).material = mat('#bfe0ea', {transparent: true, opacity: .55, roughness: .1});
      box(g, .04, WH * .95, .1, '#5b4536', 0, WH * .475, 0);
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({map: textTex('Մուտք', '#2f8a6e', '#fff'), depthWrite: false}));
      sign.scale.set(.9, .3, 1); sign.position.set(0, WH + .35, 0); g.add(sign);
    } else {
      const DH = Math.min(WH, 2.1);
      box(g, .9, DH * .96, .12, '#8a5a36', 0, DH * .48, 0);
      box(g, .07, .07, .16, '#e8a93c', .28, Math.min(DH * .5, 1), 0);
      if (WH > DH) box(scene, 1, WH - DH, 1, '#d8c6a8', x + .5, DH + (WH - DH) / 2, y + .5);   // wall above the door
    }
    scene.add(g);
    doors.push({ch, g, x, y});
  }

  // ---------- outside: the street, the emergency door and the ambulance ----------
  const street = BAY && (() => {
    const out = new THREE.Group(); scene.add(out);
    const plane = (w, d, c, x, z, y = -.01) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(c, {roughness: 1})); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; out.add(m); return m; };
    plane(MW + 60, 30, '#4f6b4a', MW / 2, -15, -.03);                // grass beyond the street
    plane(MW + 60, 3.2, '#b8b0a2', MW / 2, -1.6);                   // pavement along the wall
    plane(MW + 60, 3.6, '#45484d', MW / 2, -5.0);                    // the street
    for (let x = -28; x < MW + 30; x += 2) plane(1, .08, '#e9e4d6', x, -5.0, -.005);    // centre line
    box(out, MW + 60, .1, .14, '#8f877a', MW / 2, .05, -3.2).castShadow = false;        // kerb
    plane(1.1, 3.2, '#cfc8bb', BAY.x + .5, -1.6, -.006);              // path from the kerb to the door
    // the bay: yellow box with the word painted on the road
    const bx = BAY.x + .5;
    const px = bx + 1.6;                                              // where the van stops (see ambulance.js)
    plane(3.2, .08, '#f2c14e', px, -3.4, -.004); plane(3.2, .08, '#f2c14e', px, -4.6, -.004);
    plane(.08, 1.2, '#f2c14e', px - 1.6, -4.0, -.004); plane(.08, 1.2, '#f2c14e', px + 1.6, -4.0, -.004);
    const word = textTex('ՇՏԱՊՕԳՆՈՒԹՅՈՒՆ', '#0000', '#f2c14e', 44);
    if (document.fonts) document.fonts.ready.then(() => { const t = textTex('ՇՏԱՊՕԳՆՈՒԹՅՈՒՆ', '#0000', '#f2c14e', 44); word.image = t.image; word.needsUpdate = true; });
    const wm = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.15)     /* stretched along the view, like real road lettering */, new THREE.MeshBasicMaterial({map: word, transparent: true, depthWrite: false}));
    wm.rotation.x = -Math.PI / 2; wm.position.set(bx - 2.4, -.002, -5.9); out.add(wm);   // far lane beside the bay: past the wall's sight line, clear of the parked van
    // the emergency door: two glass leaves that slide apart, a red sign and a lamp
    const door = new THREE.Group(); door.position.set(bx, 0, .5); scene.add(door);
    box(door, .08, WH, .2, '#7a5f4b', -.5, WH / 2, 0); box(door, .08, WH, .2, '#7a5f4b', .5, WH / 2, 0);
    box(door, 1.08, .1, .22, '#7a5f4b', 0, WH + .02, 0);
    const glass = mat('#bfe0ea', {transparent: true, opacity: .5, roughness: .1});
    const leaf = x => { const m = box(door, .46, WH * .92, .05, '#bfe0ea', x, WH * .46, 0); m.material = glass; m.castShadow = false; return m; };
    const leaves = [leaf(-.23), leaf(.23)];
    plane(1, 1, '#cfc8bb', bx, .5, .002);                              // floor in the doorway
    // the sign is a plate on the lintel (not floating above it), so it never covers the van behind
    const signT = textTex('+ Շտապօգնություն', '#c0262b', '#fff');
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25 / signT.userData.aspect), new THREE.MeshBasicMaterial({map: signT}));
    sign.position.set(0, WH - .12, .515); door.add(sign);     // on the inner face of the wall
    if (document.fonts) document.fonts.ready.then(() => { const t = textTex('+ Շտապօգնություն', '#c0262b', '#fff'); signT.image = t.image; signT.needsUpdate = true; });
    // the ambulance, built facing -x (it drives west along the street)
    const van = new THREE.Group(); van.visible = false; scene.add(van);
    const W2 = '#f4f6f7', RED = '#d8322e';
    box(van, 1.75, 1.05, 1.02, W2, .32, .72, 0);                     // box body
    box(van, .7, .62, .98, W2, -.85, .52, 0);                        // cab
    box(van, .5, .34, .99, '#bcd9e6', -.92, .98, 0).material = mat('#9fc6d8', {roughness: .2});   // windscreen band
    box(van, 1.77, .1, 1.04, RED, .32, .5, 0);                       // red stripe
    box(van, 2.48, .16, 1.0, '#3a3a3a', -.05, .22, 0);               // bumper line
    // on both sides: ՇԲՕ, Շտապ օգնություն and AMBULANCE under it, and a red cross by the rear doors
    // lettering high up, where the wall in front never hides it: the sides read ՇԲՕ, Շտապ օգնություն
    // and AMBULANCE, centred on the box body; the roof carries a big ՇԲՕ with a cross, read from above
    const canvasTex = (w, h, draw) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const paint = () => { const x = c.getContext('2d'); x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle'; draw(x); t.needsUpdate = true; };
      paint(); if (document.fonts) document.fonts.ready.then(paint);
      return t;
    };
    const sideT = canvasTex(640, 256, x => {
      x.fillStyle = RED; x.font = '800 108px "Noto Sans Armenian",sans-serif'; x.fillText('ՇԲՕ', 320, 64);
      x.font = '700 62px "Noto Sans Armenian",sans-serif'; x.fillText('Շտապ օգնություն', 320, 160);
      x.fillStyle = '#1f4fa8'; x.font = '800 46px "Noto Sans",Arial,sans-serif'; x.fillText('A M B U L A N C E', 320, 226);
    });
    for (const z of [-.515, .515]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.45, .58), new THREE.MeshBasicMaterial({map: sideT, transparent: true}));
      m.position.set(.26, .9, z); if (z < 0) m.rotation.y = Math.PI; van.add(m);
    }
    const roofT = canvasTex(512, 256, x => {
      x.fillStyle = RED; x.fillRect(40, 103, 120, 50); x.fillRect(75, 68, 50, 120);
      x.font = '800 150px "Noto Sans Armenian",sans-serif'; x.fillText('ՇԲՕ', 330, 134);
    });
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .8), new THREE.MeshBasicMaterial({map: roofT, transparent: true}));
    roof.rotation.x = -Math.PI / 2; roof.position.set(.36, 1.252, 0); van.add(roof);
    for (const [x, z] of [[-.75, -.47], [-.75, .47], [.75, -.47], [.75, .47]]) {
      const w = cyl(van, .2, .16, '#1e1e1e', x, .2, z, 14); w.rotation.x = Math.PI / 2;
    }
    const lampR = box(van, .2, .1, .3, RED, -.45, 1.3, -.2), lampB = box(van, .2, .1, .3, '#2c6fd0', -.45, 1.3, .2);
    lampR.material = new THREE.MeshStandardMaterial({color: RED, emissive: RED, emissiveIntensity: 0});
    lampB.material = new THREE.MeshStandardMaterial({color: '#2c6fd0', emissive: '#2c6fd0', emissiveIntensity: 0});
    const flash = new THREE.PointLight('#ff3b30', 0, 5); flash.position.set(-.45, 1.6, 0); van.add(flash);
    const rear = z => { const h = new THREE.Group(); h.position.set(1.2, 0, z); van.add(h); box(h, .04, .9, .49, W2, 0, .7, -Math.sign(z) * .245); return h; };
    const doorsR = [rear(.5), rear(-.5)];
    // the stretcher
    const gur = new THREE.Group(); gur.visible = false; scene.add(gur);
    box(gur, .56, .07, 1.5, '#9aa3a8', 0, .5, 0); box(gur, .52, .09, 1.44, '#ffffff', 0, .58, 0);
    box(gur, .4, .08, .25, '#dfe9ee', 0, .66, -.55);                  // pillow
    for (const [x, z] of [[-.22, -.62], [.22, -.62], [-.22, .62], [.22, .62]]) { cyl(gur, .02, .45, '#6f777b', x, .25, z, 6); cyl(gur, .06, .05, '#222', x, .05, z, 10).rotation.z = Math.PI / 2; }
    let gurPat = null, gurKey = '';
    return {update(a, now, dt) {
      van.visible = !!a.van;
      if (a.van) {
        van.position.set(a.van.x, 0, a.van.y);
        const on = a.van.lights, ph = Math.floor(now * 4) % 2;
        lampR.material.emissiveIntensity = on && ph ? 2.2 : 0; lampB.material.emissiveIntensity = on && !ph ? 2.2 : 0;
        flash.intensity = on ? 2.5 : 0; flash.color.set(ph ? '#ff3b30' : '#2f7bff');
        doorsR[0].rotation.y = -a.van.doors * 1.2; doorsR[1].rotation.y = a.van.doors * 1.2;   // swing out behind the van, clear of the lettering
      } else flash.intensity = 0;
      const want = a.open ? .44 : 0;
      leaves.forEach((l, i) => { const x = (i ? .23 : -.23) + (i ? want : -want); l.position.x += (x - l.position.x) * Math.min(1, dt * 6); });
      gur.visible = !!a.gur;
      if (a.gur) {
        gur.position.set(a.gur.x, 0, a.gur.y); gur.rotation.y = a.gur.rot + Math.PI;
        const k = a.gur.pat ? JSON.stringify(a.gur.pat) : '';
        if (k !== gurKey) {
          if (gurPat) gur.remove(gurPat.obj);
          gurPat = null; gurKey = k;
          if (a.gur.pat) { gurPat = makeNPC({...a.gur.pat, lie: 1}); gurPat.obj.children.filter(c => c.material === blobMat).forEach(c => gurPat.obj.remove(c)); gurPat.obj.position.set(0, .2, .85); gur.add(gurPat.obj); }
        }
      }
    }};
  })();

  // ---------- furniture ----------
  const furnG = new THREE.Group(); scene.add(furnG);
  let furnSig = '', furnList = null;
  const buildFurn = list => {
    if (list === furnList) return;           // unchanged since the last frame
    furnList = list;
    const sig = JSON.stringify(list);
    if (sig === furnSig) return;
    furnSig = sig;
    furnG.clear();
    list.forEach(o => {
      // pieces are modelled facing south (+z); rotation r turns them in 90° steps around their footprint
      const {W, D} = footprint(o), w = o.w, d = o.d || 1;
      const pivot = new THREE.Group(); pivot.position.set(o.x + W / 2, 0, o.y + D / 2); pivot.rotation.y = (o.r || 0) * Math.PI / 2; furnG.add(pivot);
      const g = new THREE.Group(); g.position.set(-w / 2, 0, -d / 2); pivot.add(g);
      makeFurn(g, o.k, o.w, FH[o.k] * .85, FC[o.k] || ['#aaa', '#888'], d);
    });
  };
  function makeFurn(g, k, w, h, [tc, fc], dp) {
    const cx = w / 2, inset = .08;
    const model = makeFurnModel(k, w, dp);       // a real 3D model for this kind, if one was added
    if (model) { g.add(model); return; }
    switch (k) {
      case 'cdesk': {   // doctor's desk: doctor on the north side, patient on the south side
        box2(g, w - .1, .06, .82, tc, fc, cx, .74, .5);
        box(g, .5, .7, .74, fc, .32, .36, .5);                       // drawer unit
        for (let i = 0; i < 3; i++) box(g, .3, .02, .02, '#e8d9be', .32, .2 + i * .2, .875, {cast: false});
        box(g, .06, .7, .74, fc, w - .1, .36, .5);                     // side panel
        box(g, w - .6, .4, .04, fc, cx + .2, .5, .14);                 // modesty panel (doctor side)
        box(g, .56, .34, .04, '#22282b', 1.25, 1.03, .28);             // monitor
        box(g, .06, .14, .06, '#3a4448', 1.25, .83, .3); box(g, .22, .02, .16, '#3a4448', 1.25, .78, .3);
        box(g, .42, .02, .14, '#3a4448', 1.25, .78, .5, {cast: false}); // keyboard
        box(g, .26, .02, .34, '#ffffff', .55, .78, .6, {cast: false}); box(g, .24, .02, .3, '#f6e7b8', .58, .79, .56, {cast: false});
        cyl(g, .05, .12, '#5f9a8e', .2, .83, .3); cyl(g, .045, .1, '#ffffff', 1.7, .82, .62);
        return;
      }
      case 'dchair':    // office chair facing the camera (south)
        box(g, .5, .08, .48, tc, .5, .46, .52); box(g, .5, .5, .07, tc, .5, .78, .27);
        cyl(g, .035, .36, '#3a3e41', .5, .24, .5); cyl(g, .26, .03, '#3a3e41', .5, .04, .5, 5);
        box(g, .05, .04, .32, '#3a3e41', .24, .64, .5); box(g, .05, .04, .32, '#3a3e41', .76, .64, .5);
        return;
      case 'pchair':    // visitor chair facing the desk (north)
        box(g, .46, .06, .44, tc, .5, .45, .45); box(g, .46, .42, .06, fc, .5, .7, .7);
        for (const [lx, lz] of [[.3, .27], [.7, .27], [.3, .65], [.7, .65]]) box(g, .04, .42, .04, '#3a3e41', lx, .21, lz);
        return;
      case 'bookcase': {
        box2(g, .9, h, .36, tc, fc, .5, h / 2, .22);
        const cols = ['#b84a3a', '#5f9ae8', '#f2c14e', '#7fc29b', '#e8a93c', '#2f5a43', '#b58ad6'];
        for (let r = 0; r < 4; r++) {
          box(g, .82, .025, .3, fc, .5, .08 + r * h / 4, .24, {cast: false});
          for (let i = 0; i < 6; i++) box(g, .1, h / 4 - .08, .24, cols[(i * 3 + r) % 7], .14 + i * .13, .08 + r * h / 4 + (h / 4 - .08) / 2 + .015, .25, {cast: false});
        }
        return;
      }
      case 'medcab':    // white medicine cabinet, doors facing east (into the room)
        box2(g, .44, h, .8, tc, fc, .24, h / 2, .5);
        box(g, .02, h * .55, .7, '#bfe0ea', .465, h * .66, .5, {cast: false});
        box(g, .02, .08, .26, '#d8322e', .47, h * .3, .5, {cast: false}); box(g, .02, .26, .08, '#d8322e', .47, h * .3, .5, {cast: false});
        return;
      case 'couch':     // examination couch along the wall
        box(g, .7, .36, dp - .2, '#cfd6d9', .5, .2, dp / 2);
        box(g, .74, .12, dp - .16, tc, .5, .44, dp / 2);
        box(g, .4, .02, dp - .5, '#ffffff', .5, .51, dp / 2 + .1, {cast: false});
        box(g, .5, .1, .3, '#ffffff', .5, .54, .3);
        box(g, .3, .25, .05, '#cfd6d9', .5, .2, dp - .1); // step
        return;
      case 'sink':
        box2(g, .7, h, .5, tc, fc, .5, h / 2, .3);
        box(g, .5, .06, .34, '#ffffff', .5, h + .03, .32); box(g, .4, .03, .26, '#9fb7c0', .5, h + .05, .32, {cast: false});
        cyl(g, .025, .2, '#b8c4c8', .5, h + .14, .14); box(g, .6, .5, .03, '#dff1f7', .5, h + .55, .07);
        return;
      case 'plant':
        cyl(g, .18, .32, '#8a5a36', .5, .16, .5);
        sph(g, .26, '#4f8a50', .5, .55, .5); sph(g, .18, '#5f9a5e', .35, .5, .42); sph(g, .18, '#5f9a5e', .65, .5, .58);
        return;
      case 'bed':
        box(g, w - .1, .3, .9, '#c9d3d8', cx, .25, .5);
        box(g, w - .14, .1, .86, '#f7f7f4', cx, .45, .5);
        box(g, (w - .1) * .62, .06, .84, '#9cc3df', cx + (w - .1) * .17, .52, .5);
        box(g, .36, .1, .6, '#ffffff', .28, .54, .5);
        return;
      case 'desk': case 'table': {
        box(g, w - inset * 2, .06, .82, tc, cx, .72, .5);
        for (const [lx, lz] of [[inset + .05, .15], [w - inset - .05, .15], [inset + .05, .85], [w - inset - .05, .85]]) box(g, .06, .7, .06, fc, lx, .35, lz);
        if (k === 'desk') { box(g, .34, .02, .26, '#ffffff', .4, .76, .5); cyl(g, .06, .12, '#6b3d22', w - .45, .81, .45); box(g, .5, .32, .04, '#3a4448', cx, .95, .2); }
        return;
      }
      case 'bench':
        box(g, w - .1, .06, .5, tc, cx, .4, .6);
        box(g, .06, .38, .4, fc, .15, .19, .6); box(g, .06, .38, .4, fc, w - .15, .19, .6);
        return;
      case 'chairs':
        for (let i = 0; i < w * 2; i++) {
          const x = (i + .5) / 2;
          box(g, .44, .08, .48, tc, x, .42, .55); box(g, .44, .42, .07, fc, x, .64, .32);
          box(g, .36, .38, .06, '#3a3e41', x, .2, .55);
        }
        return;
      case 'sofa':
        box(g, w - .1, .35, .8, '#b85c4a', cx, .2, .55); box(g, w - .1, .5, .2, '#8f4436', cx, .45, .22);
        box(g, w - .3, .1, .55, '#d9806c', cx, .42, .6);
        return;
      case 'bin': cyl(g, .2, .42, tc, .5, .21, .5); return;
      case 'ext': cyl(g, .12, .55, tc, .5, .28, .5); box(g, .1, .08, .1, '#2b1f17', .5, .6, .5); return;
      case 'tank': cyl(g, .25, h, tc, .5, h / 2, .5); sph(g, .25, tc, .5, h, .5); return;
      case 'wheel': {
        box(g, .5, .06, .45, '#3a3e41', .5, .45, .5); box(g, .5, .45, .06, '#3a3e41', .5, .7, .27);
        for (const x of [.22, .78]) { const t = new THREE.Mesh(new THREE.TorusGeometry(.24, .03, 8, 20), mat('#2b1f17')); t.position.set(x, .26, .5); t.rotation.y = Math.PI / 2; t.castShadow = true; g.add(t); }
        return;
      }
      case 'coat':
        cyl(g, .04, 1.2, '#4a2c1a', .5, .6, .5); box(g, .42, .62, .22, '#3a5f8a', .5, .8, .55);
        return;
      case 'crates':
        for (let i = 0; i < w; i++) { box2(g, .8, h, .8, tc, fc, i + .5, h / 2, .5); box(g, .82, .05, .82, fc, i + .5, h * .5, .5, {cast: false}); }
        return;
      case 'cooler':
        box2(g, .5, h, .5, tc, fc, .5, h / 2, .5); cyl(g, .16, .4, '#5f9ae8', .5, h + .2, .5);
        return;
      case 'poster': case 'board':
        box2(g, w - .1, h, .12, tc, fc, cx, h / 2 + .05, .12);
        box(g, (w - .1) * .8, h * .62, .02, k === 'board' ? '#2f5a43' : '#f7f4ee', cx, h * .58, .19, {cast: false});
        if (k === 'poster') { box(g, .3, .08, .02, '#d8322e', cx, h * .75, .2, {cast: false}); box(g, .45, .2, .02, '#5f9a8e', cx, h * .5, .2, {cast: false}); }
        return;
    }
    // generic block furniture with front details (front face = +z, toward the camera)
    const d = ['shelf', 'shelfL', 'stshelf', 'lockers', 'cab', 'ward', 'vend', 'fridge', 'safe', 'kitchen'].includes(k) ? .7 : .86;
    const z0 = .5 - (.86 - d) / 2 - .04;
    box2(g, w - inset * 2, h, d, tc, fc, cx, h / 2, z0);
    const fz = z0 + d / 2 + .011;
    const face = (fw, fh, c, x, y) => box(g, fw, fh, .02, c, x, y, fz, {cast: false});
    if (k === 'shelf' || k === 'shelfL' || k === 'stshelf') {
      const cols = ['#e86f5f', '#5f9ae8', '#f2c14e', '#7fc29b', '#e8a93c', '#b58ad6'];
      for (let r = 0; r < 2; r++) for (let i = 0; i < Math.max(2, w * 3); i++) face(.16, .2, cols[(i + r * 2) % 6], inset + .18 + i * ((w - inset * 2 - .2) / Math.max(2, w * 3)), h * (.3 + r * .4));
    } else if (k === 'lockers') {
      for (let i = 0; i < 4; i++) { face(w / 4 - .06, h * .86, '#5d7682', inset + w / 8 + i * (w - inset * 2) / 4, h / 2); face(.03, .06, '#e8a93c', inset + w / 8 + i * (w - inset * 2) / 4 + .12, h / 2); }
    } else if (k === 'cab') {
      for (let i = 0; i < 3; i++) face(.3, .05, '#5b6266', cx, h * (.25 + i * .28));
    } else if (k === 'ward') {
      face(.02, h * .9, fc, cx, h / 2); face(.05, .12, '#e8a93c', cx + .08, h * .55);
    } else if (k === 'vend') {
      face(.5, h * .6, '#fff8ec', cx - .1, h * .55); for (let i = 0; i < 3; i++) face(.4, .06, '#f2c14e', cx - .1, h * (.4 + i * .15));
    } else if (k === 'fridge') {
      face(w - .2, .02, '#8d999d', cx, h * .55); face(.04, .25, '#8d999d', w - .25, h * .7);
    } else if (k === 'safe') {
      const t = new THREE.Mesh(new THREE.TorusGeometry(.12, .02, 8, 20), mat('#d9dde0')); t.position.set(cx, h / 2, fz + .01); g.add(t);
    } else if (k === 'ana') {
      face(w * .45, h * .45, '#24424a', w * .32, h * .6); face(.12, .12, '#d8322e', w * .75, h * .6);
    } else if (k === 'micro') {
      box(g, .14, .45, .14, '#3a4448', cx, h + .22, .45);
    } else if (k === 'kitchen') {
      box(g, .35, .45, .35, '#2b1f17', .35, h + .22, .45); cyl(g, .07, .14, '#ffffff', 1.3, h + .07, .5);
    } else if (k === 'counter') {
      face(.1, h * .5, '#d8322e', cx, h * .5); face(.36, .1, '#d8322e', cx, h * .5); box(g, .45, .3, .05, '#3a4448', .6, h + .2, .3);
    }
  }

  // ---------- text / sprite helpers ----------
  function textTex(t, bg, fg, px = 40) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    x.font = `700 ${px}px "Noto Sans Armenian",sans-serif`;
    const w = Math.ceil(x.measureText(t).width) + px;
    c.width = w; c.height = px * 1.5;
    x.font = `700 ${px}px "Noto Sans Armenian",sans-serif`;
    x.fillStyle = bg; x.beginPath(); x.roundRect ? x.roundRect(0, 0, w, c.height, px * .4) : x.rect(0, 0, w, c.height); x.fill();
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, w / 2, c.height / 2 + 2);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.userData = {aspect: w / c.height};
    return tex;
  }
  const markTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#e8a93c'; x.strokeStyle = '#2b1f17'; x.lineWidth = 5; x.beginPath(); x.arc(32, 32, 27, 0, 7); x.fill(); x.stroke();
    x.fillStyle = '#2b1f17'; x.font = '900 40px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', 32, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const blobTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  const blobMat = new THREE.MeshBasicMaterial({map: blobTex, transparent: true, depthWrite: false});
  const blobG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blob = (p, s) => { const m = new THREE.Mesh(blobG, blobMat); m.scale.set(s, 1, s * .8); m.position.y = .012; p.add(m); return m; };

  // ---------- NPC figures (simple chibi people) ----------
  const SKIN = '#f1c7a1';
  let medicTex_;
  const medicTexGet = () => {
    if (medicTex_) return medicTex_;
    medicTex_ = textTex('ՇԲՕ', '#0000', '#ffffff', 64);
    // redraw once the Armenian web font is in, so the letters never come out in a fallback font
    if (document.fonts) document.fonts.ready.then(() => { const t = textTex('ՇԲՕ', '#0000', '#ffffff', 64); medicTex_.image = t.image; medicTex_.needsUpdate = true; });
    return medicTex_;
  };
  function makeNPC(look) {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    blob(root, .8);
    // legs and arms hinge at hip/knee/shoulder so people can walk and sit
    const leg = x => {
      const hip = new THREE.Group(); hip.position.set(x, .44, 0); body.add(hip);
      box(hip, .14, .23, .16, '#3a3330', 0, -.115, 0);
      const knee = new THREE.Group(); knee.position.y = -.23; hip.add(knee);
      box(knee, .13, .2, .15, '#3a3330', 0, -.1, 0); box(knee, .15, .06, .24, '#2b1f17', 0, -.19, .04);
      return {hip, knee};
    };
    const arm = x => {
      const sh = new THREE.Group(); sh.position.set(x, .9, 0); body.add(sh);
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(.06, .28, 3, 8), mat(look.c)); a.position.y = -.17; a.castShadow = true; sh.add(a);
      sph(sh, .06, SKIN, 0, -.37, 0);
      return sh;
    };
    const legL = leg(-.09), legR = leg(.09), armL = arm(-.27), armR = arm(.27);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.2, .26, 4, 12), mat(look.c)); torso.position.y = .66; torso.castShadow = true; body.add(torso);
    const head = new THREE.Group(); head.position.y = 1.08; body.add(head);
    sph(head, .25, SKIN, 0, 0, 0);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(.265, 18, 10, 0, Math.PI * 2, 0, Math.PI * .5), mat(look.h)); hair.rotation.x = -.25; hair.position.set(0, .02, -.02); hair.castShadow = true; head.add(hair);
    if (look.long) box(head, .46, .42, .12, look.h, 0, -.12, -.16);
    sph(head, .04, '#2b1f17', -.09, .05, .22); sph(head, .04, '#2b1f17', .09, .05, .22);
    if (look.steth) { const t = new THREE.Mesh(new THREE.TorusGeometry(.13, .018, 6, 16, Math.PI), mat('#3a4448')); t.position.set(0, .78, .19); t.rotation.z = Math.PI; body.add(t); }
    if (look.hurt) { const t = new THREE.Mesh(new THREE.TorusGeometry(.25, .04, 6, 18), mat('#ffffff')); t.rotation.x = Math.PI / 2; t.position.y = .08; head.add(t); }
    if (look.medic) {                    // paramedic: a reflective band and ՇԲՕ across the back
      cyl(body, .212, .045, '#e9f06b', 0, .48, 0, 18);
      const tex = medicTexGet();
      for (const z of [-1, 1]) {           // big on the back, smaller on the chest
        const w = z < 0 ? .4 : .26, t = new THREE.Mesh(new THREE.PlaneGeometry(w, w / tex.userData.aspect), new THREE.MeshBasicMaterial({map: tex, transparent: true}));
        t.position.set(0, z < 0 ? .7 : .76, z * .215); if (z < 0) t.rotation.y = Math.PI; body.add(t);
      }
    }
    if (look.cap === 'nurse') { box(head, .3, .12, .2, '#ffffff', 0, .27, .02); box(head, .04, .08, .01, '#d8322e', 0, .27, .125); box(head, .1, .03, .01, '#d8322e', 0, .27, .126); }
    if (look.cap === 'guard') { cyl(head, .27, .12, '#22304a', 0, .24, 0); box(head, .3, .03, .18, '#22304a', 0, .19, .2); box(head, .07, .06, .02, '#e8a93c', 0, .26, .27); }
    if (look.lie) { body.rotation.x = -Math.PI / 2; body.position.set(0, .58, -.5); }
    if (look.sit) {
      for (const l of [legL, legR]) { l.hip.rotation.x = -Math.PI / 2; l.knee.rotation.x = Math.PI / 2; }
      armL.rotation.x = armR.rotation.x = -.6; body.position.z = -.08;
    }
    if (look.face === 'n') root.rotation.y = Math.PI;
    if (typeof look.faceA === 'number') root.rotation.y = look.faceA;
    return {obj: root, legL, legR, armL, armR, body, lie: !!look.lie, sit: !!look.sit};
  }

  // ---------- player figures: 3D model if present, else the friend's drawing ----------
  const texLoader = new THREE.TextureLoader();
  const cardG = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0);
  const STRETCH = 1 / Math.cos(PITCH) * .95;
  // each figure gets its own textures (they are flipped per figure); the browser caches the images
  const loadCharTex = id => ['stand', 'walk1', 'walk2', 'walk3'].map(n => {
    const t = texLoader.load(`assets/chars/${id}/${n}.webp`); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
  function makePlayer(c) {
    const id = CH[c].id;
    const root = new THREE.Group();
    blob(root, .85);
    const model = hasModel(id) ? makeModel(id) : null;
    if (model) { root.add(model.obj); return {obj: root, c, model}; }
    const texs = loadCharTex(id);
    // upright card facing the camera (stretched so it looks right from the tilted camera, and never pokes into walls)
    const spr = new THREE.Mesh(cardG, new THREE.MeshBasicMaterial({map: texs[0], transparent: true, alphaTest: .4, side: THREE.DoubleSide}));
    root.add(spr);
    return {obj: root, c, spr, texs};
  }

  // ---------- dynamic layers ----------
  const entG = new THREE.Group(), hitG = new THREE.Group(), fxG = new THREE.Group();
  scene.add(entG, hitG, fxG);
  const live = new Map();       // entity/player id -> record
  const hitMat = new THREE.MeshBasicMaterial({visible: false});
  const hitCyl = new THREE.CylinderGeometry(.45, .45, 1, 10);

  const ring = new THREE.Mesh(new THREE.RingGeometry(.42, .5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: '#e8a93c', transparent: true, depthWrite: false}));
  ring.position.y = .02; fxG.add(ring);
  const tapRing = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: '#e8a93c', transparent: true, depthWrite: false}));
  tapRing.position.y = .02; fxG.add(tapRing);
  const dark = new THREE.Mesh(new THREE.BoxGeometry(1, 2.4, 1), new THREE.MeshBasicMaterial({color: '#0b0805', transparent: true, opacity: .9, depthWrite: false}));
  scene.add(dark);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), new THREE.MeshStandardMaterial({color: '#4fd27a', emissive: '#4fd27a', emissiveIntensity: 1}));
  const lampLight = new THREE.PointLight('#4fd27a', 2, 3);
  lamp.add(lampLight); scene.add(lamp);

  function record(key, make) {
    let r = live.get(key);
    if (!r) {
      r = make(); r.key = key; r.prev = null;
      entG.add(r.obj);
      r.hit = new THREE.Mesh(hitCyl, hitMat); hitG.add(r.hit);
      live.set(key, r);
    }
    r.seen = true;
    return r;
  }
  function drop(r) {
    entG.remove(r.obj); hitG.remove(r.hit);
    r.obj.traverse(o => { if (o.material && o.material.map && o.material.isSpriteMaterial) o.material.dispose(); });
    live.delete(r.key);
  }
  const markSprite = h => { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: markTex, depthTest: false})); s.scale.set(.36, .36, 1); s.position.y = h; s.renderOrder = 10; return s; };

  // ---------- camera ----------
  const tgt = new THREE.Vector3(13.5, 0, 9), camT = new THREE.Vector3();
  let dist = 0, distUser = null, firstFrame = true;
  const baseDist = () => { const a = camera.aspect; return a >= 1 ? 6.5 : 7 + (1 - a) * 6; };
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const t0 = performance.now();
  // ---------- per-frame ----------
  function frame(v, dt) {
    const now = (performance.now() - t0) / 1000;
    buildFurn(v.furn);
    doors.forEach(d => { d.g.visible = d.ch === 'e' || !v.doorOpen(d.ch); });
    live.forEach(r => r.seen = false);

    // world entities
    for (const e of v.E) {
      if (e.ty === 'npc') {
        const useModel = e.look.model && hasModel(e.look.model);
        const r = record('e:' + e.id + ':' + JSON.stringify(e.look) + useModel, () => {
          let n;
          if (useModel) {
            const m = makeModel(e.look.model), g = new THREE.Group(); blob(g, .8); g.add(m.obj);
            if (e.look.face === 'n') g.rotation.y = Math.PI;
            if (typeof e.look.faceA === 'number') g.rotation.y = e.look.faceA;
            n = {obj: g, model: m, sit: !!e.look.sit};
          } else n = makeNPC(e.look);
          n.mark = markSprite(1.75); n.obj.add(n.mark); return n;
        });
        const moving = r.prev && Math.hypot(e.x - r.prev[0], e.y - r.prev[1]) > .001;
        if (moving) r.obj.rotation.y = Math.atan2(e.x - r.prev[0], e.y - r.prev[1]);
        else if (e.face != null) { const d = ((e.face - r.obj.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI; r.obj.rotation.y += d * Math.min(1, dt * 8); }
        r.prev = [e.x, e.y];
        r.obj.position.set(e.x, 0, e.y);
        if (r.model) { r.model.setState(e.anim || (moving ? 'walk' : r.sit ? 'sit' : 'idle')); r.model.update(dt); }
        else if (!r.sit && !r.lie) {
          const sw = moving ? Math.sin(now * 10) * .5 : 0;
          r.legL.hip.rotation.x = sw; r.legR.hip.rotation.x = -sw;
          r.legL.knee.rotation.x = moving ? Math.max(0, -sw) * .8 : 0; r.legR.knee.rotation.x = moving ? Math.max(0, sw) * .8 : 0;
          r.armL.rotation.x = -sw * .7; r.armR.rotation.x = sw * .7;
          r.body.position.y = moving ? Math.abs(Math.sin(now * 10)) * .04 : Math.sin(now * 2 + e.x) * .012;
        } else if (r.sit) r.body.position.y = Math.sin(now * 2 + e.x) * .006;
        r.mark.visible = !!e.mark; r.mark.position.y = (r.lie ? 1.1 : r.sit ? 1.45 : 1.75) + Math.sin(now * 4) * .05;
        r.hit.scale.set(1, 1.5, 1); r.hit.position.set(e.x, .75, e.y);
        r.hit.userData.eid = e.id; r.hit.userData.bg = !!e.bg;
      } else if (e.ty === 'item') {
        const r = record('i:' + e.id, () => {
          const g = new THREE.Group(); blob(g, .55);
          const tex = new THREE.CanvasTexture(iconC(e.name)); tex.colorSpace = THREE.SRGBColorSpace;
          const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, transparent: true})); s.center.set(.5, 0); s.scale.set(.5, .5, 1); g.add(s);
          const m = markSprite(.85); g.add(m);
          return {obj: g, spr: s, mark: m};
        });
        r.obj.position.set(e.x, 0, e.y);
        r.spr.position.y = .06 + Math.sin(now * 3 + e.x) * .04;
        r.mark.position.y = .85 + Math.sin(now * 4) * .04;
        r.hit.scale.set(.9, .8, .9); r.hit.position.set(e.x, .4, e.y); r.hit.userData.eid = e.id;
      } else {
        const r = record('s:' + e.id, () => { const g = new THREE.Group(); const m = markSprite(1.45); g.add(m); return {obj: g, mark: m}; });
        const hx = e.hx ?? e.x, hz = e.hy ?? e.y - .45;
        r.obj.position.set(e.x, 0, e.y - .5);
        r.mark.visible = !!e.mark; r.mark.position.y = 1.45 + Math.sin(now * 4) * .05;
        r.hit.scale.set(1.05, 1.3, 1.05); r.hit.position.set(hx, .65, hz); r.hit.userData.eid = e.id;
      }
    }

    // players
    for (const pl of v.players) {
      const p = pl.p;
      // the drawing stands in until this character's 3D model has downloaded, then it is swapped in
      if (!hasModel(CH[p.c].id)) ensureModel(CH[p.c].id);
      const r = record('p:' + pl.id + ':' + p.c + ':' + hasModel(CH[p.c].id), () => makePlayer(p.c));
      r.obj.position.set(p.x, 0, p.y);
      r.obj.visible = !(THIRD && selfHidden && p === v.me);
      r.hit.scale.set(0, 0, 0);
      const anim = p.mv ? 'walk' : pl.sit ? 'sit' : pl.talk ? 'talk' : 'idle';
      if (r.model) {
        if (r.prev && Math.hypot(p.x - r.prev[0], p.y - r.prev[1]) > .002) r.face = Math.atan2(p.x - r.prev[0], p.y - r.prev[1]);
        r.prev = [p.x, p.y];
        if (pl.sit) r.face = pl.sitF || 0;
        if (r.face != null) { const d = ((r.face - r.obj.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI; r.obj.rotation.y += d * Math.min(1, dt * 12); }
        r.model.setState(anim); r.model.update(dt);
      } else {
        const fi = p.mv ? 1 + [0, 1, 2, 1][Math.floor((p.an || now) * 9) % 4] : 0;
        const tex = r.texs[fi], img = tex.image;
        if (r.spr.material.map !== tex) { r.spr.material.map = tex; r.spr.material.needsUpdate = true; }
        const hgt = fi ? 1.38 : 1.62, asp = img && img.width ? img.width / img.height : .35;
        const dir = p.dir < 0 ? -1 : 1;
        tex.repeat.x = dir; tex.offset.x = dir < 0 ? 1 : 0;
        r.spr.scale.set(hgt * asp, hgt * STRETCH, 1);
      }
      if (pl.name) {
        if (!r.tag || r.tagName !== pl.name) {
          if (r.tag) r.obj.remove(r.tag);
          const tt = textTex(pl.name, '#2b1f17cc', '#fff3e2', 32);
          r.tag = new THREE.Sprite(new THREE.SpriteMaterial({map: tt, depthTest: false})); r.tag.renderOrder = 11;
          r.tag.scale.set(.26 * tt.userData.aspect, .26, 1); r.tagName = pl.name; r.obj.add(r.tag);
        }
        r.tag.position.y = r.model ? 1.85 : 1.62 * STRETCH + .1; r.tag.visible = true;
      } else if (r.tag) r.tag.visible = false;
      // chat bubble above the head for a few seconds after the player writes
      const say = pl.say ? (pl.say.length > 38 ? pl.say.slice(0, 37) + '…' : pl.say) : '';
      if (say !== (r.sayT || '')) {
        if (r.say) { r.obj.remove(r.say); r.say.material.map.dispose(); r.say.material.dispose(); r.say = null; }
        r.sayT = say;
        if (say) {
          const tt = textTex(say, '#fff8ecf2', '#2b1f17', 34);
          r.say = new THREE.Sprite(new THREE.SpriteMaterial({map: tt, depthTest: false})); r.say.renderOrder = 12;
          r.say.scale.set(.19 * tt.userData.aspect, .19, 1); r.obj.add(r.say);
        }
      }
      if (r.say) r.say.position.y = (r.model ? 1.85 : 1.62 * STRETCH + .1) + .27 + Math.sin(now * 3) * .02;
    }
    live.forEach(r => { if (!r.seen) drop(r); });

    if (street && v.amb) street.update(v.amb, now, dt);
    // effects
    ring.visible = !!v.near;
    if (v.near) { const s = 1 + Math.sin(now * 5) * .06; ring.position.x = v.near.hx ?? v.near.x; ring.position.z = v.near.hy ?? (v.near.ty === 'st' ? v.near.y - .3 : v.near.y); ring.scale.set(s, 1, s); }
    if (v.tapFx) {
      const a = (performance.now() - v.tapFx.t) / 450;
      tapRing.visible = a < 1;
      if (a < 1) { tapRing.position.set(v.tapFx.x, .02, v.tapFx.y); const s = .2 + a * .45; tapRing.scale.set(s, 1, s); tapRing.material.opacity = 1 - a; }
    } else tapRing.visible = false;
    dark.visible = !!v.darkArchive;
    if (v.darkArchive) { const b = v.darkArchive; dark.scale.set(b.x1 - b.x0, 1, b.y1 - b.y0 + .2); dark.position.set((b.x0 + b.x1) / 2, 1.2, (b.y0 + b.y1) / 2 - .1); }
    lamp.visible = !!v.dutyLamp;
    if (v.dutyLamp) { lamp.position.set(v.dutyLamp[0] + .5, WH + .2, v.dutyLamp[1] + .5); const g = .6 + .4 * Math.sin(now * 3.3); lamp.material.emissiveIntensity = g * 1.4; lampLight.intensity = g * 3; }

    // camera follow
    const want = baseDist();
    if (distUser == null) dist = want; else dist = distUser;
    tgt.set(v.me.x, 0, v.me.y - .2);
    if (v.dlgOpen) tgt.z += 1.9;   // keep the speaker above the dialog sheet
    if (THIRD) { thirdCam(v, dt); renderer.render(scene, camera); return; }
    cutWalls(v.me.x, v.me.y);
    const k = firstFrame ? 1 : Math.min(1, dt * 6);
    camT.lerp(tgt, k); firstFrame = false;
    camera.position.set(camT.x, camT.y + Math.sin(PITCH) * dist, camT.z + Math.cos(PITCH) * dist);
    camera.lookAt(camT.x, camT.y + .85, camT.z);
    renderer.render(scene, camera);
  }

  // ---------- third-person camera (second floor trial) ----------
  let yaw = 0, pitch = .32, dist3 = 2.4, lastMe = null, yawSet = false, selfHidden = false, lookT = -1e9;
  if (THIRD) { camera.fov = 66; camera.updateProjectionMatrix(); }
  const freeRun = (x, z, a) => { let d = 0; while (d < 12 && !solidCam(x + Math.sin(a) * d, z - Math.cos(a) * d)) d += .25; return d; };
  const camPos = new THREE.Vector3();
  const solidCam = (x, z) => { for (const [ox, oz] of [[.2, .2], [-.2, .2], [.2, -.2], [-.2, -.2]]) { const r = MAP[Math.floor(z + oz)]; const c = r && r[Math.floor(x + ox)]; if (!c || c === '#') return true; } return false; };
  function thirdCam(v, dt) {
    const me = v.me;
    // at the start, look down the longest open way (a corridor rather than a wall)
    if (!yawSet || firstFrame) { let best = 0; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = freeRun(me.x, me.y, a); if (r > best) { best = r; yaw = a; } } yawSet = true; }
    // walking to a tapped spot: the view turns to face the way the player goes
    if (v.autoYaw && lastMe && performance.now() - lookT > 1500) {   // (not right after the player looked around)
      const dx = me.x - lastMe[0], dz = me.y - lastMe[1];
      if (Math.hypot(dx, dz) > .003) { const want = Math.atan2(dx, -dz), d = ((want - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI; yaw += d * Math.min(1, dt * 3.5); }
    }
    lastMe = [me.x, me.y];
    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    // pull the camera in front of any wall behind the player, so the next room never shows
    let d = .3;
    while (d < dist3 && !solidCam(me.x - fx * d, me.y - fz * d)) d += .05;
    d = Math.max(.35, d - .2);
    const want = new THREE.Vector3(me.x - fx * d, WH - .25, me.y - fz * d);      // up under the ceiling, looking down past the player
    if (firstFrame) camPos.copy(want); else camPos.lerp(want, Math.min(1, dt * 10));
    firstFrame = false;
    camera.position.copy(camPos);
    // pitch: how far down the camera looks (dragging up/down changes it)
    const ah = Math.cos(pitch) * 2.2, ay = WH - .25 - Math.sin(pitch) * 2.2;
    camera.lookAt(camPos.x + fx * (d + ah), ay, camPos.z + fz * (d + ah));
    selfHidden = Math.hypot(camPos.x - me.x, camPos.z - me.y) < .9;               // too close in a tight spot: see past yourself
  }

  // ---------- picking ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(hitG.children, false);
    const h = hits.find(h => !h.object.userData.bg) || hits[0];   // background people never hide real targets
    const eid = h ? h.object.userData.eid : null;
    ray.ray.intersectPlane(ground, hitP);
    return {eid, wx: hitP.x, wy: hitP.z};
  }

  return {
    frame, pick, resize,
    zoom(f) { if (THIRD) { dist3 = Math.max(1.2, Math.min(5, dist3 * f)); return; } distUser = Math.max(3.5, Math.min(16, (distUser ?? dist ?? baseDist()) * f)); },
    third: THIRD, get yaw() { return yaw; }, turn(a) { yaw += a; },
    look(dx, dy) { yaw += dx * .006; pitch = Math.max(-.35, Math.min(1.25, pitch + dy * .004)); lookT = performance.now(); },
    snap() { firstFrame = true; },
  };
}
