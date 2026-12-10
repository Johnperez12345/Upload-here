# AGENTS.md

Static site, no bundler. Publish dir is `public/`. Browser ES modules import `three` through an import map that index.html must define.

- `public/js/core/`: shared code. `objects.js` is the source of truth for object types and the serialized shape `{id,type,name,position,size,color,anchored,canCollide}` (position = box center). `storage.js` is the only module that touches localStorage. `thumbnails.js` reuses one offscreen renderer.
- `public/js/play/`: `physics.js` (AABB, player feet at pos.y), `input.js` (keyboard/mouse plus a touch joystick and JUMP button), `runtime.js` (`GameRuntime({root,map,avatar,mode:'play'|'test',onExit})`, `.start()`, `.dispose()`).
- `public/js/studio/`: not written yet.
- CSS class names the runtime depends on (they need styling in `public/css/app.css`): game-shell, game-canvas, game-hud, hud-*, touch-controls, joy-zone/base/knob, jump-btn, win-*, btn-primary, btn-ghost, interactive.
- Always run user strings through `esc()` before inserting them as HTML.

Remaining work is listed in PLAN.md.
