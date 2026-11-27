// Loads optional 3D character models listed in models/models.json.
// Until a character has a model, the game shows that friend's 2D drawing in the 3D world.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const loaded = {};          // key -> {scene, clips, cfg}
const DEFAULT_ANIMS = {idle: /idle|stand/i, walk: /walk/i, talk: /talk/i, run: /run/i};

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
      loaded[k] = {scene: g.scene, clips: g.animations || [], cfg: manifest[k]};
      onProgress && onProgress(++done, keys.length); res();
    }, undefined, err => {
      console.warn('Model failed to load:', k, err);
      onProgress && onProgress(++done, keys.length); res();
    });
  })));
  return Object.keys(loaded);
}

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
  const box = new THREE.Box3().setFromObject(inner);
  const h = Math.max(.001, box.max.y - box.min.y);
  const s = (cfg.height || 1.55) / h;
  inner.scale.setScalar(s);
  inner.position.set(-(box.min.x + box.max.x) / 2 * s, -box.min.y * s, -(box.min.z + box.max.z) / 2 * s);
  inner.rotation.y = (cfg.rotY || 0) * Math.PI / 180;
  const obj = new THREE.Group();
  obj.add(inner);
  const mixer = new THREE.AnimationMixer(inner);
  const actions = {};
  for (const n of ['idle', 'walk', 'talk', 'run']) {
    const c = findClip(m.clips, cfg, n);
    if (c) actions[n] = mixer.clipAction(c);
  }
  if (!actions.idle && m.clips[0]) actions.idle = mixer.clipAction(m.clips[0]);
  let cur = null;
  const setState = name => {
    const a = actions[name] || actions.idle;
    if (!a || a === cur) return;
    a.reset().fadeIn(.2).play();
    if (cur) cur.fadeOut(.2);
    cur = a;
  };
  setState('idle');
  return {obj, setState, update: dt => mixer.update(dt)};
}
