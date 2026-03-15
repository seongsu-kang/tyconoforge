/* =========================================================
   MOVEMENT — Grid-based tile movement with collision and smooth interpolation

   Features:
   - Grid-aligned movement
   - Collision detection with TileMap
   - Smooth pixel interpolation
   - Movement queue (buffer inputs)
   ========================================================= */

import type { TileMap } from './tilemap';

export interface MovementConfig {
  tileWidth: number;
  tileHeight: number;
  speed: number; // tiles per second
  collisionMap: TileMap;
}

export type MoveDirection = 'up' | 'down' | 'left' | 'right';

interface QueuedMove {
  direction: MoveDirection;
  targetX: number;
  targetY: number;
}

export class Movement {
  private tileWidth: number;
  private tileHeight: number;
  private speed: number; // pixels per second
  private collisionMap: TileMap;

  // Current position (in pixels)
  private x: number = 0;
  private y: number = 0;

  // Current tile position
  private tileX: number = 0;
  private tileY: number = 0;

  // Movement state
  private moving: boolean = false;
  private targetX: number = 0;
  private targetY: number = 0;
  private moveProgress: number = 0;
  private currentDirection: MoveDirection = 'down';

  // Movement queue
  private moveQueue: QueuedMove[] = [];
  private maxQueueSize: number = 3;

  // Callbacks
  private onMoveStart?: (dir: MoveDirection) => void;
  private onMoveComplete?: (x: number, y: number) => void;
  private onMoveBlocked?: (dir: MoveDirection) => void;

  constructor(config: MovementConfig) {
    this.tileWidth = config.tileWidth;
    this.tileHeight = config.tileHeight;
    this.speed = config.speed * config.tileWidth; // convert tiles/sec to pixels/sec
    this.collisionMap = config.collisionMap;
  }

