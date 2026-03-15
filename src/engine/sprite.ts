/* =========================================================
   SPRITE — Sprite sheet animations with directional support

   Features:
   - Frame-based animation
   - Directional sprite sheets (4-dir or 8-dir)
   - Animation events (onComplete, onFrame)
   - Frame skipping for performance
   ========================================================= */

export interface SpriteSheetConfig {
  image: HTMLImageElement;
  frameWidth: number;
  frameHeight: number;
  animations: Record<string, AnimationDef>;
  defaultAnimation?: string;
}

export interface AnimationDef {
  frames: number[]; // frame indices
  fps: number;
  loop?: boolean;
  onComplete?: () => void;
  onFrame?: (frame: number) => void;
}

export type Direction = 'up' | 'down' | 'left' | 'right' | 'up-left' | 'up-right' | 'down-left' | 'down-right';

export class Sprite {
  private image: HTMLImageElement;
  private frameWidth: number;
  private frameHeight: number;
  private animations: Map<string, AnimationDef>;
  private currentAnimation: string | null = null;
  private currentFrame: number = 0;
  private frameTime: number = 0;
  private playing: boolean = false;
  private direction: Direction = 'down';

  // Animation state
  private animationFrameIndex: number = 0; // index into animation.frames array
  private animationTime: number = 0;

  // Sprite sheet layout
  private columns: number;
  private rows: number;

  // Rendering options
  private flipX: boolean = false;
  private flipY: boolean = false;
  private rotation: number = 0;
  private scale: number = 1;
  private opacity: number = 1;

  // Offset for rendering
  private offsetX: number = 0;
  private offsetY: number = 0;

  constructor(config: SpriteSheetConfig) {
    this.image = config.image;
    this.frameWidth = config.frameWidth;
    this.frameHeight = config.frameHeight;

    this.columns = Math.floor(this.image.width / this.frameWidth);
    this.rows = Math.floor(this.image.height / this.frameHeight);

    this.animations = new Map();
    for (const [name, anim] of Object.entries(config.animations)) {
      this.animations.set(name, anim);
    }

    // Play default animation if specified
    if (config.defaultAnimation) {
      this.play(config.defaultAnimation);
    }
  }

  /**
   * Play an animation by name
   */
  play(animationName: string, reset: boolean = true): void {
    const anim = this.animations.get(animationName);
    if (!anim) {
      console.warn(`Animation "${animationName}" not found`);
      return;
    }

    if (this.currentAnimation === animationName && !reset) {
      return; // Already playing this animation
    }

    this.currentAnimation = animationName;
    if (reset) {
      this.animationFrameIndex = 0;
      this.animationTime = 0;
    }
    this.playing = true;
    this.updateCurrentFrame();
  }

  /**
   * Stop current animation
   */
  stop(): void {
    this.playing = false;
  }

  /**
   * Pause current animation
   */
  pause(): void {
    this.playing = false;
  }

  /**
   * Resume current animation
   */
  resume(): void {
    this.playing = true;
  }

  /**
   * Reset current animation to first frame
   */
  reset(): void {
    this.animationFrameIndex = 0;
    this.animationTime = 0;
    this.updateCurrentFrame();
  }

  /**
   * Update animation state
   */
  update(dt: number): void {
    if (!this.playing || !this.currentAnimation) return;

    const anim = this.animations.get(this.currentAnimation);
    if (!anim || anim.frames.length === 0) return;

    const frameDuration = 1000 / anim.fps; // ms per frame
    this.animationTime += dt * 1000; // dt is in seconds

    while (this.animationTime >= frameDuration) {
      this.animationTime -= frameDuration;
      this.animationFrameIndex++;

      // Check if animation completed
      if (this.animationFrameIndex >= anim.frames.length) {
        if (anim.loop) {
          this.animationFrameIndex = 0;
        } else {
          this.animationFrameIndex = anim.frames.length - 1;
          this.playing = false;
          if (anim.onComplete) {
            anim.onComplete();
          }
        }
      }

      this.updateCurrentFrame();

      // Trigger frame callback
      if (anim.onFrame && this.playing) {
        anim.onFrame(this.currentFrame);
      }
    }
  }

  /**
   * Update current frame based on animation state
   */
  private updateCurrentFrame(): void {
    if (!this.currentAnimation) return;

    const anim = this.animations.get(this.currentAnimation);
    if (!anim) return;

    this.currentFrame = anim.frames[this.animationFrameIndex] ?? 0;
  }

  /**
   * Render sprite at given position
   */
  render(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    if (!this.image.complete) return;

    const sourceX = (this.currentFrame % this.columns) * this.frameWidth;
    const sourceY = Math.floor(this.currentFrame / this.columns) * this.frameHeight;

    const destX = x + this.offsetX;
    const destY = y + this.offsetY;
    const destWidth = this.frameWidth * this.scale;
    const destHeight = this.frameHeight * this.scale;

    ctx.save();

    // Apply transformations
    ctx.globalAlpha = this.opacity;

    if (this.rotation !== 0 || this.flipX || this.flipY) {
      ctx.translate(destX + destWidth / 2, destY + destHeight / 2);
      ctx.rotate(this.rotation);
      ctx.scale(this.flipX ? -1 : 1, this.flipY ? -1 : 1);
      ctx.drawImage(
        this.image,
        sourceX,
        sourceY,
        this.frameWidth,
        this.frameHeight,
        -destWidth / 2,
        -destHeight / 2,
        destWidth,
        destHeight,
      );
    } else {
      ctx.drawImage(
        this.image,
        sourceX,
        sourceY,
        this.frameWidth,
        this.frameHeight,
        destX,
        destY,
        destWidth,
        destHeight,
      );
    }

    ctx.restore();
  }

