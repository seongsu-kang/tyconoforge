/* =========================================================
   MOVEMENT — Grid-based character movement with collision

   Features:
   - Grid-aligned movement (snaps to tiles)
   - Smooth interpolation between tiles
   - Collision detection via tilemap
   - EventBus integration for movement events
   - Input buffering during movement
   ========================================================= */

import type { TileMap } from './tilemap';

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface MovementConfig {
  /** Grid tile size in pixels */
  tileSize: number;
  /** Movement speed in pixels per second */
  speed: number;
  /** Collision tilemap */
  tilemap?: TileMap;
  /** Smooth interpolation */
  interpolate?: boolean;
  /** Enable diagonal movement */
  allowDiagonal?: boolean;
}

export interface Position {
  x: number; // Pixel x
  y: number; // Pixel y
}

export interface TilePosition {
  tileX: number; // Tile x
  tileY: number; // Tile y
}

/* ── Movement Implementation ──────────────────────────── */

export class Movement {
  private tileSize: number;
  private speed: number;
  private tilemap?: TileMap;
  private interpolate: boolean;
  private allowDiagonal: boolean;
  private collisionEnabled: boolean = true;

  // Position in pixels (world coordinates)
  private x: number = 0;
  private y: number = 0;

  // Target position (for smooth interpolation)
  private targetX: number = 0;
  private targetY: number = 0;

  // Movement state
  private moving = false;
  private direction: Direction | null = null;

  // Input queue (buffer next move during current movement)
  private queuedMove: Direction | null = null;

  constructor(config: MovementConfig) {
    this.tileSize = config.tileSize;
    this.speed = config.speed;
    this.tilemap = config.tilemap;
    this.interpolate = config.interpolate ?? true;
    this.allowDiagonal = config.allowDiagonal ?? false;
  }

  /**
   * Get current pixel position
   */
  getPosition(): Position {
    return { x: this.x, y: this.y };
  }

  /**
   * Get current tile position
   */
  getTilePosition(): TilePosition {
    return {
      tileX: Math.round(this.x / this.tileSize),
      tileY: Math.round(this.y / this.tileSize),
    };
  }

  /**
   * Check if currently moving
   */
  isMoving(): boolean {
    return this.moving;
  }

  /**
   * Get current movement direction
   */
  getDirection(): Direction | null {
    return this.direction;
  }

