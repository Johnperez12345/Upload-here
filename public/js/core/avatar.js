// Customizable blocky avatar: building, animating and disposing it.
// TO ADD MORE CUSTOMIZATION: add a field to DEFAULT_AVATAR + sanitizeAvatar(),
// render it in createAvatar(), and add a control in the avatar modal (main.js).
import * as THREE from 'three';

export const DEFAULT_AVATAR = {
  name: 'Builder',
  skin: '#f2c99b',
  shirt: '#0d69ac',
  pants: '#202b3a',
  accessory: 'cap',
};

export const AVATAR_SWATCHES = {
  skin: ['#f8d7b5', '#f2c99b', '#d9a16e', '#b8794d', '#8d5524', '#5c3a1e'],
  shirt: ['#0d69ac', '#0055bf', '#00a2ff', '#02b875', '#ed1c24', '#f5cd30', '#ffffff', '#333333'],
  pants: ['#202b3a', '#343434', '#1e3a8a', '#14532d', '#7c2d12', '#e5e7eb', '#111827'],
};

export const ACCESSORIES = [
  { id: 'none', label: 'None' },
  { id: 'cap', label: 'Cap' },
  { id: 'crown', label: 'Crown' },
  { id: 'headset', label: 'Headset' },
];

const hex = (c, fallback) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : fallback);

export function sanitizeAvatar(cfg = {}) {
  const name = typeof cfg.name === 'string' && cfg.name.trim() ? cfg.name.trim().slice(0, 20) : DEFAULT_AVATAR.name;
  return {
    name,
    skin: hex(cfg.skin, DEFAULT_AVATAR.skin),
    shirt: hex(cfg.shirt, DEFAULT_AVATAR.shirt),
    pants: hex(cfg.pants, DEFAULT_AVATAR.pants),
    accessory: ACCESSORIES.some((a) => a.id === cfg.accessory) ? cfg.accessory : DEFAULT_AVATAR.accessory,
  };
}

let faceTex = null;
function getFaceTexture() {
  if (faceTex) return faceTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1a1a22';
  g.beginPath(); g.ellipse(44, 54, 8, 13, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(84, 54, 8, 13, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(46, 49, 3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(86, 49, 3, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1a1a22';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath(); g.arc(64, 74, 20, 0.18 * Math.PI, 0.82 * Math.PI); g.stroke();
  faceTex = new THREE.CanvasTexture(c);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  return faceTex;
}

/** Avatar height used by physics (feet at y=0, top of head ~2.75). */
export const AVATAR_HEIGHT = 2.75;

/**
 * Creates the avatar. The group's origin is at the feet; it faces +Z.
 * Returns { group, animate(dt, speed, grounded), dispose() }.
 */
export function createAvatar(input) {
  const cfg = sanitizeAvatar(input);
  const group = new THREE.Group();
  group.name = 'Avatar';
  const geos = [];
  const mats = [];

  const mat = (color, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.04, ...extra });
    mats.push(m);
    return m;
  };
  const box = (w, h, d, m) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const skin = mat(cfg.skin);
  const shirt = mat(cfg.shirt);
  const pants = mat(cfg.pants);

  // Limbs hang from a pivot so they can swing.
  const limb = (x, y, m, w, sleeve) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = box(w, 1, 0.5, m);
    mesh.position.y = -0.5;
    pivot.add(mesh);
    if (sleeve) {
      const s = box(w + 0.02, 0.36, 0.52, shirt);
      s.position.y = -0.17;
      pivot.add(s);
    }
    group.add(pivot);
    return pivot;
  };

  const legL = limb(-0.25, 1.0, pants, 0.48, false);
  const legR = limb(0.25, 1.0, pants, 0.48, false);
  const torso = box(1.0, 1.0, 0.52, shirt);
  torso.position.y = 1.5;
  group.add(torso);
  const armL = limb(-0.74, 2.0, skin, 0.46, true);
  const armR = limb(0.74, 2.0, skin, 0.46, true);

  const head = new THREE.Group();
  head.position.y = 2.38;
  group.add(head);
  head.add(box(0.74, 0.74, 0.74, skin));
  const faceGeo = new THREE.PlaneGeometry(0.7, 0.7);
  geos.push(faceGeo);
  const faceMat = mat('#ffffff', { map: getFaceTexture(), transparent: true, roughness: 0.8 });
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.z = 0.372;
  head.add(face);

  // Accessories
  if (cfg.accessory === 'cap') {
    const capMat = mat(cfg.shirt, { roughness: 0.7 });
    const top = box(0.8, 0.22, 0.8, capMat);
    top.position.y = 0.43;
    const brim = box(0.74, 0.06, 0.4, capMat);
    brim.position.set(0, 0.34, 0.52);
    head.add(top, brim);
  } else if (cfg.accessory === 'crown') {
    const gold = mat('#ffcf3a', { metalness: 0.8, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.4 });
    const ringGeo = new THREE.CylinderGeometry(0.42, 0.4, 0.22, 8, 1, true);
    geos.push(ringGeo);
    gold.side = THREE.DoubleSide;
    const ring = new THREE.Mesh(ringGeo, gold);
    ring.position.y = 0.48;
    head.add(ring);
    const spikeGeo = new THREE.ConeGeometry(0.08, 0.2, 4);
    geos.push(spikeGeo);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const spike = new THREE.Mesh(spikeGeo, gold);
      spike.position.set(Math.cos(a) * 0.4, 0.68, Math.sin(a) * 0.4);
      head.add(spike);
    }
  } else if (cfg.accessory === 'headset') {
    const dark = mat('#111827');
    const accent = mat(cfg.shirt, { emissive: cfg.shirt, emissiveIntensity: 0.4 });
    const band = box(0.86, 0.1, 0.18, dark);
    band.position.y = 0.45;
    const cupL = box(0.14, 0.34, 0.34, accent);
    cupL.position.x = -0.43;
    const cupR = box(0.14, 0.34, 0.34, accent);
    cupR.position.x = 0.43;
    head.add(band, cupL, cupR);
  }

  let phase = 0;
  let idlePhase = 0;
  const lerpRot = (obj, target, k) => { obj.rotation.x += (target - obj.rotation.x) * k; };

  /** Procedural idle, walk/run and jump poses for the block avatar. */
  function animate(dt, speed, grounded) {
    const k = Math.min(1, dt * 14);
    const amount = Math.min(speed / 13, 1);
    if (grounded && amount > 0.04) {
      phase += dt * (7 + 8 * amount);
      const stride = Math.sin(phase) * (0.72 + amount * 0.16);
      lerpRot(legL, stride, k); lerpRot(legR, -stride, k);
      lerpRot(armL, -stride * 0.82, k); lerpRot(armR, stride * 0.82, k);
      group.position.y = Math.abs(Math.sin(phase * 2)) * 0.055 * amount;
    } else if (grounded) {
      idlePhase += dt;
      lerpRot(legL, 0, k); lerpRot(legR, 0, k);
      lerpRot(armL, Math.sin(idlePhase * 1.7) * 0.025, k);
      lerpRot(armR, -Math.sin(idlePhase * 1.7) * 0.025, k);
      group.position.y = Math.sin(idlePhase * 2) * 0.018;
    } else {
      group.position.y = 0;
      lerpRot(legL, 0.28, k); lerpRot(legR, -0.18, k);
      lerpRot(armL, -2.35, k); lerpRot(armR, -2.35, k);
    }
  }

  function dispose() {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }

  return { group, animate, dispose, config: cfg };
}
