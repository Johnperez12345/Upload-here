// World object definitions: the single source of truth for object types, their
// serialized data shape, and how they turn into Three.js meshes.
//
// Serialized object shape (what gets saved to localStorage):
// { id, type, name, position:[x,y,z] (center), size:[w,h,d], color:'#rrggbb', anchored, canCollide }
//
// TO ADD A NEW OBJECT TYPE (e.g. "checkpoint", "speedPad", "movingPlatform"):
//   1. Add an entry to OBJECT_TYPES below.
//   2. Give it a look in buildMesh()/applyDataToMesh().
//   3. Handle its gameplay effect in play/runtime.js -> _checkTriggers().
//   The Studio toolbox picks it up automatically.
import * as THREE from 'three';
import { r2 } from './utils.js';

export const OBJECT_TYPES = {
  part: {
    label: 'Part', short: 'Part', hint: 'Block or platform',
    color: '#a3a2a5', size: [4, 1, 4], anchored: true, canCollide: true,
  },
  spawn: {
    label: 'Spawn Location', short: 'Spawn', hint: 'Where players start',
    color: '#0d69ac', size: [6, 1, 6], anchored: true, canCollide: true,
  },
  kill: {
    label: 'Kill Brick', short: 'Kill', hint: 'Respawns on touch',
    color: '#ed1c24', size: [4, 1, 4], anchored: true, canCollide: true,
  },
  goal: {
    label: 'Goal Pad', short: 'Goal', hint: 'Touch to win',
    color: '#02b875', size: [6, 1, 6], anchored: true, canCollide: true,
  },
  coin: {
    label: 'Coin', short: 'Coin', hint: '+1 score',
    color: '#f5cd30', size: [1.6, 1.6, 1.6], anchored: true, canCollide: false,
  },
};

export const TYPE_KEYS = Object.keys(OBJECT_TYPES);

export function uid(prefix = 'o') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

/** Validate/repair any raw object (e.g. parsed from localStorage) into a clean data object. */
export function normalizeObject(raw) {
  const type = OBJECT_TYPES[raw?.type] ? raw.type : 'part';
  const def = OBJECT_TYPES[type];
  const vec = (v, fallback, min = -1000, max = 1000) =>
    Array.isArray(v) && v.length === 3
      ? v.map((n, i) => {
          const x = Number(n);
          return Number.isFinite(x) ? r2(Math.min(max, Math.max(min, x))) : fallback[i];
        })
      : [...fallback];

  return {
    id: typeof raw?.id === 'string' && raw.id ? raw.id.slice(0, 40) : uid(),
    type,
    name: typeof raw?.name === 'string' && raw.name.trim() ? raw.name.slice(0, 40) : def.label,
    position: vec(raw?.position, [0, def.size[1] / 2, 0]),
    size: vec(raw?.size, def.size, 0.2, 500),
    color: /^#[0-9a-f]{6}$/i.test(raw?.color || '') ? raw.color.toLowerCase() : def.color,
    anchored: typeof raw?.anchored === 'boolean' ? raw.anchored : def.anchored,
    // Coins are always triggers (never solid).
    canCollide: type === 'coin' ? false : typeof raw?.canCollide === 'boolean' ? raw.canCollide : def.canCollide,
  };
}

export function createObjectData(type, overrides = {}) {
  const def = OBJECT_TYPES[type] || OBJECT_TYPES.part;
  return normalizeObject({
    id: uid(),
    type,
    name: def.label,
    position: [0, def.size[1] / 2, 0],
    size: [...def.size],
    color: def.color,
    anchored: def.anchored,
    canCollide: def.canCollide,
    ...overrides,
  });
}

export function cloneObjectData(data) {
  return { ...data, position: [...data.position], size: [...data.size] };
}

// ---------------------------------------------------------------- meshes

const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const EDGE_GEO = new THREE.EdgesGeometry(BOX_GEO);
const COIN_GEO = (() => {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 0.14, 32);
  g.rotateX(Math.PI / 2); // face sideways so it spins like a coin
  return g;
})();
const DECAL_GEO = (() => {
  const g = new THREE.PlaneGeometry(0.72, 0.72);
  g.rotateX(-Math.PI / 2);
  return g;
})();

let spawnTex = null;
function getSpawnTexture() {
  if (spawnTex) return spawnTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,0.95)';
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.lineWidth = 9;
  g.beginPath();
  g.arc(64, 64, 50, 0, Math.PI * 2);
  g.stroke();
  // Four-point star
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 34 : 11;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
  spawnTex = new THREE.CanvasTexture(c);
  spawnTex.colorSpace = THREE.SRGBColorSpace;
  return spawnTex;
}

const noRaycast = () => {};

/** Build a mesh for an object. Box meshes use a unit cube scaled by size. */
export function buildMesh(data) {
  const isCoin = data.type === 'coin';
  const material = new THREE.MeshStandardMaterial({
    roughness: isCoin ? 0.28 : 0.72,
    metalness: isCoin ? 0.65 : 0.04,
  });
  const mesh = new THREE.Mesh(isCoin ? COIN_GEO : BOX_GEO, material);
  mesh.castShadow = true;
  mesh.receiveShadow = !isCoin;

  if (!isCoin) {
    const edges = new THREE.LineSegments(
      EDGE_GEO,
      new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 })
    );
    edges.raycast = noRaycast;
    mesh.add(edges);
  }
  if (data.type === 'spawn') {
    const decal = new THREE.Mesh(
      DECAL_GEO,
      new THREE.MeshBasicMaterial({ map: getSpawnTexture(), transparent: true, depthWrite: false })
    );
    decal.position.y = 0.502;
    decal.raycast = noRaycast;
    mesh.add(decal);
  }

  mesh.userData.objectId = data.id;
  applyDataToMesh(mesh, data);
  return mesh;
}

const GLOW = { kill: 0.85, goal: 0.6, coin: 0.35, spawn: 0.12, part: 0 };

/** Push data (position, size, color, collision look) onto an existing mesh. */
export function applyDataToMesh(mesh, data) {
  mesh.position.set(data.position[0], data.position[1], data.position[2]);
  mesh.scale.set(data.size[0], data.size[1], data.size[2]);
  const m = mesh.material;
  m.color.set(data.color);
  m.emissive.set(data.color);
  m.emissiveIntensity = GLOW[data.type] ?? 0;
  mesh.userData.baseGlow = m.emissiveIntensity;
  // Non-colliding objects look like ghosts so builders can tell them apart.
  const ghost = !data.canCollide && data.type !== 'coin';
  if (m.transparent !== ghost) m.needsUpdate = true;
  m.transparent = ghost;
  m.opacity = ghost ? 0.5 : 1;
  m.depthWrite = !ghost;
}

export function disposeMesh(mesh) {
  mesh.material?.dispose();
  mesh.children.forEach((c) => c.material?.dispose());
}

export function countByType(objects, type) {
  return objects.reduce((n, o) => n + (o.type === type ? 1 : 0), 0);
}
