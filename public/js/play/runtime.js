// GameRuntime: runs one map in Play or Test mode — world, avatar, physics,
// triggers (kill / goal / coin), third-person camera and HUD.
import * as THREE from 'three';
import { buildMesh, disposeMesh, normalizeObject } from '../core/objects.js';
import { addEnvironment, createRenderer } from '../core/environment.js';
import { createAvatar } from '../core/avatar.js';
import { recordBestTime } from '../core/storage.js';
import { esc, clamp, formatTime } from '../core/utils.js';
import { InputController } from './input.js';
import { boxOf, playerBox, overlaps, stepPlayer, stepUnanchored } from './physics.js';

// Tune the feel of the game here.
export const CONFIG = {
  walkSpeed: 12.5,
  jumpVelocity: 20,
  gravity: 52,
  fallLimit: -20,      // respawn below this Y
  respawnDelay: 0.9,   // seconds
  camDistance: 11.5,
  camMin: 3.5,
  camMax: 28,
};

const tmpBox = {};

export class GameRuntime {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.root  container that becomes the fullscreen game view
   * @param {object} opts.map        { id, title, objects }
   * @param {object} opts.avatar     avatar config
   * @param {'play'|'test'} opts.mode
   * @param {() => void} opts.onExit
   */
  constructor({ root, map, avatar, mode = 'play', onExit }) {
    this.root = root;
    this.map = map;
    this.avatarCfg = avatar;
    this.mode = mode;
    this.onExit = onExit;
    this.player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), grounded: false, groundedPrev: false, facing: 0 };
    this.cam = { yaw: 0, pitch: 0.38, dist: CONFIG.camDistance, smooth: CONFIG.camDistance };
    this.state = { time: 0, coins: 0, dead: false, deadTimer: 0, won: false };
    this.raycaster = new THREE.Raycaster();
    this._tick = this._tick.bind(this);
    this._hudCache = {};
  }

  start() {
    this._buildDom();
    this._buildScene();
    this.input = new InputController({ canvas: this.canvas, overlay: this.hud });
    this.input.onKey = (code) => { if (code === 'Escape') this.exit(); };
    if (this.input.isTouch) this.hud.querySelector('[data-hint]').hidden = true;
    this.reset();
    this._aimCameraAtObjective();
    this.clock = new THREE.Clock();
    this._raf = requestAnimationFrame(this._tick);
  }

  // ------------------------------------------------------------------ setup
  _buildDom() {
    const test = this.mode === 'test';
    this.root.innerHTML = `
      <div class="game-shell">
        <canvas class="game-canvas" aria-label="3D game view"></canvas>
        <div class="game-hud">
          <div class="hud-top">
            <button type="button" class="hud-btn interactive ${test ? 'hud-btn-stop' : ''}" data-action="exit">
              ${test
                ? '<svg viewBox="0 0 24 24" class="w-4 h-4" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg><span>Stop Testing</span>'
                : '<svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg><span>Leave</span>'}
            </button>
            <div class="hud-title"><span class="truncate">${esc(this.map.title || 'Untitled World')}</span>${test ? '<span class="hud-badge">TEST</span>' : ''}</div>
            <div class="hud-stats">
              <div class="hud-stat" data-coin-stat><span class="coin-dot"></span><span data-coins>0</span></div>
              <div class="hud-stat"><svg viewBox="0 0 24 24" class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg><span data-time>0:00.0</span></div>
            </div>
          </div>
          <div class="hud-objective" data-objective></div>
          <div class="hud-toast" data-toast></div>
          <div class="hud-hint" data-hint>WASD / Arrows move · Space jump · Drag to look · Scroll to zoom · Esc to leave</div>
          <div class="hud-flash" data-flash></div>
          <div class="win-overlay interactive" data-win hidden></div>
        </div>
      </div>`;
    this.canvas = this.root.querySelector('canvas');
    this.hud = this.root.querySelector('.game-hud');
    this.el = {
      coins: this.hud.querySelector('[data-coins]'),
      coinStat: this.hud.querySelector('[data-coin-stat]'),
      time: this.hud.querySelector('[data-time]'),
      toast: this.hud.querySelector('[data-toast]'),
      objective: this.hud.querySelector('[data-objective]'),
      flash: this.hud.querySelector('[data-flash]'),
      win: this.hud.querySelector('[data-win]'),
    };
    this._onClick = (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'exit') this.exit();
      if (btn.dataset.action === 'again') this.reset();
    };
    this.root.addEventListener('click', this._onClick);
  }

  _buildScene() {
    this.renderer = createRenderer({ canvas: this.canvas });
    this.scene = new THREE.Scene();
    const env = addEnvironment(this.scene, { shadows: true });
    this.sun = env.sun;
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 1200);

    // Entities: runtime copies of map objects (mutations never touch the saved map).
    this.entities = (this.map.objects || []).map((raw) => {
      const data = normalizeObject(raw);
      const mesh = buildMesh(data);
      this.scene.add(mesh);
      return { data, mesh, box: boxOf(data), vy: 0, asleep: false, collected: false, startY: data.position[1] };
    });
    this.solids = this.entities.filter((e) => e.data.canCollide);
    this.dynamics = this.entities.filter((e) => !e.data.anchored);
    this.kills = this.entities.filter((e) => e.data.type === 'kill');
    this.goals = this.entities.filter((e) => e.data.type === 'goal');
    this.coins = this.entities.filter((e) => e.data.type === 'coin');
    this.spawns = this.entities.filter((e) => e.data.type === 'spawn');
    this.cameraBlockers = this.solids.map((e) => e.mesh);

    // Win rule: touch a Goal Pad. Maps without goals but with coins are won by collecting them all.
    // TO ADD WIN RULES (timers, checkpoints, teams): extend this + _checkTriggers().
    this.winByCoins = this.goals.length === 0 && this.coins.length > 0;

    this.avatar = createAvatar(this.avatarCfg);
    this.scene.add(this.avatar.group);

    this._resizeObserver = new ResizeObserver(() => this._resize());
    this._resizeObserver.observe(this.root);
    this._resize();
  }

  _resize() {
    const w = this.root.clientWidth || window.innerWidth;
    const h = this.root.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 75 : 65; // wider view in portrait
    this.camera.updateProjectionMatrix();
  }

  _aimCameraAtObjective() {
    const targets = this.goals.length ? this.goals : this.coins;
    if (!targets.length) return;
    let x = 0, z = 0;
    targets.forEach((t) => { x += t.data.position[0]; z += t.data.position[2]; });
    const dx = x / targets.length - this.player.pos.x;
    const dz = z / targets.length - this.player.pos.z;
    if (Math.hypot(dx, dz) < 0.5) return;
    this.cam.yaw = Math.atan2(-dx, -dz);
    this.player.facing = Math.atan2(dx, dz);
  }

  // --------------------------------------------------------------- game flow
  /** Full restart: coins back, timer reset, unanchored parts back in place. */
  reset() {
    this.state = { time: 0, coins: 0, dead: false, deadTimer: 0, won: false };
    for (const e of this.entities) {
      e.collected = false;
      e.mesh.visible = true;
      e.mesh.scale.set(e.data.size[0], e.data.size[1], e.data.size[2]);
      if (!e.data.anchored) {
        e.data.position[1] = e.startY;
        e.vy = 0;
        e.asleep = false;
        e.mesh.position.y = e.startY;
        boxOf(e.data, e.box);
      }
    }
    this.el.win.hidden = true;
    this.el.win.innerHTML = '';
    this.respawn();
    this._showObjective();
  }

  respawn() {
    const p = this.player;
    if (this.spawns.length) {
      const s = this.spawns[Math.floor(Math.random() * this.spawns.length)].data;
      p.pos.set(s.position[0], s.position[1] + s.size[1] / 2 + 0.02, s.position[2]);
    } else {
      p.pos.set(0, 10, 0);
    }
    p.vel.set(0, 0, 0);
    p.grounded = false;
    this.state.dead = false;
    this.avatar.group.visible = true;
    this.avatar.group.scale.setScalar(1);
    this.avatar.group.rotation.set(0, p.facing, 0);
  }

  die(reason) {
    if (this.state.dead || this.state.won) return;
    this.state.dead = true;
    this.state.deadTimer = CONFIG.respawnDelay;
    this._flash('kill');
    this._toast(reason === 'fall' ? 'You fell! Respawning…' : 'Wiped out! Respawning…');
  }

  win() {
    if (this.state.won) return;
    this.state.won = true;
    this._flash('win');
    const t = this.state.time;
    let bestLine = '';
    if (this.mode === 'play' && this.map.id) {
      const { best, isNew } = recordBestTime(this.map.id, t);
      bestLine = isNew
        ? '<div class="win-best is-new">New best time!</div>'
        : `<div class="win-best">Best: ${formatTime(best)}</div>`;
    }
    const exitLabel = this.mode === 'test' ? 'Back to Studio' : 'Back to Lobby';
    this.el.win.innerHTML = `
      <div class="win-card">
        <div class="win-burst" aria-hidden="true"></div>
        <div class="win-kicker">${this.mode === 'test' ? 'Test run complete' : 'Level complete'}</div>
        <h2 class="win-title">You Win!</h2>
        <div class="win-stats">
          <div><span>Time</span><strong>${formatTime(t)}</strong></div>
          <div><span>Coins</span><strong>${this.state.coins}${this.coins.length ? ` / ${this.coins.length}` : ''}</strong></div>
        </div>
        ${bestLine}
        <div class="win-actions">
          <button type="button" class="btn-primary" data-action="again">Play Again</button>
          <button type="button" class="btn-ghost" data-action="exit">${exitLabel}</button>
        </div>
      </div>`;
    this.el.win.hidden = false;
  }

  exit() {
    if (this._exiting) return;
    this._exiting = true;
    this.onExit?.();
  }

  // ------------------------------------------------------------------ loop
  _tick() {
    this._raf = requestAnimationFrame(this._tick);
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    this._update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _update(dt) {
    const st = this.state;
    const p = this.player;
    this.elapsed = (this.elapsed || 0) + dt;

    this._animateWorld(dt);
    if (this.dynamics.length) stepUnanchored(this.dynamics, this.solids, dt, CONFIG.gravity);

    // Camera look input
    const look = this.input.consumeLook();
    this.cam.yaw -= look.dx * 0.0052;
    this.cam.pitch = clamp(this.cam.pitch + look.dy * 0.0042, -0.28, 1.18);
    this.cam.dist = clamp(this.cam.dist + this.input.consumeZoom() * 1.3, CONFIG.camMin, CONFIG.camMax);

    if (st.dead) {
      st.deadTimer -= dt;
      const g = this.avatar.group;
      g.rotation.y += dt * 14;
      g.scale.setScalar(Math.max(0.05, st.deadTimer / CONFIG.respawnDelay));
      if (st.deadTimer <= 0) this.respawn();
    } else {
      if (!st.won) st.time += dt;
      const move = st.won ? { x: 0, y: 0 } : this.input.getMove();
      const sy = Math.sin(this.cam.yaw);
      const cy = Math.cos(this.cam.yaw);
      // forward = (-sin yaw, -cos yaw), right = (cos yaw, -sin yaw)
      const wishX = (-sy * move.y + cy * move.x) * CONFIG.walkSpeed;
      const wishZ = (-cy * move.y - sy * move.x) * CONFIG.walkSpeed;
      const accel = p.grounded ? 19 : 8;
      const k = Math.min(1, accel * dt);
      p.vel.x += (wishX - p.vel.x) * k;
      p.vel.z += (wishZ - p.vel.z) * k;
      if (!st.won && this.input.jump && p.grounded) {
        p.vel.y = CONFIG.jumpVelocity;
        p.grounded = false;
      }
      p.vel.y = Math.max(p.vel.y - CONFIG.gravity * dt, -70);
      stepPlayer(p, this.solids, dt);

      if (Math.hypot(wishX, wishZ) > 0.5) {
        const target = Math.atan2(wishX, wishZ);
        let diff = target - p.facing;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        p.facing += diff * Math.min(1, dt * 16);
      }
      this.avatar.group.rotation.set(0, p.facing, 0);
      this.avatar.animate(dt, Math.hypot(p.vel.x, p.vel.z), p.grounded);

      if (!st.won) this._checkTriggers();
    }

    this.avatar.group.position.copy(p.pos);
    this._updateCamera(dt);
    this.sun.position.set(p.pos.x + 40, p.pos.y + 80, p.pos.z + 25);
    this.sun.target.position.copy(p.pos);
    this._updateHud();
  }

  /** Touch triggers. TO ADD MECHANICS: checkpoints, speed pads, teleporters go here. */
  _checkTriggers() {
    const p = this.player;
    const touch = playerBox(p.pos, 0.06, tmpBox);

    if (p.pos.y < CONFIG.fallLimit) return this.die('fall');
    for (const k of this.kills) {
      if (k.mesh.visible && overlaps(touch, k.box)) return this.die('kill');
    }
    for (const c of this.coins) {
      if (!c.collected && overlaps(touch, c.box)) {
        c.collected = true;
        c.popTime = 0.25;
        this.state.coins += 1;
        this.el.coinStat.classList.remove('pulse');
        void this.el.coinStat.offsetWidth; // restart CSS animation
        this.el.coinStat.classList.add('pulse');
        if (this.winByCoins && this.state.coins >= this.coins.length) return this.win();
      }
    }
    for (const g of this.goals) {
      if (overlaps(touch, g.box)) return this.win();
    }
  }

  _animateWorld(dt) {
    const t = this.elapsed;
    for (const c of this.coins) {
      if (c.collected) {
        if (c.popTime > 0) {
          c.popTime -= dt;
          const s = 1 + (0.25 - c.popTime) * 4;
          c.mesh.scale.set(c.data.size[0] * s, c.data.size[1] * s, c.data.size[2] * s);
          c.mesh.position.y += dt * 6;
          if (c.popTime <= 0) c.mesh.visible = false;
        }
        continue;
      }
      c.mesh.rotation.y += dt * 2.6;
      c.mesh.position.y = c.data.position[1] + Math.sin(t * 2.5 + c.data.position[0]) * 0.18;
    }
    const pulse = 0.75 + Math.sin(t * 5) * 0.25;
    for (const k of this.kills) k.mesh.material.emissiveIntensity = k.mesh.userData.baseGlow * pulse;
    for (const g of this.goals) g.mesh.material.emissiveIntensity = g.mesh.userData.baseGlow * (0.8 + Math.sin(t * 3) * 0.2);
  }

  _updateCamera(dt) {
    const target = new THREE.Vector3(this.player.pos.x, this.player.pos.y + 2.3, this.player.pos.z);
    const { yaw, pitch } = this.cam;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    // Pull the camera in when something is between it and the player.
    let want = this.cam.dist;
    this.raycaster.set(target, dir);
    this.raycaster.far = this.cam.dist;
    const hit = this.raycaster.intersectObjects(this.cameraBlockers, false)[0];
    if (hit) want = Math.max(1.5, hit.distance - 0.4);
    const rate = want < this.cam.smooth ? 20 : 4;
    this.cam.smooth += (want - this.cam.smooth) * Math.min(1, dt * rate);
    this.camera.position.copy(target).addScaledVector(dir, this.cam.smooth);
    this.camera.lookAt(target);
  }

  _updateHud() {
    const coins = this.coins.length ? `${this.state.coins}/${this.coins.length}` : `${this.state.coins}`;
    const time = formatTime(this.state.time);
    if (this._hudCache.coins !== coins) { this.el.coins.textContent = coins; this._hudCache.coins = coins; }
    if (this._hudCache.time !== time) { this.el.time.textContent = time; this._hudCache.time = time; }
  }

  _showObjective() {
    const text = this.goals.length
      ? 'Reach the green Goal Pad'
      : this.coins.length
        ? `Collect all ${this.coins.length} coins`
        : 'Explore the world';
    this.el.objective.textContent = text;
    this.el.objective.classList.remove('show');
    void this.el.objective.offsetWidth;
    this.el.objective.classList.add('show');
  }

  _toast(msg) {
    const el = this.el.toast;
    el.textContent = msg;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  _flash(kind) {
    const el = this.el.flash;
    el.className = `hud-flash ${kind}`;
    void el.offsetWidth;
    el.classList.add('show');
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this._resizeObserver?.disconnect();
    this.input?.dispose();
    this.root.removeEventListener('click', this._onClick);
    this.entities?.forEach((e) => disposeMesh(e.mesh));
    this.avatar?.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
    this.root.innerHTML = '';
  }
}
