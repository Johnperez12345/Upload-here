# BlockForge

A mobile-responsive Roblox-inspired 3D creation and playing platform built with HTML5, CSS3, JavaScript ES modules, Three.js and Tailwind CDN. It runs as a static site with no bundler or build step.

## Features
- **Play hub:** three playable built-in worlds plus a My Published Games lobby backed by browser localStorage.
- **3D play:** blocky customizable avatar, third-person camera, keyboard/mouse controls, touch thumbstick + jump button, AABB platform physics, coins, kill bricks, goals and respawning.
- **Studio:** toolbox, raycast selection, transform/size/color inspector, Anchored and Can Collide toggles, object deletion, mobile side panels, draft autosave, Test Play and Publish.
- **Local persistence:** published worlds, avatar preferences, Studio draft and best times are stored on the current browser/device.

## Run
Open `public/index.html` through a local static server (ES modules generally do not load correctly from `file://`). For example:

```bash
python -m http.server 8080 --directory public
```

Then visit `http://localhost:8080`. Netlify can publish the `public/` directory with no build command.

## Project layout
- `public/index.html` — app shell, CDN scripts and import map.
- `public/css/app.css` — responsive lobby, Studio, game HUD and touch controls.
- `public/js/main.js` — navigation, lobby, publishing and avatar dialog.
- `public/js/core/` — object definitions, storage, avatar, environment, built-in games and thumbnails.
- `public/js/play/` — runtime, controls and AABB physics.
- `public/js/studio/editor.js` — Three.js scene editor.

## Persistence note
This version publishes to **localStorage**, so games appear only in the same browser profile/device. It is not a shared online publishing service. A backend/database and user accounts would be needed for cross-device or public community publishing.

## Extend
Add object types in `core/objects.js` and implement their gameplay behavior in `play/runtime.js`. Add built-in maps in `core/builtinGames.js`. Add server-backed saves by replacing the storage functions in `core/storage.js` with authenticated API calls.
