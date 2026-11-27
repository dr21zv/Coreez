// Loads optional 3D character models listed in models/models.json.
// Until a character has a model, the game shows that friend's 2D drawing in the 3D world.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const loaded = {};          // key -> {scene, clips, cfg}
const DEFAULT_ANIMS = {idle: /idle|stand/i, walk: /walk/i, talk: /talk/i, run: /run/i, sit: /sit/i};
const SEAT_H = .5;   // chair seat height in the game world

export async function loadModels(onProgress) {
  let manifest = {};
  try {
    const r = await fetch('models/models.json', {cache: 'no-cache'});
    if (r.ok) manifest = await r.json();
  } catch (e) { /* no manifest: everyone uses drawings */ }
  const keys = Object.keys(manifest).filter(k => !k.startsWith('_') && manifest[k] && manifest[k].file);
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(keys.map(k => new Promise(res => {
    loader.load('models/' + manifest[k].file, g => {
      lockRoot(g.scene, g.animations || []);
      loaded[k] = {scene: g.scene, clips: g.animations || [], cfg: manifest[k]};
      onProgress && onProgress(++done, keys.length); res();
    }, undefined, err => {
      console.warn('Model failed to load:', k, err);
      onProgress && onProgress(++done, keys.length); res();
    });
  })));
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

export const hasModel = key => !!loaded[key];

function findClip(clips, cfg, name) {
  const want = cfg.anims && cfg.anims[name];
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
  for (const n of ['idle', 'walk', 'talk', 'run', 'sit']) {
    const c = findClip(m.clips, cfg, n);
    // a clip of one frame is just a pose (often the T-pose), not an animation
    if (c && c.duration > .1) actions[n] = mixer.clipAction(c);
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
  let cur = null, state = 'idle';
  const setState = name => {
    state = name;
    const a = actions[name] || (name === 'sit' ? actions.talk || actions.idle : actions.idle);
    if (!a || a === cur) return;
    a.reset().fadeIn(.2).play();
    if (cur) cur.fadeOut(.2);
    cur = a;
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