  /**
   * Set position (in pixels)
   */
  setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.targetX = this.x;
    this.targetY = this.y;
    this.moving = false;
  }

  /**
   * Set tile position
   */
  setTilePosition(tileX: number, tileY: number): void {
    this.x = tileX * this.tileSize;
    this.y = tileY * this.tileSize;
    this.targetX = this.x;
    this.targetY = this.y;
    this.moving = false;
  }

  /** @deprecated Use getTilePosition() instead */
  getCurrentTile(): { tx: number; ty: number } {
    const pos = this.getTilePosition();
    return { tx: pos.tileX, ty: pos.tileY };
  }

  /**
   * Move in direction
   */
  move(direction: Direction): boolean {
    // Can't move if already moving
    if (this.moving) {
      return false;
    }

    const current = this.getTilePosition();
    let targetTileX = current.tileX;
    let targetTileY = current.tileY;

    switch (direction) {
      case 'up':
        targetTileY -= 1;
        break;
      case 'down':
        targetTileY += 1;
        break;
      case 'left':
        targetTileX -= 1;
        break;
      case 'right':
        targetTileX += 1;
        break;
    }

    // Check if target tile is walkable
    if (!this.canMoveTo(targetTileX, targetTileY)) {
      return false;
    }

    // Start movement
    this.targetX = targetTileX * this.tileSize;
    this.targetY = targetTileY * this.tileSize;
    this.moving = true;
    this.direction = direction;

    return true;
  }

  /**
   * Check if can move to tile position
   */
  canMoveTo(tileX: number, tileY: number): boolean {
    if (!this.collisionEnabled) return true;
    if (!this.tilemap) return true;

    return !this.tilemap.isCollidable(tileX, tileY);
  }

  /**
   * Queue a movement direction to execute after current movement finishes.
   * Allows responsive input buffering.
   */
  queueDirection(direction: Direction): void {
    this.queuedMove = direction;
  }

  /**
   * Clear queued movement.
   */
  clearQueue(): void {
    this.queuedMove = null;
  }

  /**
   * Update movement (call in game loop)
   */
  update(deltaTime: number): void {
    if (!this.moving) {
      // Check queued move
      if (this.queuedMove) {
        const success = this.move(this.queuedMove);
        if (success) {
          this.queuedMove = null;
        }
      }
      return;
    }

    if (!this.interpolate) {
      // Instant movement (no interpolation)
      this.x = this.targetX;
      this.y = this.targetY;
      this.moving = false;
      return;
    }

    // Calculate movement delta (pixels per frame)
    const delta = this.speed * deltaTime;

    // Calculate distance to target
    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    // Check if reached target
    if (distance <= delta) {
      // Snap to target
      this.x = this.targetX;
      this.y = this.targetY;
      this.moving = false;

      // Process queued move
      if (this.queuedMove) {
        const success = this.move(this.queuedMove);
        if (success) {
          this.queuedMove = null;
        }
      }

      return;
    }

    // Interpolate towards target
    const ratio = delta / distance;
    this.x += dx * ratio;
    this.y += dy * ratio;
  }

  /**
   * Stop current movement
   */
  stop(): void {
    if (!this.moving) return;

    // Snap to nearest tile
    const tile = this.getTilePosition();
    this.x = tile.tileX * this.tileSize;
    this.y = tile.tileY * this.tileSize;
    this.targetX = this.x;
    this.targetY = this.y;
    this.moving = false;
    this.queuedMove = null;
    this.direction = null;
  }

  /**
   * Check if currently moving in a specific direction.
   */
  isMovingInDirection(dir: Direction): boolean {
    return this.moving && this.direction === dir;
  }

  /**
   * Get progress of current movement (0 to 1).
   */
  getMovementProgress(): number {
    if (!this.moving) return 1;

    const startX = this.targetX - this.getDirectionDelta().x * this.tileSize;
    const startY = this.targetY - this.getDirectionDelta().y * this.tileSize;

    const totalDx = this.targetX - startX;
    const totalDy = this.targetY - startY;
    const totalDistance = Math.sqrt(totalDx * totalDx + totalDy * totalDy);

    const currentDx = this.x - startX;
    const currentDy = this.y - startY;
    const currentDistance = Math.sqrt(currentDx * currentDx + currentDy * currentDy);

    return totalDistance > 0 ? currentDistance / totalDistance : 1;
  }

  /**
   * Get the directional offset for current movement direction.
   */
  private getDirectionDelta(): { x: number; y: number } {
    switch (this.direction) {
      case 'up':
        return { x: 0, y: -1 };
      case 'down':
        return { x: 0, y: 1 };
      case 'left':
        return { x: -1, y: 0 };
      case 'right':
        return { x: 1, y: 0 };
      default:
        return { x: 0, y: 0 };
    }
  }

  /**
   * Check if a specific tile is reachable from current position.
   * Uses simple Manhattan distance check (doesn't do pathfinding).
   */
  canReach(tx: number, ty: number, tilemap: TileMap): boolean {
    if (tilemap.isCollidable(tx, ty)) {
      return false;
    }

    const current = this.getCurrentTile();
    const dx = Math.abs(tx - current.tx);
    const dy = Math.abs(ty - current.ty);

    // Check if adjacent (manhattan distance = 1)
    return dx + dy === 1;
  }

  /**
   * Get tile position in a given direction from current position.
   */
  getTileInDirection(direction: Direction): { tx: number; ty: number } {
    const current = this.getCurrentTile();
    const delta = this.getDirectionDeltaForDir(direction);
    return {
      tx: current.tx + delta.x,
      ty: current.ty + delta.y,
    };
  }

  private getDirectionDeltaForDir(dir: Direction): { x: number; y: number } {
    switch (dir) {
      case 'up':
        return { x: 0, y: -1 };
      case 'down':
        return { x: 0, y: 1 };
      case 'left':
        return { x: -1, y: 0 };
      case 'right':
        return { x: 1, y: 0 };
    }
  }

  /**
   * Set movement speed
   */
  setSpeed(speed: number): void {
    this.speed = speed;
  }

  /**
   * Enable/disable collision checking
   */
  setCollisionEnabled(enabled: boolean): void {
    this.collisionEnabled = enabled;
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    this.stop();
    this.tilemap = undefined;
    this.queuedMove = null;
  }
}