  /**
   * Render a specific frame (for static sprites)
   */
  renderFrame(ctx: CanvasRenderingContext2D, x: number, y: number, frameIndex: number): void {
    if (!this.image.complete) return;

    const sourceX = (frameIndex % this.columns) * this.frameWidth;
    const sourceY = Math.floor(frameIndex / this.columns) * this.frameHeight;

    const destX = x + this.offsetX;
    const destY = y + this.offsetY;

    ctx.drawImage(
      this.image,
      sourceX,
      sourceY,
      this.frameWidth,
      this.frameHeight,
      destX,
      destY,
      this.frameWidth * this.scale,
      this.frameHeight * this.scale,
    );
  }

  /**
   * Set sprite direction (for directional animations)
   */
  setDirection(dir: Direction): void {
    this.direction = dir;

    // Auto-switch to directional animation if available
    if (this.currentAnimation) {
      const dirAnim = `${this.currentAnimation}_${dir}`;
      if (this.animations.has(dirAnim)) {
        this.play(dirAnim, false);
      }
    }
  }

  /**
   * Get current direction
   */
  getDirection(): Direction {
    return this.direction;
  }

  /**
   * Get current frame index
   */
  getCurrentFrame(): number {
    return this.currentFrame;
  }

  /**
   * Set current frame directly
   */
  setCurrentFrame(frame: number): void {
    this.currentFrame = Math.max(0, Math.min(frame, this.columns * this.rows - 1));
  }

  /**
   * Check if animation is playing
   */
  isPlaying(): boolean {
    return this.playing;
  }

  /**
   * Get current animation name
   */
  getCurrentAnimation(): string | null {
    return this.currentAnimation;
  }

  /**
   * Check if animation exists
   */
  hasAnimation(name: string): boolean {
    return this.animations.has(name);
  }

  /**
   * Add new animation at runtime
   */
  addAnimation(name: string, anim: AnimationDef): void {
    this.animations.set(name, anim);
  }

  /**
   * Remove animation
   */
  removeAnimation(name: string): void {
    this.animations.delete(name);
    if (this.currentAnimation === name) {
      this.stop();
      this.currentAnimation = null;
    }
  }

  /**
   * Set flip horizontal
   */
  setFlipX(flip: boolean): void {
    this.flipX = flip;
  }

  /**
   * Set flip vertical
   */
  setFlipY(flip: boolean): void {
    this.flipY = flip;
  }

  /**
   * Set rotation (in radians)
   */
  setRotation(radians: number): void {
    this.rotation = radians;
  }

  /**
   * Set scale
   */
  setScale(scale: number): void {
    this.scale = scale;
  }

  /**
   * Set opacity
   */
  setOpacity(opacity: number): void {
    this.opacity = Math.max(0, Math.min(1, opacity));
  }

  /**
   * Set rendering offset
   */
  setOffset(x: number, y: number): void {
    this.offsetX = x;
    this.offsetY = y;
  }

  /**
   * Get frame dimensions
   */
  getFrameSize(): { width: number; height: number } {
    return { width: this.frameWidth, height: this.frameHeight };
  }

  /**
   * Get total frame count
   */
  getTotalFrames(): number {
    return this.columns * this.rows;
  }

  /**
   * Get animation frame count
   */
  getAnimationFrameCount(animationName: string): number {
    const anim = this.animations.get(animationName);
    return anim ? anim.frames.length : 0;
  }

  /**
   * Get animation progress (0-1)
   */
  getAnimationProgress(): number {
    if (!this.currentAnimation) return 0;

    const anim = this.animations.get(this.currentAnimation);
    if (!anim || anim.frames.length === 0) return 0;

    return this.animationFrameIndex / anim.frames.length;
  }

  /**
   * Clone sprite (shares same image but independent animation state)
   */
  clone(): Sprite {
    const animations: Record<string, AnimationDef> = {};
    this.animations.forEach((anim, name) => {
      animations[name] = { ...anim };
    });

    return new Sprite({
      image: this.image,
      frameWidth: this.frameWidth,
      frameHeight: this.frameHeight,
      animations,
    });
  }

  /**
   * Create simple walking animation helper (4-directional)
   */
  static createWalkingAnimations(
    image: HTMLImageElement,
    frameWidth: number,
    frameHeight: number,
    fps: number = 8,
  ): SpriteSheetConfig {
    // Assumes sprite sheet layout:
    // Row 0: walk_down
    // Row 1: walk_left
    // Row 2: walk_right
    // Row 3: walk_up

    const columns = Math.floor(image.width / frameWidth);

    return {
      image,
      frameWidth,
      frameHeight,
      animations: {
        idle_down: { frames: [0], fps: 1, loop: true },
        idle_left: { frames: [columns], fps: 1, loop: true },
        idle_right: { frames: [columns * 2], fps: 1, loop: true },
        idle_up: { frames: [columns * 3], fps: 1, loop: true },
        walk_down: { frames: Array.from({ length: columns }, (_, i) => i), fps, loop: true },
        walk_left: { frames: Array.from({ length: columns }, (_, i) => columns + i), fps, loop: true },
        walk_right: { frames: Array.from({ length: columns }, (_, i) => columns * 2 + i), fps, loop: true },
        walk_up: { frames: Array.from({ length: columns }, (_, i) => columns * 3 + i), fps, loop: true },
      },
      defaultAnimation: 'idle_down',
    };
  }
}
