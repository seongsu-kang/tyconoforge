/* =========================================================
   MOVEMENT — Grid-based character movement with collision

   Features:
   - Grid-aligned movement (snaps to tiles)
   - Smooth interpolation between tiles
   - Collision detection via tilemap
   - EventBus integration for movement events
   - Input buffering during movement
   ========================================================= */

import { EventBus } from './event-bus';

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface MovementConfig {
  tileSize: number; // Size of each tile in pixels
  speed: number; // Movement speed in pixels per second
}

/**
 * Minimal TileMap interface needed for collision detection.
 * Movement doesn't need to know about rendering or full tilemap details.
 */
export interface TileMapLike {
  isTileWalkable(x: number, y: number): boolean;
  worldToTile(x: number, y: number): { tx: number; ty: number };
}

/* ── Movement Implementation ──────────────────────────── */

export class Movement {
  private tileSize: number;
  private speed: number;

  // Position in pixels (world coordinates)
  private x: number = 0;
  private y: number = 0;

  // Target position (for smooth interpolation)
  private targetX: number = 0;
  private targetY: number = 0;

  // Movement state
  private moving = false;
  private direction: Direction = 'down';

  // Input queue (buffer next move during current movement)
  private queuedMove: Direction | null = null;

  constructor(config: MovementConfig) {
    this.tileSize = config.tileSize;
    this.speed = config.speed;
  }

  /**
   * Get current position in pixels.
   */
  get position(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }

  /**
   * Get current movement state.
   */
  get isMoving(): boolean {
    return this.moving;
  }

  /**
   * Get current facing direction.
   */
  getDirection(): Direction {
    return this.direction;
  }

  /**
   * Set facing direction without moving.
   */
  setDirection(dir: Direction): void {
    this.direction = dir;
  }

  /**
   * Set position directly (in pixels).
   * Snaps to grid if position is not grid-aligned.
   */
  setPosition(x: number, y: number, snapToGrid = true): void {
    if (snapToGrid) {
      this.x = Math.round(x / this.tileSize) * this.tileSize;
      this.y = Math.round(y / this.tileSize) * this.tileSize;
    } else {
      this.x = x;
      this.y = y;
    }
    this.targetX = this.x;
    this.targetY = this.y;
    this.moving = false;
  }

  /**
   * Set position by tile coordinates.
   */
  setTilePosition(tx: number, ty: number): void {
    this.x = tx * this.tileSize;
    this.y = ty * this.tileSize;
    this.targetX = this.x;
    this.targetY = this.y;
    this.moving = false;
  }

  /**
   * Get current tile coordinates.
   */
  getCurrentTile(): { tx: number; ty: number } {
    return {
      tx: Math.round(this.x / this.tileSize),
      ty: Math.round(this.y / this.tileSize),
    };
  }

  /**
   * Get interpolated position (smooth movement between tiles).
   */
  getInterpolatedPosition(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }

  /**
   * Move to a specific tile position.
   * Returns false if tile is not walkable or already moving.
   */
  moveTo(
    tx: number,
    ty: number,
    tilemap: TileMapLike,
    eventBus: EventBus
  ): boolean {
    // Can't move if already moving
    if (this.moving) {
      return false;
    }

    // Check if target tile is walkable
    if (!tilemap.isTileWalkable(tx, ty)) {
      return false;
    }

    // Start movement
    this.targetX = tx * this.tileSize;
    this.targetY = ty * this.tileSize;
    this.moving = true;

    // Update direction based on movement
    const currentTile = this.getCurrentTile();
    if (tx < currentTile.tx) this.direction = 'left';
    else if (tx > currentTile.tx) this.direction = 'right';
    else if (ty < currentTile.ty) this.direction = 'up';
    else if (ty > currentTile.ty) this.direction = 'down';

    // Emit movement start event
    eventBus.emit('movement:start', {
      from: currentTile,
      to: { tx, ty },
      direction: this.direction,
    });

    return true;
  }

  /**
   * Move one tile in a direction.
   * Returns false if tile is not walkable or already moving.
   */
  moveDirection(
    direction: Direction,
    tilemap: TileMapLike,
    eventBus: EventBus
  ): boolean {
    const current = this.getCurrentTile();
    let targetTx = current.tx;
    let targetTy = current.ty;

    switch (direction) {
      case 'up':
        targetTy -= 1;
        break;
      case 'down':
        targetTy += 1;
        break;
      case 'left':
        targetTx -= 1;
        break;
      case 'right':
        targetTx += 1;
        break;
    }

    return this.moveTo(targetTx, targetTy, tilemap, eventBus);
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
   * Update movement interpolation.
   * Call once per frame with delta time in seconds.
   */
  update(deltaTime: number, tilemap?: TileMapLike, eventBus?: EventBus): void {
    if (!this.moving) {
      // Check queued move
      if (this.queuedMove && tilemap && eventBus) {
        const success = this.moveDirection(this.queuedMove, tilemap, eventBus);
        if (success) {
          this.queuedMove = null;
        }
      }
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

      // Emit movement end event
      if (eventBus) {
        const tile = this.getCurrentTile();
        eventBus.emit('movement:end', {
          tile,
          position: { x: this.x, y: this.y },
        });
      }

      // Process queued move
      if (this.queuedMove && tilemap && eventBus) {
        const success = this.moveDirection(this.queuedMove, tilemap, eventBus);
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
   * Stop current movement immediately and snap to current tile.
   */
  stop(eventBus?: EventBus): void {
    if (!this.moving) return;

    // Snap to nearest tile
    const tile = this.getCurrentTile();
    this.x = tile.tx * this.tileSize;
    this.y = tile.ty * this.tileSize;
    this.targetX = this.x;
    this.targetY = this.y;
    this.moving = false;
    this.queuedMove = null;

    // Emit stop event
    if (eventBus) {
      eventBus.emit('movement:stop', {
        tile,
        position: { x: this.x, y: this.y },
      });
    }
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
    }
  }

  /**
   * Check if a specific tile is reachable from current position.
   * Uses simple Manhattan distance check (doesn't do pathfinding).
   */
  canReach(tx: number, ty: number, tilemap: TileMapLike): boolean {
    if (!tilemap.isTileWalkable(tx, ty)) {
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
}
