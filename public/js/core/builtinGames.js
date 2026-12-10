// Pre-built "Discover" games. Maps are generated procedurally (deterministically)
// so they stay small and easy to tweak. TO ADD A GAME: write a builder function
// returning objects and append it to BUILTIN_GAMES.
//
// Physics reference (see play/runtime.js CONFIG): jump height ~3.3 units,
// max horizontal jump distance ~6.5 units at full run speed.
import * as THREE from 'three';
import { createObjectData as make } from './objects.js';
import { r2 } from './utils.js';

const hsl = (h, s, l) => '#' + new THREE.Color().setHSL(h, s, l).getHexString();

function obbyTower() {
  const objs = [];
  const R = 9;          // spiral radius
  const N = 22;         // number of steps
  const RISE = 1.2;     // height gained per step
  const TURN = 0.55;    // radians per step

  objs.push(make('kill', { name: 'Lava Floor', position: [0, -8, 0], size: [70, 1, 70], color: '#ff4a1c' }));

  const sa = -0.85;
  objs.push(make('spawn', { position: [r2(Math.cos(sa) * R), 0, r2(Math.sin(sa) * R)], size: [6, 1, 6] }));

  let lastY = 0;
  for (let i = 0; i < N; i++) {
    const a = i * TURN;
    const x = r2(Math.cos(a) * R);
    const z = r2(Math.sin(a) * R);
    const y = r2(1.2 + i * RISE);
    lastY = y;
    const color = hsl((i / N) * 0.8, 0.75, 0.58);
    if (i % 5 === 4) {
      // Wider step with a kill brick in the middle: land on the edges!
      objs.push(make('part', { name: `Step ${i + 1}`, position: [x, y, z], size: [4.2, 1, 4.2], color }));
      objs.push(make('kill', { name: 'Hazard', position: [x, r2(y + 0.15), z], size: [1.6, 1.2, 1.6] }));
    } else {
      objs.push(make('part', { name: `Step ${i + 1}`, position: [x, y, z], size: [3, 1, 3], color }));
    }
    if (i % 3 === 1) objs.push(make('coin', { position: [x, r2(y + 2.2), z] }));
  }

  // Central tower with the goal on top.
  const goalBottom = lastY + 0.5;
  const floorTop = -7.5;
  const h = r2(goalBottom - floorTop);
  objs.push(make('part', { name: 'Tower', position: [0, r2(floorTop + h / 2), 0], size: [5, h, 5], color: '#475569' }));
  objs.push(make('goal', { position: [0, r2(lastY + 1), 0], size: [7, 1, 7] }));
  return objs;
}

