# TyconoForge Phase 1 Demo

This demo showcases the TyconoForge Phase 1 game engine modules:

- **Camera** — Viewport with smooth following and boundary clamping
- **TileMap** — Tilemap rendering with Tiled JSON format support
- **Sprite** — Sprite sheet animation with directional support
- **Movement** — Grid-based character movement with collision detection
- **GameLoop** — Fixed timestep game loop with FPS counter
- **EventBus** — Global event system
- **AssetLoader** — Async asset loading with caching
- **InputManager** — Keyboard/mouse/gamepad input handling
- **SceneManager** — Scene lifecycle management

## Running the Demo

### Option 1: HTTP Server (Recommended)

From the project root:

```bash
# Build TyconoForge first
npm run build

# Serve the demo
cd demo
python3 -m http.server 9999

# Open http://localhost:9999 in your browser
```

### Option 2: Simple File Server

```bash
npm run build
npx serve demo
```

## Controls

- **W/A/S/D** or **Arrow Keys** — Move character (grid-based with collision)
- Camera follows player with smooth interpolation

## Features Demonstrated

### Tilemap Rendering
- 20x15 tile grid (32px tiles = 640x480 world)
- Multi-layer rendering (ground, decoration, collision)
- Viewport culling for performance

### Character Movement
- Grid-aligned movement with smooth interpolation
- Collision detection (can't walk through obstacles)
- 4-directional sprite animation

### Camera System
- Smooth following with lerp
- Map boundary constraints
- World ↔ Screen coordinate conversion

### Performance
- Fixed timestep game loop (60 FPS target)
- FPS counter display
- Efficient tile culling

## Architecture

The demo uses the **IIFE bundle** (`dist/tyconoforge.js`) which includes all engine modules in a single, self-contained JavaScript file with no external dependencies.

All assets (tileset, sprites) are generated programmatically using Canvas API, so no external image files are required.

## Map Data

The tilemap is loaded from `assets/map.json` in Tiled JSON format:
- 20x15 tiles (640x480 pixels)
- 3 layers: ground, decoration, collision
- 6 tile types: grass, dirt, stone, wall, etc.

## Next Steps

Phase 2 will add:
- UI system for health bars, inventory
- Particle effects
- Audio system
- Save/load system