  /**
   * Set current position (in pixels)
   */
  setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.tileX = Math.floor(x / this.tileWidth);
    this.tileY = Math.floor(y / this.tileHeight);
    this.targetX = x;
    this.targetY = y;
    this.moving = false;
  }

  /**
   * Set current tile position
   */
  setTilePosition(tileX: number, tileY: number): void {
    this.tileX = tileX;
    this.tileY = tileY;
    this.x = tileX * this.tileWidth;
    this.y = tileY * this.tileHeight;
    this.targetX = this.x;
    this.targetY = this.y;
    this.moving = false;
  }

  /**
   * Move to specific tile coordinates
   */
  async moveTo(targetTileX: number, targetTileY: number): Promise<void> {
    if (!this.canMoveTo(targetTileX, targetTileY)) {
      return Promise.reject(new Error('Cannot move to solid tile'));
    }

    return new Promise((resolve) => {
      this.targetX = targetTileX * this.tileWidth;
      this.targetY = targetTileY * this.tileHeight;
      this.moving = true;
      this.moveProgress = 0;

      // Determine direction
      const dx = targetTileX - this.tileX;
      const dy = targetTileY - this.tileY;

      if (Math.abs(dx) > Math.abs(dy)) {
        this.currentDirection = dx > 0 ? 'right' : 'left';
      } else {
        this.currentDirection = dy > 0 ? 'down' : 'up';
      }

      if (this.onMoveStart) {
        this.onMoveStart(this.currentDirection);
      }

      // Store resolve callback
      const oldCallback = this.onMoveComplete;
      this.onMoveComplete = (x, y) => {
        if (oldCallback) oldCallback(x, y);
        resolve();
      };
    });
  }

  /**
   * Move one tile in a direction
   */
  async moveDirection(dir: MoveDirection): Promise<void> {
    if (this.moving) {
      // Queue the move if not full
      if (this.moveQueue.length < this.maxQueueSize) {
        const { x, y } = this.getTargetTileForDirection(dir);
        this.moveQueue.push({ direction: dir, targetX: x, targetY: y });
      }
      return Promise.resolve();
    }

    this.currentDirection = dir;

    const { x: targetTileX, y: targetTileY } = this.getTargetTileForDirection(dir);

    if (!this.canMoveTo(targetTileX, targetTileY)) {
      if (this.onMoveBlocked) {
        this.onMoveBlocked(dir);
      }
      return Promise.reject(new Error('Movement blocked'));
    }

    return this.moveTo(targetTileX, targetTileY);
  }

  /**
   * Get target tile coordinates for a direction
   */
  private getTargetTileForDirection(dir: MoveDirection): { x: number; y: number } {
    let targetTileX = this.tileX;
    let targetTileY = this.tileY;

    switch (dir) {
      case 'up':
        targetTileY--;
        break;
      case 'down':
        targetTileY++;
        break;
      case 'left':
        targetTileX--;
        break;
      case 'right':
        targetTileX++;
        break;
    }

    return { x: targetTileX, y: targetTileY };
  }

  /**
   * Check if can move to tile position
   */
  canMoveTo(tileX: number, tileY: number): boolean {
    return !this.collisionMap.isSolid(tileX, tileY);
  }

  /**
   * Check if can move in direction
   */
  canMoveDirection(dir: MoveDirection): boolean {
    const { x, y } = this.getTargetTileForDirection(dir);
    return this.canMoveTo(x, y);
  }

  /**
   * Update movement interpolation
   */
  update(dt: number): void {
    if (!this.moving) {
      // Process queued moves
      if (this.moveQueue.length > 0) {
        const next = this.moveQueue.shift()!;
        if (this.canMoveTo(next.targetX, next.targetY)) {
          this.moveTo(next.targetX, next.targetY);
        }
      }
      return;
    }

    // Calculate movement delta
    const moveDistance = this.speed * dt;

    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance <= moveDistance) {
      // Reached target
      this.x = this.targetX;
      this.y = this.targetY;
      this.tileX = Math.floor(this.x / this.tileWidth);
      this.tileY = Math.floor(this.y / this.tileHeight);
      this.moving = false;

      if (this.onMoveComplete) {
        this.onMoveComplete(this.tileX, this.tileY);
      }
    } else {
      // Interpolate position
      const ratio = moveDistance / distance;
      this.x += dx * ratio;
      this.y += dy * ratio;

      // Update progress
      const totalDistance = Math.abs(this.targetX - this.x) + Math.abs(this.targetY - this.y);
      const tileDistance = this.tileWidth; // Assuming square tiles
      this.moveProgress = 1 - totalDistance / tileDistance;
    }
  }

  /**
   * Get current position in pixels
   */
  getPosition(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }

  /**
   * Get current tile position
   */
  getTilePosition(): { x: number; y: number } {
    return { x: this.tileX, y: this.tileY };
  }

  /**
   * Get center position in pixels
   */
  getCenterPosition(): { x: number; y: number } {
    return {
      x: this.x + this.tileWidth / 2,
      y: this.y + this.tileHeight / 2,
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
  getDirection(): MoveDirection {
    return this.currentDirection;
  }

  /**
   * Get movement progress (0-1)
   */
  getProgress(): number {
    return this.moveProgress;
  }

  /**
   * Stop current movement
   */
  stop(): void {
    if (this.moving) {
      // Snap to grid
      this.x = this.tileX * this.tileWidth;
      this.y = this.tileY * this.tileHeight;
      this.targetX = this.x;
      this.targetY = this.y;
      this.moving = false;
      this.moveQueue = [];
    }
  }

  /**
   * Clear movement queue
   */
  clearQueue(): void {
    this.moveQueue = [];
  }

  /**
   * Set movement speed
   */
  setSpeed(tilesPerSecond: number): void {
    this.speed = tilesPerSecond * this.tileWidth;
  }

  /**
   * Get movement speed in tiles per second
   */
  getSpeed(): number {
    return this.speed / this.tileWidth;
  }

  /**
   * Set maximum queue size
   */
  setMaxQueueSize(size: number): void {
    this.maxQueueSize = Math.max(0, size);
  }

  /**
   * Set collision map
   */
  setCollisionMap(map: TileMap): void {
    this.collisionMap = map;
  }

  /**
   * Set move start callback
   */
  onStart(callback: (dir: MoveDirection) => void): void {
    this.onMoveStart = callback;
  }

  /**
   * Set move complete callback
   */
  onComplete(callback: (x: number, y: number) => void): void {
    this.onMoveComplete = callback;
  }

  /**
   * Set move blocked callback
   */
  onBlocked(callback: (dir: MoveDirection) => void): void {
    this.onMoveBlocked = callback;
  }

  /**
   * Get distance to target in pixels
   */
  getDistanceToTarget(): number {
    const dx = this.targetX - this.x;
    const dy = this.targetY - this.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Check if position is aligned to grid
   */
  isAlignedToGrid(): boolean {
    return (
      this.x % this.tileWidth === 0 &&
      this.y % this.tileHeight === 0
    );
  }

  /**
   * Snap to nearest grid position
   */
  snapToGrid(): void {
    this.x = Math.round(this.x / this.tileWidth) * this.tileWidth;
    this.y = Math.round(this.y / this.tileHeight) * this.tileHeight;
    this.tileX = Math.floor(this.x / this.tileWidth);
    this.tileY = Math.floor(this.y / this.tileHeight);
    this.targetX = this.x;
    this.targetY = this.y;
    this.moving = false;
  }

  /**
   * Teleport to tile position (instant, no animation)
   */
  teleport(tileX: number, tileY: number): void {
    this.setTilePosition(tileX, tileY);
    this.clearQueue();
  }
}
