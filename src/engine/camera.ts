/* =========================================================
   CAMERA — Viewport with smooth following and boundary clamping

   Features:
   - Smooth interpolation (lerp)
   - Map boundary clamping
   - Camera shake effect
   - Dead zone support
   ========================================================= */

export interface CameraConfig {
  /** Viewport width in pixels */
  viewportWidth: number;
  /** Viewport height in pixels */
  viewportHeight: number;
  /** Initial zoom level (default: 1.0) */
  zoom?: number;
  /** Smooth follow speed (0 = instant, 1 = very slow) */
  smoothSpeed?: number;
  /** Map boundaries (for constraint) */
  mapBounds?: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
  /** @deprecated Use mapBounds instead */
  worldWidth?: number;
  /** @deprecated Use mapBounds instead */
  worldHeight?: number;
  /** @deprecated Use smoothSpeed instead */
  followLerp?: number;
}

export interface CameraTransform {
  x: number;      // Camera center X
  y: number;      // Camera center Y
  zoom: number;   // Zoom level
}

export class Camera {
  private x: number = 0;
  private y: number = 0;
  private targetX: number = 0;
  private targetY: number = 0;
  private followTargetX: number | null = null;
  private followTargetY: number | null = null;

  private viewportWidth: number;
  private viewportHeight: number;
  private minX: number = 0;
  private minY: number = 0;
  private maxX: number = 0;
  private maxY: number = 0;
  private smoothSpeed: number;
  private zoom: number;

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
    this.zoom = config.zoom ?? 1.0;
    this.smoothSpeed = config.smoothSpeed ?? config.followLerp ?? 0.1;

    // Handle mapBounds or legacy worldWidth/worldHeight
    if (config.mapBounds) {
      this.minX = config.mapBounds.minX;
      this.minY = config.mapBounds.minY;
      this.maxX = config.mapBounds.maxX;
      this.maxY = config.mapBounds.maxY;
    } else if (config.worldWidth !== undefined && config.worldHeight !== undefined) {
      this.minX = 0;
      this.minY = 0;
      this.maxX = config.worldWidth;
      this.maxY = config.worldHeight;
    }

    // Center camera initially
    const centerX = (this.minX + this.maxX) / 2;
    const centerY = (this.minY + this.maxY) / 2;
    this.x = centerX - this.viewportWidth / 2;
    this.y = centerY - this.viewportHeight / 2;
    this.targetX = this.x;
    this.targetY = this.y;
    this.clampPosition();
  }

  /**
   * Follow target position
   */
  follow(targetX: number, targetY: number): void {
    this.followTargetX = targetX;
    this.followTargetY = targetY;
    this.targetX = targetX - this.viewportWidth / 2;
    this.targetY = targetY - this.viewportHeight / 2;
  }

  /**
   * Stop following target (legacy)
   */
  unfollow(): void {
    this.followTargetX = null;
    this.followTargetY = null;
  }

  /**
   * Set dead zone dimensions (area where target can move without camera moving)
   */
  setDeadZone(width: number, height: number): void {
    this.deadZoneWidth = width;
    this.deadZoneHeight = height;
  }

  /**
   * Update camera (call in game loop)
   */
  update(deltaTime: number): void {
    // Update follow target
    if (this.followTargetX !== null && this.followTargetY !== null) {
      const targetCenterX = this.followTargetX;
      const targetCenterY = this.followTargetY;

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

    // Smooth interpolation to target position
    this.x += (this.targetX - this.x) * this.smoothSpeed;
    this.y += (this.targetY - this.y) * this.smoothSpeed;

    this.clampPosition();

    // Update camera shake
    if (this.shakeDuration > 0) {
      this.shakeElapsed += deltaTime;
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
   * Clamp camera position to map boundaries
   */
  private clampPosition(): void {
    const maxCameraX = Math.max(this.minX, this.maxX - this.viewportWidth);
    const maxCameraY = Math.max(this.minY, this.maxY - this.viewportHeight);

    this.x = Math.max(this.minX, Math.min(maxCameraX, this.x));
    this.y = Math.max(this.minY, Math.min(maxCameraY, this.y));
  }

  /**
   * Shake camera (for effects)
   */
  shake(intensity: number, duration: number): void {
    this.shakeIntensity = intensity;
    this.shakeDuration = duration;
    this.shakeElapsed = 0;
  }

  /**
   * Stop shake
   */
  stopShake(): void {
    this.shakeDuration = 0;
    this.shakeElapsed = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
  }

  /**
   * Set zoom level
   */
  setZoom(zoom: number): void {
    this.zoom = Math.max(0.1, zoom);
  }

  /**
   * Get zoom level
   */
  getZoom(): number {
    return this.zoom;
  }

  /**
   * Get camera transform for rendering
   */
  getTransform(): CameraTransform {
    return {
      x: this.x + this.viewportWidth / 2 + this.shakeOffsetX,
      y: this.y + this.viewportHeight / 2 + this.shakeOffsetY,
      zoom: this.zoom,
    };
  }

  /**
   * Convert world coordinates to screen coordinates
   */
  worldToScreen(worldX: number, worldY: number): { screenX: number; screenY: number } {
    return {
      screenX: (worldX - this.x) * this.zoom + this.shakeOffsetX,
      screenY: (worldY - this.y) * this.zoom + this.shakeOffsetY,
    };
  }

  /**
   * Convert screen coordinates to world coordinates
   */
  screenToWorld(screenX: number, screenY: number): { worldX: number; worldY: number } {
    return {
      worldX: (screenX - this.shakeOffsetX) / this.zoom + this.x,
      worldY: (screenY - this.shakeOffsetY) / this.zoom + this.y,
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
   * Set map boundaries
   */
  setBounds(minX: number, minY: number, maxX: number, maxY: number): void {
    this.minX = minX;
    this.minY = minY;
    this.maxX = maxX;
    this.maxY = maxY;
    this.clampPosition();
  }

  /**
   * Update world bounds (legacy)
   * @deprecated Use setBounds() instead
   */
  setWorldBounds(width: number, height: number): void {
    this.setBounds(0, 0, width, height);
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

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    this.stopShake();
    this.followTargetX = null;
    this.followTargetY = null;
  }
}
