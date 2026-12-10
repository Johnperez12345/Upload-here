// Unified input for desktop (keyboard + mouse drag) and touch
// (virtual left thumbstick, JUMP button, drag anywhere else to look).
// TO ADD ACTIONS (sprint, interact, emote): add a key check + a touch button here
// and read it in play/runtime.js.
import { isTouchDevice, isTypingTarget } from '../core/utils.js';

const MOVE_KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
};
const BLOCK_DEFAULT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export class InputController {
  constructor({ canvas, overlay }) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.keys = new Set();
    this.joy = { x: 0, y: 0, pointerId: null };
    this.look = { dx: 0, dy: 0 };
    this.zoom = 0;
    this.touchJump = false;
    this.lookPointers = new Map();
    this.listeners = [];
    this.onKey = null; // optional hook: (code) => void
    this._buildTouchUI();
    this._bind();
    if (isTouchDevice()) this.showTouchControls();
  }

  _on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this.listeners.push([target, type, fn, opts]);
  }

  _bind() {
    this._on(window, 'keydown', (e) => {
      if (isTypingTarget(e.target)) return;
      if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
      this.keys.add(e.code);
      this.onKey?.(e.code);
    });
    this._on(window, 'keyup', (e) => this.keys.delete(e.code));
    this._on(window, 'blur', () => {
      this.keys.clear();
      this.touchJump = false;
      this._resetJoy();
    });

    const c = this.canvas;
    this._on(c, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') this.showTouchControls();
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
      try { c.setPointerCapture(e.pointerId); } catch { /* noop */ }
      this.lookPointers.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    });
    this._on(c, 'pointermove', (e) => {
      const p = this.lookPointers.get(e.pointerId);
      if (!p) return;
      const k = p.type === 'touch' ? 1.5 : 1;
      this.look.dx += (e.clientX - p.x) * k;
      this.look.dy += (e.clientY - p.y) * k;
      p.x = e.clientX;
      p.y = e.clientY;
    });
    const end = (e) => {
      this.lookPointers.delete(e.pointerId);
      try { c.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    };
    this._on(c, 'pointerup', end);
    this._on(c, 'pointercancel', end);
    this._on(c, 'contextmenu', (e) => e.preventDefault());
    this._on(c, 'wheel', (e) => { e.preventDefault(); this.zoom += Math.sign(e.deltaY); }, { passive: false });
  }

  _buildTouchUI() {
    const wrap = document.createElement('div');
    wrap.className = 'touch-controls';
    wrap.hidden = true;
    wrap.innerHTML = `
      <div class="joy-zone" aria-label="Movement thumbstick"><div class="joy-base"><div class="joy-knob"></div></div></div>
      <button type="button" class="jump-btn" aria-label="Jump">JUMP</button>`;
    this.overlay.appendChild(wrap);
    this.touchUI = wrap;

    const zone = wrap.querySelector('.joy-zone');
    const base = wrap.querySelector('.joy-base');
    this.knob = wrap.querySelector('.joy-knob');

    const update = (e) => {
      const r = base.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const max = r.width * 0.42;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      let x = dx / max;
      let y = -dy / max;
      if (Math.hypot(x, y) < 0.12) { x = 0; y = 0; } // dead zone
      this.joy.x = x;
      this.joy.y = y;
    };
    this._on(zone, 'pointerdown', (e) => {
      e.preventDefault();
      if (this.joy.pointerId !== null) return;
      this.joy.pointerId = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch { /* noop */ }
      zone.classList.add('active');
      update(e);
    });
    this._on(zone, 'pointermove', (e) => { if (e.pointerId === this.joy.pointerId) update(e); });
    const endJoy = (e) => { if (e.pointerId === this.joy.pointerId) this._resetJoy(); };
    this._on(zone, 'pointerup', endJoy);
    this._on(zone, 'pointercancel', endJoy);

    const jump = wrap.querySelector('.jump-btn');
    const setJump = (v) => (e) => {
      e.preventDefault();
      this.touchJump = v;
      jump.classList.toggle('active', v);
    };
    this._on(jump, 'pointerdown', setJump(true));
    this._on(jump, 'pointerup', setJump(false));
    this._on(jump, 'pointercancel', setJump(false));
    this._on(jump, 'pointerleave', setJump(false));
    this._on(wrap, 'contextmenu', (e) => e.preventDefault());
  }

  _resetJoy() {
    this.joy.x = 0;
    this.joy.y = 0;
    this.joy.pointerId = null;
    if (this.knob) this.knob.style.transform = '';
    this.touchUI?.querySelector('.joy-zone')?.classList.remove('active');
  }

  showTouchControls() {
    if (this.touchUI.hidden) {
      this.touchUI.hidden = false;
      this.overlay.classList.add('is-touch');
    }
  }

  get isTouch() { return !this.touchUI.hidden; }

  _held(list) { return list.some((k) => this.keys.has(k)); }

  /** Movement intent: x = strafe right, y = forward. Length <= 1. */
  getMove() {
    let x = this.joy.x;
    let y = this.joy.y;
    if (this._held(MOVE_KEYS.forward)) y += 1;
    if (this._held(MOVE_KEYS.back)) y -= 1;
    if (this._held(MOVE_KEYS.right)) x += 1;
    if (this._held(MOVE_KEYS.left)) x -= 1;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  get jump() { return this.keys.has('Space') || this.touchJump; }

  consumeLook() {
    const l = { dx: this.look.dx, dy: this.look.dy };
    this.look.dx = 0;
    this.look.dy = 0;
    return l;
  }

  consumeZoom() {
    const z = this.zoom;
    this.zoom = 0;
    return z;
  }

  dispose() {
    this.listeners.forEach(([t, type, fn, opts]) => t.removeEventListener(type, fn, opts));
    this.listeners = [];
    this.touchUI?.remove();
  }
}