function coinArena() {
  const objs = [];
  objs.push(make('part', { name: 'Arena Floor', position: [0, -0.5, 0], size: [64, 1, 64], color: '#3b4a63' }));
  const wall = { color: '#5b6b86' };
  objs.push(make('part', { name: 'Wall N', position: [0, 2, -32.5], size: [66, 4, 1], ...wall }));
  objs.push(make('part', { name: 'Wall S', position: [0, 2, 32.5], size: [66, 4, 1], ...wall }));
  objs.push(make('part', { name: 'Wall E', position: [32.5, 2, 0], size: [1, 4, 64], ...wall }));
  objs.push(make('part', { name: 'Wall W', position: [-32.5, 2, 0], size: [1, 4, 64], ...wall }));
  objs.push(make('spawn', { position: [0, 0.25, 0], size: [6, 0.5, 6] }));

  // Ring of coins around spawn
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    objs.push(make('coin', { position: [r2(Math.cos(a) * 11), 1.5, r2(Math.sin(a) * 11)] }));
  }

  // Corner staircases with a coin on top
  const corners = [[20, 20], [-20, 20], [20, -20], [-20, -20]];
  corners.forEach(([cx, cz], ci) => {
    const color = hsl(0.08 + ci * 0.22, 0.7, 0.55);
    const sx = Math.sign(cx);
    const sz = Math.sign(cz);
    for (let s = 0; s < 3; s++) {
      const h = 1.5 * (s + 1);
      const off = 4 * (2 - s);
      objs.push(make('part', { name: `Stair ${ci + 1}.${s + 1}`, position: [cx - sx * off * 0.5, h / 2, cz - sz * off * 0.5], size: [4, h, 4], color }));
    }
    objs.push(make('coin', { position: [cx, 6.2, cz] }));
  });

  // Lava strips
  objs.push(make('kill', { name: 'Lava Strip', position: [0, 0.15, 19], size: [14, 0.3, 2] }));
  objs.push(make('kill', { name: 'Lava Strip', position: [0, 0.15, -19], size: [14, 0.3, 2] }));
  objs.push(make('kill', { name: 'Lava Strip', position: [19, 0.15, 0], size: [2, 0.3, 14] }));
  objs.push(make('kill', { name: 'Lava Strip', position: [-19, 0.15, 0], size: [2, 0.3, 14] }));

  // Floating centre platform reached by a pillar step
  objs.push(make('part', { name: 'Pillar Step', position: [7, 1.25, 0], size: [3, 2.5, 3], color: '#a855f7' }));
  objs.push(make('coin', { position: [7, 4, 0] }));
  objs.push(make('part', { name: 'Sky Platform', position: [0, 4.5, 0], size: [6, 1, 6], color: '#22d3ee' }));
  objs.push(make('coin', { position: [-1.6, 6.4, 0] }));
  objs.push(make('coin', { position: [1.6, 6.4, 0] }));
  objs.push(make('coin', { position: [0, 6.4, -1.8] }));
  return objs;
}

function lavaSprint() {
  const objs = [];
  objs.push(make('kill', { name: 'Lava Sea', position: [0, -5, -48], size: [40, 1, 130], color: '#ff5a1f' }));
  objs.push(make('spawn', { position: [0, 0, 0], size: [6, 1, 6] }));
  const N = 14;
  let z = 0;
  let y = 0;
  let x = 0;
  for (let i = 0; i < N; i++) {
    z = -8 - i * 6.5;
    x = r2(Math.sin(i * 0.9) * 3);
    y = r2(Math.floor(i / 3) * 0.8);
    const beam = i % 4 === 2;
    const spiked = i % 4 === 3;
    const color = hsl(0.55 + (i / N) * 0.3, 0.7, 0.6);
    objs.push(make('part', {
      name: beam ? `Beam ${i + 1}` : `Hop ${i + 1}`,
      position: [x, y, z],
      size: beam ? [1.4, 1, 6] : spiked ? [4, 1, 4] : [3, 1, 3],
      color,
    }));
    // Spike block on one side of a wider hop: land on the safe side.
    if (spiked) objs.push(make('kill', { name: 'Spike Block', position: [r2(x + (i % 8 === 3 ? 1.2 : -1.2)), r2(y + 1.1), z], size: [1.6, 1.2, 1.6] }));
    if (i % 2 === 0) objs.push(make('coin', { position: [x, r2(y + 2), z] }));
  }
  objs.push(make('goal', { position: [x, y, r2(z - 8)], size: [8, 1, 8] }));
  return objs;
}

export const BUILTIN_GAMES = [
  {
    id: 'builtin-obby-tower',
    title: 'Obby Parkour Tower',
    description: 'Spiral up a rainbow tower above a lava floor. Dodge the hazards and reach the goal on top.',
    tag: 'Parkour',
    author: 'BlockForge',
    builtin: true,
    objects: obbyTower(),
  },
  {
    id: 'builtin-coin-arena',
    title: 'Coin Collector Arena',
    description: 'Grab every coin in the arena, from corner staircases to the sky platform. Watch the lava strips.',
    tag: 'Collect',
    author: 'BlockForge',
    builtin: true,
    objects: coinArena(),
  },
  {
    id: 'builtin-lava-sprint',
    title: 'Lava Leap Sprint',
    description: 'A fast run across floating hops and narrow beams. Sidestep the spike blocks and race the clock.',
    tag: 'Speedrun',
    author: 'BlockForge',
    builtin: true,
    objects: lavaSprint(),
  },
];
