// Loads optional 3D character models listed in models/models.json.
// Until a character has a model, the game shows that friend's 2D drawing in the 3D world.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

// models are stored compressed (meshopt geometry, WebP textures); one loader decodes them all
const gltfLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

const loaded = {};          // key -> {scene, clips, cfg}
const DEFAULT_ANIMS = {idle: /idle|stand/i, walk: /walk/i, talk: /talk/i, run: /run/i, sit: /sit/i};
const SEAT_H = .5;   // chair seat height in the game world

// Only what is needed is downloaded: at start the hospital staff and the given characters;
// any other character when someone picks it or joins with it (ensureModel).
let manifest = null;
const pending = {};
async function readManifest() {
  if (manifest) return manifest;
  try { const r = await fetch('models/models.json', {cache: 'no-cache'}); manifest = r.ok ? await r.json() : {}; } catch (e) { manifest = {}; }
  return manifest;
}
export function ensureModel(k) {
  if (loaded[k]) return Promise.resolve(true);
  if (pending[k]) return pending[k];
  return pending[k] = readManifest().then(m => {
    const cfg = m[k];
    if (!cfg || !cfg.file || k.startsWith('_')) return false;
    return gltfLoader().loadAsync('models/' + cfg.file).then(g => {
      lockRoot(g.scene, g.animations || []);
      loaded[k] = {scene: g.scene, clips: g.animations || [], cfg};
      return true;
    }, err => { console.warn('Model failed to load:', k, err); return false; });
  });
}
export async function loadModels(onProgress, chars = []) {
  const m = await readManifest();
  const keys = Object.keys(m).filter(k => !k.startsWith('_') && m[k] && m[k].file && (m[k].role || chars.includes(k)));
  let done = 0;
  await Promise.all(keys.map(k => ensureModel(k).then(() => onProgress && onProgress(++done, keys.length))));
  return Object.keys(loaded);
}

// Keep the hips over the character's origin: drop sideways/forward drift from the
// animations, so the character never slides away from where the game puts it.
function lockRoot(scene, clips) {
  let root = null;
  scene.traverse(o => { if (!root && o.isBone) root = o; });
  if (!root) return;
  // also re-base the height: some exports put the animated hips higher than the model's own hips,
  // which makes the character float. Keep the up-down bob, but around the model's real hip height.
  const name = root.name + '.position', {x: bx, y: by, z: bz} = root.position;
  for (const c of clips) for (const t of c.tracks) {
    if (t.name !== name) continue;
    const v = t.values, n = v.length / 3;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) maxY = Math.max(maxY, v[i * 3 + 1]);
    for (let i = 0; i < n; i++) { v[i * 3] = bx; v[i * 3 + 1] += by - maxY; v[i * 3 + 2] = bz; }
  }
}

// keys of loaded models with a given "role" in models.json (e.g. "staff", "visitor")
export const modelKeys = role => Object.keys(loaded).filter(k => loaded[k].cfg.role === role);

// can this model play a given state with a real clip? (e.g. 'run', 'standup', 'sit')
export const modelCan = (key, state) => { const m = loaded[key]; const c = m && findClip(m.clips, m.cfg, state); return !!(c && c.duration > .1); };

// ---------- furniture models (models/furniture.json: kind -> {file, rotY, fill, height}) ----------
const furnModels = {};
export async function loadFurniture() {
  let list = {};
  try { const r = await fetch('models/furniture.json', {cache: 'no-cache'}); if (r.ok) list = await r.json(); } catch (e) { /* none */ }
  const loader = gltfLoader();
  await Promise.all(Object.entries(list).filter(([k, c]) => !k.startsWith('_') && c && c.file).map(([k, c]) => loader.loadAsync('models/furniture/' + c.file)
    .then(g => { g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); furnModels[k] = {scene: g.scene, cfg: c}; })
    .catch(e => console.warn('Furniture model failed:', k, e))));
}
export const hasFurnModel = kind => !!furnModels[kind];
// a copy of the model fitted into a w x d tile footprint (local x 0..w, z 0..d, front facing +z)
export function makeFurnModel(kind, w, d) {
  const m = furnModels[kind]; if (!m) return null;
  const cfg = m.cfg, obj = m.scene.clone(true), rot = new THREE.Group(), inner = new THREE.Group(), out = new THREE.Group();
  rot.add(obj); inner.add(rot);            // inner scales in room axes, rot turns the model
  rot.rotation.y = (cfg.rotY || 0) * Math.PI / 180;
  let box = new THREE.Box3().setFromObject(rot), size = box.getSize(new THREE.Vector3());
  // long pieces (beds, tables) turn to lie along the long side of their footprint
  if (!cfg.stretch && (size.x > size.z * 1.2) !== (w > d * 1.2) && Math.abs(w - d) > .01) { rot.rotation.y += Math.PI / 2; box = new THREE.Box3().setFromObject(rot); size = box.getSize(new THREE.Vector3()); }
  const fill = cfg.fill || .9;
  let sx, sy, sz;
  if (cfg.stretch) {                       // fill the footprint exactly (squeezes the model a little if needed)
    sx = w * fill / size.x; sz = d * fill / size.z; sy = cfg.height ? cfg.height / size.y : Math.min(sx, sz);
  } else {
    let s = Math.min(w * fill / size.x, d * fill / size.z);
    if (cfg.height) s = Math.min(cfg.height / size.y, w * .98 / size.x, d * .98 / size.z);
    sx = sy = sz = s;
  }
  inner.scale.set(sx, sy, sz);
  const c = box.getCenter(new THREE.Vector3());
  inner.position.set(w / 2 - c.x * sx, -box.min.y * sy + (cfg.lift || 0), d / 2 - c.z * sz);
  out.add(inner);
  if (cfg.stand && cfg.lift) {           // rolling pole stand under a raised device (e.g. a patient monitor)
    const metal = new THREE.MeshStandardMaterial({color: '#9aa3a6', roughness: .4, metalness: .6});
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, cfg.lift, 10), metal); pole.position.set(w / 2, cfg.lift / 2, d / 2); pole.castShadow = true;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .04, 5), metal); base.position.set(w / 2, .05, d / 2); base.castShadow = true;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(.3, .02, .22), metal); plate.position.set(w / 2, cfg.lift - .01, d / 2);
    out.add(pole, base, plate);
  }
  return out;
}

