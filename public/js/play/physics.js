// Minimal AABB physics: gravity, axis-separated collision, ledge stepping,
// and falling for unanchored parts.
// TO EXTEND: moving platforms (carry the player by the platform's delta),
// pushable parts, slopes/wedges, or water volumes would plug in here.
import { AVATAR_HEIGHT } from '../core/avatar.js';

export const PLAYER_HALF_W = 0.45;
export const PLAYER_HEIGHT = AVATAR_HEIGHT;
export const STEP_HEIGHT = 0.6; // ledges lower than this are walked up automatically
const EPS = 1e-4;

export function boxOf(data, out = {}) {
  const [x, y, z] = data.position;
  const [w, h, d] = data.size;
  out.minX = x - w / 2; out.maxX = x + w / 2;
  out.minY = y - h / 2; out.maxY = y + h / 2;
  out.minZ = z - d / 2; out.maxZ = z + d / 2;
  return out;
}

/** Player box: feet at pos.y. `grow` expands it (used for touch triggers). */
export function playerBox(pos, grow = 0, out = {}) {
  out.minX = pos.x - PLAYER_HALF_W - grow; out.maxX = pos.x + PLAYER_HALF_W + grow;
  out.minY = pos.y - grow; out.maxY = pos.y + PLAYER_HEIGHT + grow;
  out.minZ = pos.z - PLAYER_HALF_W - grow; out.maxZ = pos.z + PLAYER_HALF_W + grow;
  return out;
}

export function overlaps(a, b) {
  return (
    a.minX < b.maxX - EPS && a.maxX > b.minX + EPS &&
    a.minY < b.maxY - EPS && a.maxY > b.minY + EPS &&
    a.minZ < b.maxZ - EPS && a.maxZ > b.minZ + EPS
  );
}

const tmpBox = {};
const tmpBox2 = {};

function anyOverlap(box, solids) {
  for (const s of solids) if (overlaps(box, s.box)) return true;
  return false;
}

function moveHorizontal(p, axis, amount, solids) {
  if (!amount) return;
  p.pos[axis] += amount;
  const box = playerBox(p.pos, 0, tmpBox);
  for (const s of solids) {
    if (!overlaps(box, s.box)) continue;
    // Auto-step onto low ledges when walking on the ground.
    const rise = s.box.maxY - p.pos.y;
    if (p.groundedPrev && rise > 0 && rise <= STEP_HEIGHT) {
      const oldY = p.pos.y;
      p.pos.y = s.box.maxY;
      if (!anyOverlap(playerBox(p.pos, 0, tmpBox2), solids)) {
        playerBox(p.pos, 0, box);
        continue;
      }
      p.pos.y = oldY;
    }
    const min = axis === 'x' ? s.box.minX : s.box.minZ;
    const max = axis === 'x' ? s.box.maxX : s.box.maxZ;
    p.pos[axis] = amount > 0 ? min - PLAYER_HALF_W : max + PLAYER_HALF_W;
    p.vel[axis] = 0;
    playerBox(p.pos, 0, box);
  }
}

function moveVertical(p, amount, solids) {
  if (!amount) return;
  p.pos.y += amount;
  const box = playerBox(p.pos, 0, tmpBox);
  for (const s of solids) {
    if (!overlaps(box, s.box)) continue;
    if (amount < 0) {
      p.pos.y = s.box.maxY;
      p.grounded = true;
    } else {
      p.pos.y = s.box.minY - PLAYER_HEIGHT; // bonk head
    }
    p.vel.y = 0;
    playerBox(p.pos, 0, box);
  }
}

/**
 * Integrate the player's velocity against solid boxes.
 * p = { pos: Vector3 (feet), vel: Vector3, grounded, groundedPrev }
 */
export function stepPlayer(p, solids, dt) {
  p.groundedPrev = p.grounded;
  p.grounded = false;
  const maxMove = Math.max(Math.abs(p.vel.x), Math.abs(p.vel.y), Math.abs(p.vel.z)) * dt;
  const steps = Math.max(1, Math.ceil(maxMove / 0.3)); // substeps prevent tunnelling
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    moveHorizontal(p, 'x', p.vel.x * h, solids);
    moveHorizontal(p, 'z', p.vel.z * h, solids);
    moveVertical(p, p.vel.y * h, solids);
  }
}

/**
 * Unanchored parts fall with gravity until they land on something solid.
 * entity = { data, box, mesh, vy, asleep }
 */
export function stepUnanchored(dynamics, solids, dt, gravity) {
  for (const e of dynamics) {
    if (e.asleep) continue;
    e.vy = Math.max(e.vy - gravity * dt, -70);
    e.data.position[1] += e.vy * dt;
    boxOf(e.data, e.box);
    // Solid parts and coins land on things; non-colliding parts fall forever.
    if (e.data.canCollide || e.data.type === 'coin') {
      for (const s of solids) {
        if (s === e || !overlaps(e.box, s.box)) continue;
        e.data.position[1] = s.box.maxY + e.data.size[1] / 2;
        e.vy = 0;
        boxOf(e.data, e.box);
      }
    }
    if (e.data.position[1] < -200) {
      e.asleep = true;
      e.mesh.visible = false;
    }
    e.mesh.position.y = e.data.position[1];
  }
}
