// Renders game thumbnails and avatar previews with ONE shared offscreen renderer,
// so the lobby doesn't spawn a WebGL context per card.
import * as THREE from 'three';
import { buildMesh, disposeMesh, normalizeObject } from './objects.js';
import { addEnvironment } from './environment.js';
import { createAvatar } from './avatar.js';

let renderer = null;
let failed = false;
const cache = new Map();

function getRenderer(w, h) {
  if (failed) return null;
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1);
    } catch {
      failed = true;
      return null;
    }
  }
  renderer.setSize(w, h, false);
  return renderer;
}

/** Returns a data URL for a map's thumbnail (cached per id + updatedAt). */
export function renderMapThumbnail(map, w = 480, h = 270) {
  const key = `${map.id}:${map.updatedAt || 0}:${map.objects.length}`;
  if (cache.has(key)) return cache.get(key);
  const r = getRenderer(w, h);
  if (!r) return null;

  const scene = new THREE.Scene();
  addEnvironment(scene, { shadows: false, fog: false });
  const meshes = [];
  const focusBox = new THREE.Box3();
  const allBox = new THREE.Box3();
  for (const raw of map.objects) {
    const data = normalizeObject(raw);
    const mesh = buildMesh(data);
    scene.add(mesh);
    meshes.push(mesh);
    mesh.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(mesh);
    allBox.union(b);
    // Ignore giant floors when framing so the interesting parts fill the shot.
    if (data.size[0] * data.size[2] < 2500) focusBox.union(b);
  }
  const box = focusBox.isEmpty() ? allBox : focusBox;
  const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 3000);
  if (box.isEmpty()) {
    camera.position.set(12, 10, 12);
    camera.lookAt(0, 0, 0);
  } else {
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const dist = Math.max(8, sphere.radius / Math.sin(THREE.MathUtils.degToRad(20))) * 0.82;
    const dir = new THREE.Vector3(1, 0.75, 1.15).normalize();
    camera.position.copy(sphere.center).addScaledVector(dir, dist);
    camera.lookAt(sphere.center);
  }
  r.render(scene, camera);
  const url = r.domElement.toDataURL('image/jpeg', 0.85);
  meshes.forEach(disposeMesh);
  cache.set(key, url);
  return url;
}

/** Returns a transparent PNG data URL of the avatar. */
export function renderAvatarPreview(cfg, w = 320, h = 380) {
  const r = getRenderer(w, h);
  if (!r) return null;
  const scene = new THREE.Scene();
  addEnvironment(scene, { shadows: false, fog: false, background: false });
  const avatar = createAvatar(cfg);
  avatar.group.rotation.y = -0.45;
  scene.add(avatar.group);
  const camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 100);
  camera.position.set(0, 2.1, 6.4);
  camera.lookAt(0, 1.45, 0);
  r.setClearColor(0x000000, 0);
  r.render(scene, camera);
  const url = r.domElement.toDataURL('image/png');
  avatar.dispose();
  return url;
}
