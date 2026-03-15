/* =========================================================
   CAMERA — Viewport with smooth following and boundary clamping

   Features:
   - Smooth interpolation (lerp)
   - Map boundary clamping
   - Camera shake effect
   - Dead zone support
   ========================================================= */

export interface CameraConfig {
  viewportWidth: number;
  viewportHeight: number;
  worldWidth: number;
  worldHeight: number;
  followLerp?: number; // smoothness 0-1 (default 0.1)
}

export class Camera {
  private x: number = 0;
  private y: number = 0;
  private targetX: number = 0;
  private targetY: number = 0;
  private followTarget: { x: number; y: number } | null = null;

  private viewportWidth: number;
  private viewportHeight: number;
  private worldWidth: number;
  private worldHeight: number;
  private followLerp: number;

  // Camera shake state
  private shakeIntensity: number = 0;
  private shakeDuration: number = 0;
  private shakeElapsed: number = 0;
  private shakeOffsetX: number = 0;
  private shakeOffsetY: number = 0;

  // Dead zone
  private deadZoneWidth: number = 0;
  private deadZoneHeight: number = 0;

  constructor(config: CameraConfig) {
    this.viewportWidth = config.viewportWidth;
    this.viewportHeight = config.viewportHeight;
    this.worldWidth = config.worldWidth;
    this.worldHeight = config.worldHeight;
    this.followLerp = config.followLerp ?? 0.1;

    // Center camera initially
    this.x = this.worldWidth / 2 - this.viewportWidth / 2;
    this.y = this.worldHeight / 2 - this.viewportHeight / 2;
    this.targetX = this.x;
    this.targetY = this.y;
    this.clampPosition();
  }

  /**
   * Set camera target position (instant or lerped based on update)
   */
  setTarget(x: number, y: number): void {
    this.targetX = x - this.viewportWidth / 2;
    this.targetY = y - this.viewportHeight / 2;
  }

  /**
   * Follow a target object continuously
   */
  follow(target: { x: number; y: number }): void {
    this.followTarget = target;
    this.setTarget(target.x, target.y);
  }

  /**
   * Stop following target
   */
  unfollow(): void {
    this.followTarget = null;
  }

  /**
   * Set dead zone dimensions (area where target can move without camera moving)
   */
  setDeadZone(width: number, height: number): void {
    this.deadZoneWidth = width;
    this.deadZoneHeight = height;
  }

  /**
   * Update camera position with smooth interpolation
   */
  update(dt: number): void {
    // Update follow target
    if (this.followTarget) {
      const targetCenterX = this.followTarget.x;
      const targetCenterY = this.followTarget.y;

      // Apply dead zone
      const cameraCenterX = this.x + this.viewportWidth / 2;
      const cameraCenterY = this.y + this.viewportHeight / 2;

      const dx = targetCenterX - cameraCenterX;
      const dy = targetCenterY - cameraCenterY;

      // Only move camera if target is outside dead zone
      if (Math.abs(dx) > this.deadZoneWidth / 2) {
        this.targetX = targetCenterX - this.viewportWidth / 2;
      }
      if (Math.abs(dy) > this.deadZoneHeight / 2) {
        this.targetY = targetCenterY - this.viewportHeight / 2;
      }
    }

    // Smooth lerp to target position
    this.x += (this.targetX - this.x) * this.followLerp;
    this.y += (this.targetY - this.y) * this.followLerp;

    this.clampPosition();

    // Update camera shake
    if (this.shakeDuration > 0) {
      this.shakeElapsed += dt;
      if (this.shakeElapsed >= this.shakeDuration) {
        this.shakeDuration = 0;
        this.shakeOffsetX = 0;
        this.shakeOffsetY = 0;
      } else {
        // Random shake offset
        const progress = this.shakeElapsed / this.shakeDuration;
        const currentIntensity = this.shakeIntensity * (1 - progress);
        this.shakeOffsetX = (Math.random() - 0.5) * 2 * currentIntensity;
        this.shakeOffsetY = (Math.random() - 0.5) * 2 * currentIntensity;
      }
    }
  }

  /**
   * Clamp camera position to world boundaries
   */
  private clampPosition(): void {
    const minX = 0;
    const maxX = Math.max(0, this.worldWidth - this.viewportWidth);
    const minY = 0;
    const maxY = Math.max(0, this.worldHeight - this.viewportHeight);

    this.x = Math.max(minX, Math.min(maxX, this.x));
    this.y = Math.max(minY, Math.min(maxY, this.y));
  }

  /**
   * Trigger camera shake effect
   */
  shake(intensity: number, duration: number): void {
    this.shakeIntensity = intensity;
    this.shakeDuration = duration;
    this.shakeElapsed = 0;
  }

  /**
   * Convert world coordinates to screen coordinates
   */
  worldToScreen(x: number, y: number): { x: number; y: number } {
    return {
      x: x - this.x + this.shakeOffsetX,
      y: y - this.y + this.shakeOffsetY,
    };
  }

  /**
   * Convert screen coordinates to world coordinates
   */
  screenToWorld(x: number, y: number): { x: number; y: number } {
    return {
      x: x + this.x - this.shakeOffsetX,
      y: y + this.y - this.shakeOffsetY,
    };
  }

  /**
   * Get current viewport bounds in world coordinates
   */
  getViewport(): { x: number; y: number; width: number; height: number } {
    return {
      x: this.x,
      y: this.y,
      width: this.viewportWidth,
      height: this.viewportHeight,
    };
  }

  /**
   * Get camera position (top-left corner)
   */
  getPosition(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }

  /**
   * Set camera position directly (no lerp)
   */
  setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.targetX = x;
    this.targetY = y;
    this.clampPosition();
  }

  /**
   * Get camera center position
   */
  getCenter(): { x: number; y: number } {
    return {
      x: this.x + this.viewportWidth / 2,
      y: this.y + this.viewportHeight / 2,
    };
  }

  /**
   * Resize viewport
   */
  resize(width: number, height: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.clampPosition();
  }

  /**
   * Update world bounds
   */
  setWorldBounds(width: number, height: number): void {
    this.worldWidth = width;
    this.worldHeight = height;
    this.clampPosition();
  }

  /**
   * Check if a point is visible in the camera viewport
   */
  isVisible(x: number, y: number, margin: number = 0): boolean {
    return (
      x >= this.x - margin &&
      x <= this.x + this.viewportWidth + margin &&
      y >= this.y - margin &&
      y <= this.y + this.viewportHeight + margin
    );
  }

  /**
   * Check if a rectangle is visible in the camera viewport
   */
  isRectVisible(
    x: number,
    y: number,
    width: number,
    height: number,
    margin: number = 0,
  ): boolean {
    return (
      x + width >= this.x - margin &&
      x <= this.x + this.viewportWidth + margin &&
      y + height >= this.y - margin &&
      y <= this.y + this.viewportHeight + margin
    );
  }
}
