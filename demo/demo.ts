/* =========================================================
   TYCONOFORGE PHASE 1 DEMO

   Features:
   - Tilemap rendering with Tiled JSON
   - Character movement with arrow keys
   - Camera following
   - Collision detection
   - FPS counter
   ========================================================= */

import { GameLoop } from '../src/engine/game-loop';
import { Camera } from '../src/engine/camera';
import { TileMap } from '../src/engine/tilemap';
import { Movement } from '../src/engine/movement';
import { InputManager } from '../src/engine/input-manager';
import { eventBus } from '../src/engine/event-bus';
import { assetLoader } from '../src/engine/asset-loader';
import { renderCharacter } from '../src/renderer';
import { getCharacterBlueprint } from '../src/blueprint';

/* ── Game State ───────────────────────────────────────── */

let camera: Camera;
let tilemap: TileMap;
let movement: Movement;
let input: InputManager;
let gameLoop: GameLoop;

// Character state
let characterX = 5;  // Starting tile X
let characterY = 5;  // Starting tile Y
let characterDirection: 'up' | 'down' | 'left' | 'right' = 'down';
let bobY = 0;  // Idle animation bob

// Canvas
let canvas: HTMLCanvasElement;
let ctx: CanvasRenderingContext2D;

// UI state
let showCollision = false;

/* ── Initialization ───────────────────────────────────── */

async function init(): Promise<void> {
  // Get canvas
  canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
  if (!canvas) {
    throw new Error('Canvas element not found');
  }

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not get 2D context');
  }
  ctx = context;

  // Load assets
  console.log('[Demo] Loading assets...');
  const mapData = await assetLoader.loadJSON('./assets/map.json');
  console.log('[Demo] Map loaded:', mapData);

  // Create tilemap
  tilemap = await TileMap.fromTiledJSON(mapData);
  console.log('[Demo] TileMap created');

  // Get map size
  const worldSize = tilemap.getWorldSize();
  console.log('[Demo] World size:', worldSize);

  // Create camera
  camera = new Camera({
    viewportWidth: canvas.width,
    viewportHeight: canvas.height,
    worldWidth: worldSize.width,
    worldHeight: worldSize.height,
    followLerp: 0.1,
  });

  // Start at character position
  const startPos = tilemap.tileToWorld(characterX, characterY);
  camera.follow({ x: startPos.x + 16, y: startPos.y + 16 });

  // Create movement system
  movement = new Movement({
    speed: 150,  // pixels per second
    tileWidth: 32,
    tileHeight: 32,
  });
  movement.setPosition(characterX, characterY);

  // Create input manager
  input = new InputManager(eventBus);

  // Setup input bindings
  input.bindKey('move_up', 'ArrowUp');
  input.bindKey('move_down', 'ArrowDown');
  input.bindKey('move_left', 'ArrowLeft');
  input.bindKey('move_right', 'ArrowRight');
  input.bindKey('move_up', 'KeyW');
  input.bindKey('move_down', 'KeyS');
  input.bindKey('move_left', 'KeyA');
  input.bindKey('move_right', 'KeyD');
  input.bindKey('toggle_collision', 'KeyC');

  // Create game loop
  gameLoop = new GameLoop({ targetFPS: 60 });

  console.log('[Demo] Initialization complete');
}

/* ── Game Loop ────────────────────────────────────────── */