export const hasModel = key => !!loaded[key];

// cfg.anims[name] is a clip name, or {"clip": "...", "once": true} for clips that play once and hold
// their last frame (e.g. "stand_to_sit" used as the "sit" state)
function findClip(clips, cfg, name) {
  let want = cfg.anims && cfg.anims[name];
  if (want && typeof want === 'object') want = want.clip;
  if (want) { const c = clips.find(c => c.name === want); if (c) return c; }
  return clips.find(c => DEFAULT_ANIMS[name] && DEFAULT_ANIMS[name].test(c.name)) || null;
}

// Returns a ready-to-place character: {obj, setState(name), update(dt)}
export function makeModel(key) {
  const m = loaded[key];
  if (!m) return null;
  const cfg = m.cfg;
  const inner = SkeletonUtils.clone(m.scene);
  inner.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  // normalise size: feet on the floor, fixed height
  inner.updateMatrixWorld(true);
  inner.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); o.computeBoundingBox(); } });
  const box = new THREE.Box3().setFromObject(inner, true);
  const h = Math.max(.001, box.max.y - box.min.y);
  const s = (cfg.height || 1.55) / h;
  inner.scale.setScalar(s);
  inner.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
  inner.rotation.y = (cfg.rotY || 0) * Math.PI / 180;
  const obj = new THREE.Group();
  obj.add(inner);
  const mixer = new THREE.AnimationMixer(inner);
  const actions = {};
  for (const n of ['idle', 'walk', 'talk', 'run', 'sit', 'standup']) {
    const c = findClip(m.clips, cfg, n);
    // a clip of one frame is just a pose (often the T-pose), not an animation
    if (c && c.duration > .1) {
      const a = actions[n] = mixer.clipAction(c);
      const w = cfg.anims && cfg.anims[n];
      if ((w && w.once) || n === 'standup') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    }
  }
  if (!actions.idle) actions.idle = actions.talk || actions.walk || (m.clips[0] && mixer.clipAction(m.clips[0]));
  // Sitting without a "Sitting" clip: bend hips and knees by hand on top of the talk/idle clip.
  const bone = re => { let b = null; inner.traverse(o => { if (!b && o.isBone && re.test(o.name)) b = o; }); return b; };
  const hips = bone(/Hips$/), legs = [bone(/LeftUpLeg$/), bone(/RightUpLeg$/)], knees = [bone(/LeftLeg$/), bone(/RightLeg$/)];
  const canSit = hips && legs.every(Boolean) && knees.every(Boolean);
  const baseY = inner.position.y, baseZ = inner.position.z;
  let hipH = 0, thigh = 0;
  if (canSit) {
    obj.updateMatrixWorld(true);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    hipH = hips.getWorldPosition(a).y;
    thigh = legs[0].getWorldPosition(a).distanceTo(knees[0].getWorldPosition(b));
  }
  const bindQ = canSit ? [...legs, ...knees].map(o => o.quaternion.clone()) : [];
  const qx = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
  let cur = null, state = 'idle', pending = null;
  const play = name => {
    const a = actions[name] || (name === 'sit' ? actions.talk || actions.idle : name === 'run' ? actions.walk : actions.idle);
    if (!a || a === cur) return;
    a.reset().fadeIn(.25).play();
    if (cur) cur.fadeOut(.25);
    cur = a;
  };
  // getting up from a chair plays the "standup" clip first, then whatever was asked for
  mixer.addEventListener('finished', e => { if (e.action === actions.standup && pending) { const p = pending; pending = null; play(p); } });
  const setState = name => {
    if (name === state) return;
    const wasSit = state === 'sit';
    state = name;
    if (wasSit && actions.standup && actions.sit) { pending = name; play('standup'); return; }
    if (cur === actions.standup && pending) { pending = name; return; }
    play(name);
  };
  const update = dt => {
    mixer.update(dt);
    const handSit = state === 'sit' && !actions.sit && canSit;
    inner.position.y = handSit ? baseY - (hipH - SEAT_H) : baseY;
    inner.position.z = handSit ? baseZ - thigh * .45 : baseZ;
    if (handSit) {
      legs.forEach((o, i) => o.quaternion.copy(bindQ[i]).multiply(qx.setFromAxisAngle(X, -Math.PI / 2)));
      knees.forEach((o, i) => o.quaternion.copy(bindQ[i + 2]).multiply(qx.setFromAxisAngle(X, Math.PI / 2)));
    }
  };
  setState('idle');
  return {obj, setState, update};
}
