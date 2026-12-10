# BlockForge — Create. Play. Build.

A browser-based 3D block-building and mini-game prototype inspired by classic Roblox-style creation and play. Built with HTML, CSS, JavaScript ES modules, Three.js and Tailwind CDN.

## Features
- Play hub with built-in mini-games and locally published worlds.
- Customizable block avatar with procedural idle, walk/run and jump animation.
- Third-person camera, keyboard and touch controls, platform physics, coins, kill bricks, goals and respawning.
- Studio toolbox with object placement, selection, transform/color inspector, collision settings, Test Play and Publish.
- Classic block-platform colors, bright sky, natural lighting and shadows.
- Responsive layout with mobile joystick and jump controls.

## Run locally
Serve the `public` directory with a static HTTP server (ES modules do not load reliably from `file://`):

```bash
python -m http.server 8000 --directory public
```

Then open `http://localhost:8000` in a modern browser. Three.js is loaded from jsDelivr, so an internet connection is required.

## Controls
- Desktop: WASD / arrow keys to move, Space to jump, drag to rotate the camera, mouse wheel to zoom.
- Mobile: virtual joystick to move, drag the right side to look, JUMP button to jump.
- Studio: choose a Toolbox item, tap/click to place or select, edit its properties, then Test Play or Publish.

## Persistence and scope
This is a single-player browser prototype. Published creations are stored in the current browser's localStorage and are not synced to other users or devices. Online multiplayer, Roblox account integration, cloud publishing, moderation and a shared game catalog are not included.