function update(dt: number): void {
  // Update input state
  input.update();

  // Toggle collision layer visibility
  if (input.wasKeyPressed('KeyC')) {
    showCollision = !showCollision;
    tilemap.setLayerVisible('collision', showCollision);
    console.log('[Demo] Collision layer:', showCollision ? 'visible' : 'hidden');
  }

  // Handle movement input (only if not currently moving)
  if (!movement.isMoving()) {
    let direction: 'up' | 'down' | 'left' | 'right' | null = null;

    if (input.isActionActive('move_up')) {
      direction = 'up';
    } else if (input.isActionActive('move_down')) {
      direction = 'down';
    } else if (input.isActionActive('move_left')) {
      direction = 'left';
    } else if (input.isActionActive('move_right')) {
      direction = 'right';
    }

    if (direction) {
      characterDirection = direction;
      const nextTile = getNextTilePosition(characterX, characterY, direction);

      // Check collision
      if (!tilemap.isSolid(nextTile.x, nextTile.y)) {
        characterX = nextTile.x;
        characterY = nextTile.y;
        movement.setPosition(characterX, characterY);
        console.log(`[Demo] Moving ${direction} to tile (${characterX}, ${characterY})`);
      } else {
        console.log(`[Demo] Blocked at (${nextTile.x}, ${nextTile.y})`);
      }
    }
  }

  // Update movement interpolation
  movement.update(dt);

  // Update camera to follow character
  const pos = movement.getWorldPosition();
  camera.follow({ x: pos.x + 16, y: pos.y + 16 });
  camera.update(dt);

  // Update idle bob animation
  bobY = Math.floor(Date.now() / 500) % 2;
}

function render(): void {
  // Clear canvas
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Render tilemap
  tilemap.render(ctx, camera);

  // Render character
  const pos = movement.getWorldPosition();
  const screenPos = camera.worldToScreen(pos.x, pos.y);

  // Get character blueprint
  const blueprint = getCharacterBlueprint('tyconoforge');

  // Render character at screen position
  ctx.save();
  ctx.translate(Math.round(screenPos.x), Math.round(screenPos.y));
  renderCharacter(ctx, blueprint, bobY);
  ctx.restore();

  // Render UI
  renderUI();
}

/* ── UI Rendering ─────────────────────────────────────── */

function renderUI(): void {
  ctx.save();

  // FPS counter (top-left)
  ctx.fillStyle = '#00ff00';
  ctx.font = '16px monospace';
  ctx.fillText(`FPS: ${gameLoop.getFPS()}`, 10, 20);

  // Position display (bottom-left)
  const worldPos = movement.getWorldPosition();
  ctx.fillText(`Tile: (${characterX}, ${characterY})`, 10, canvas.height - 30);
  ctx.fillText(`World: (${Math.round(worldPos.x)}, ${Math.round(worldPos.y)})`, 10, canvas.height - 10);

  // Controls hint (top-right)
  ctx.fillStyle = '#ffff00';
  ctx.font = '14px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('Arrow Keys / WASD: Move', canvas.width - 10, 20);
  ctx.fillText('C: Toggle Collision', canvas.width - 10, 40);

  // Collision layer indicator
  if (showCollision) {
    ctx.fillStyle = '#ff0000';
    ctx.fillText('COLLISION VISIBLE', canvas.width - 10, 60);
  }

  ctx.restore();
}

/* ── Helpers ──────────────────────────────────────────── */

function getNextTilePosition(
  tx: number,
  ty: number,
  direction: 'up' | 'down' | 'left' | 'right'
): { x: number; y: number } {
  switch (direction) {
    case 'up':
      return { x: tx, y: ty - 1 };
    case 'down':
      return { x: tx, y: ty + 1 };
    case 'left':
      return { x: tx - 1, y: ty };
    case 'right':
      return { x: tx + 1, y: ty };
  }
}

/* ── Entry Point ──────────────────────────────────────── */

async function main(): Promise<void> {
  try {
    console.log('[Demo] Starting TyconoForge Phase 1 Demo...');

    await init();

    console.log('[Demo] Starting game loop...');
    gameLoop.start(update, render);

    console.log('[Demo] Demo running! Use arrow keys to move.');
  } catch (error) {
    console.error('[Demo] Failed to start:', error);
    // Display error on canvas
    if (ctx) {
      ctx.fillStyle = '#ff0000';
      ctx.font = '20px monospace';
      ctx.fillText('Error loading demo. Check console.', 50, canvas.height / 2);
    }
  }
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', main);
} else {
  main();
}
