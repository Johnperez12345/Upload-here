// Shared lighting, sky and renderer setup for the game, the studio and thumbnails.
import * as THREE from 'three';

let skyTexture = null;

function getSkyTexture() {
  if (skyTexture) return skyTexture;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1767c9');
  grad.addColorStop(0.48, '#69b9f2');
  grad.addColorStop(0.82, '#b9e3fb');
  grad.addColorStop(1, '#eaf7ff');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  skyTexture = new THREE.CanvasTexture(c);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  return skyTexture;
}

/**
 * Adds sky, fog and lights to a scene.
 * Extend here for day/night cycles or per-map sky settings (map.settings.sky).
 */
export function addEnvironment(scene, { shadows = true, background = true, fog = true } = {}) {
  if (background) scene.background = getSkyTexture();
  if (fog) scene.fog = new THREE.Fog(0xc9e8fb, 260, 820);

  const hemi = new THREE.HemisphereLight(0xeaf7ff, 0x687b48, 1.85);
  const sun = new THREE.DirectionalLight(0xfff7e8, 2.35);
  sun.position.set(55, 95, 35);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = sun.shadow.camera;
    s.left = -70; s.right = 70; s.top = 70; s.bottom = -70;
    s.near = 1; s.far = 260;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(hemi, sun, sun.target);
  return { hemi, sun };
}

export function createRenderer(options = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', ...options });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  return renderer;
}
