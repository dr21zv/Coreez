// 3D view of the hospital floor (Three.js). Game logic lives in game.js;
// this file only turns the current game state into a picture and answers "what did I tap?".
import * as THREE from 'three';
import {MAP, MW, MH, FLOOR, LABELS, FH, FC, CH} from './data.js';
import {iconC} from './icons.js';
import {makeModel, hasModel} from './models.js';

const WH = 1.0;            // wall height (low "cut-away" walls so rooms stay visible)
const PITCH = 56 * Math.PI / 180;

const shade = (c, k) => {
  const n = parseInt(c.slice(1), 16);
  const f = v => Math.min(255, Math.round(v * k));
  return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`;
};

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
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
    c.fillStyle = '#2b1f1766'; c.font = `700 ${Math.round(FP * .34)}px "Noto Serif Armenian",serif`; c.textAlign = 'left';
    LABELS.forEach(([t, x, y]) => c.fillText(t, x * FP, y * FP + FP * .25));
    floorTex.needsUpdate = true;
  };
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
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (MAP[y][x] === '#') wallCells.push([x, y]);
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
      box(g, .9, WH * .96, .12, '#8a5a36', 0, WH * .48, 0);
      box(g, .07, .07, .16, '#e8a93c', .28, WH * .5, 0);
    }
    scene.add(g);
    doors.push({ch, g});
  }

  // ---------- furniture ----------
  const furnG = new THREE.Group(); scene.add(furnG);
  let furnSig = '';
  const buildFurn = list => {
    const sig = JSON.stringify(list);
    if (sig === furnSig) return;
    furnSig = sig;
    furnG.clear();
    list.forEach(o => {
      const g = new THREE.Group(); g.position.set(o.x, 0, o.y); furnG.add(g);
      makeFurn(g, o.k, o.w, FH[o.k] * .85, FC[o.k] || ['#aaa', '#888']);
    });
  };
  function makeFurn(g, k, w, h, [tc, fc]) {
    const cx = w / 2, inset = .08;
    switch (k) {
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
        for (let i = 0; i < w; i++) {
          box(g, .55, .08, .5, tc, i + .5, .42, .55); box(g, .55, .45, .08, fc, i + .5, .65, .32);
          box(g, .45, .38, .06, '#3a3e41', i + .5, .2, .55);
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
  function makeNPC(look) {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    blob(root, .8);
    const legL = box(body, .14, .42, .16, '#3a3330', -.09, .21, 0), legR = box(body, .14, .42, .16, '#3a3330', .09, .21, 0);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.2, .26, 4, 12), mat(look.c)); torso.position.y = .66; torso.castShadow = true; body.add(torso);
    const head = new THREE.Group(); head.position.y = 1.08; body.add(head);
    sph(head, .25, SKIN, 0, 0, 0);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(.265, 18, 10, 0, Math.PI * 2, 0, Math.PI * .5), mat(look.h)); hair.rotation.x = -.25; hair.position.set(0, .02, -.02); hair.castShadow = true; head.add(hair);
    if (look.long) box(head, .46, .42, .12, look.h, 0, -.12, -.16);
    sph(head, .04, '#2b1f17', -.09, .05, .22); sph(head, .04, '#2b1f17', .09, .05, .22);
    if (look.steth) { const t = new THREE.Mesh(new THREE.TorusGeometry(.13, .018, 6, 16, Math.PI), mat('#3a4448')); t.position.set(0, .78, .19); t.rotation.z = Math.PI; body.add(t); }
    if (look.hurt) { const t = new THREE.Mesh(new THREE.TorusGeometry(.25, .04, 6, 18), mat('#ffffff')); t.rotation.x = Math.PI / 2; t.position.y = .08; head.add(t); }
    if (look.cap === 'nurse') { box(head, .3, .12, .2, '#ffffff', 0, .27, .02); box(head, .04, .08, .01, '#d8322e', 0, .27, .125); box(head, .1, .03, .01, '#d8322e', 0, .27, .126); }
    if (look.cap === 'guard') { cyl(head, .27, .12, '#22304a', 0, .24, 0); box(head, .3, .03, .18, '#22304a', 0, .19, .2); box(head, .07, .06, .02, '#e8a93c', 0, .26, .27); }
    if (look.lie) { body.rotation.x = -Math.PI / 2; body.position.set(0, .58, -.5); }
    return {obj: root, legL, legR, body, lie: !!look.lie};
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
  const dark = new THREE.Mesh(new THREE.BoxGeometry(6, 2.4, 4.2), new THREE.MeshBasicMaterial({color: '#0b0805', transparent: true, opacity: .9, depthWrite: false}));
  dark.position.set(24, 1.2, 3); scene.add(dark);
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
  const baseDist = () => { const a = camera.aspect; return a >= 1 ? 12 : 13 + (1 - a) * 14; };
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
        const r = record('e:' + e.id + ':' + JSON.stringify(e.look), () => { const n = makeNPC(e.look); n.mark = markSprite(1.75); n.obj.add(n.mark); return n; });
        const moving = r.prev && Math.hypot(e.x - r.prev[0], e.y - r.prev[1]) > .001;
        if (moving) r.obj.rotation.y = Math.atan2(e.x - r.prev[0], e.y - r.prev[1]);
        r.prev = [e.x, e.y];
        r.obj.position.set(e.x, 0, e.y);
        const sw = moving ? Math.sin(now * 10) * .5 : 0;
        r.legL.rotation.x = sw; r.legR.rotation.x = -sw;
        if (!r.lie) r.body.position.y = moving ? Math.abs(Math.sin(now * 10)) * .04 : Math.sin(now * 2 + e.x) * .012;
        r.mark.visible = !!e.mark; r.mark.position.y = (r.lie ? 1.1 : 1.75) + Math.sin(now * 4) * .05;
        r.hit.scale.set(1, 1.5, 1); r.hit.position.set(e.x, .75, e.y);
        r.hit.userData.eid = e.id;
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
      const r = record('p:' + pl.id + ':' + p.c, () => makePlayer(p.c));
      r.obj.position.set(p.x, 0, p.y);
      r.hit.scale.set(0, 0, 0);
      const anim = p.mv ? 'walk' : pl.talk ? 'talk' : 'idle';
      if (r.model) {
        if (r.prev && Math.hypot(p.x - r.prev[0], p.y - r.prev[1]) > .002) r.face = Math.atan2(p.x - r.prev[0], p.y - r.prev[1]);
        r.prev = [p.x, p.y];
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
    }
    live.forEach(r => { if (!r.seen) drop(r); });

    // effects
    ring.visible = !!v.near;
    if (v.near) { const s = 1 + Math.sin(now * 5) * .06; ring.position.x = v.near.hx ?? v.near.x; ring.position.z = v.near.hy ?? (v.near.ty === 'st' ? v.near.y - .3 : v.near.y); ring.scale.set(s, 1, s); }
    if (v.tapFx) {
      const a = (performance.now() - v.tapFx.t) / 450;
      tapRing.visible = a < 1;
      if (a < 1) { tapRing.position.set(v.tapFx.x, .02, v.tapFx.y); const s = .2 + a * .45; tapRing.scale.set(s, 1, s); tapRing.material.opacity = 1 - a; }
    } else tapRing.visible = false;
    dark.visible = !!v.darkArchive;
    lamp.visible = v.dutyLampX != null;
    if (v.dutyLampX != null) { lamp.position.set(v.dutyLampX + .5, WH + .2, 21.5); const g = .6 + .4 * Math.sin(now * 3.3); lamp.material.emissiveIntensity = g * 1.4; lampLight.intensity = g * 3; }

    // camera follow
    const want = baseDist();
    if (distUser == null) dist = want; else dist = distUser;
    tgt.set(v.me.x, 0, v.me.y - .2);
    if (v.dlgOpen) tgt.z += 1.2;
    const k = firstFrame ? 1 : Math.min(1, dt * 6);
    camT.lerp(tgt, k); firstFrame = false;
    camera.position.set(camT.x, camT.y + Math.sin(PITCH) * dist, camT.z + Math.cos(PITCH) * dist);
    camera.lookAt(camT.x, camT.y + .5, camT.z);
    renderer.render(scene, camera);
  }

  // ---------- picking ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(hitG.children, false);
    const eid = hits.length ? hits[0].object.userData.eid : null;
    ray.ray.intersectPlane(ground, hitP);
    return {eid, wx: hitP.x, wy: hitP.z};
  }

  return {
    frame, pick, resize,
    zoom(f) { distUser = Math.max(6, Math.min(24, (distUser ?? dist ?? baseDist()) * f)); },
    snap() { firstFrame = true; },
  };
}
