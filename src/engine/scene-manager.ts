/* =========================================================
   SCENE MANAGER — Scene lifecycle with transitions

   Features:
   - Scene lifecycle (enter/update/render/exit)
   - Scene stack for overlays/menus
   - Transition effects (fade, slide, none)
   - Data passing between scenes
   - GameLoop integration
   ========================================================= */

export interface SceneConfig {
  name: string;
}

export abstract class Scene {
  name: string;

  constructor(config: SceneConfig) {
    this.name = config.name;
  }

  /** Called when scene enters (pushed to stack) */
  abstract enter(data?: any): void;

  /** Called every frame */
  abstract update(deltaTime: number): void;

  /** Called every frame for rendering */
  abstract render(ctx: CanvasRenderingContext2D): void;

  /** Called when scene exits (popped from stack) */
  abstract exit(): void;

  /** Called when scene is paused (another scene pushed on top) */
  pause?(): void;

  /** Called when scene is resumed (top scene popped) */
  resume?(): void;
}

export interface TransitionConfig {
  /** Transition type */
  type: 'fade' | 'slide' | 'none';
  /** Transition duration in milliseconds */
  duration: number;
  /** Transition color (for fade) */
  color?: string;
  /** Transition direction (for slide) */
  direction?: 'up' | 'down' | 'left' | 'right';
}

interface SceneTransition {
  type: 'fade' | 'slide' | 'none';
  duration: number;
  elapsed: number;
  fromScene: Scene | null;
  toScene: Scene;
  data?: any;
  config?: TransitionConfig;
}

/* ── Scene Manager Implementation ──────────────────────── */

export class SceneManager {
  // Scene stack (top = current active scene)
  private sceneStack: Scene[] = [];

  // Transition state
  private transition: SceneTransition | null = null;

  constructor() {
    // No dependencies required
  }

  /**
   * Push scene to stack
   */
  push(scene: Scene, transition?: TransitionConfig, data?: any): void {
    if (transition && transition.type !== 'none') {
      this.startTransition(scene, transition, data, 'push');
      return;
    }

    // Pause current scene
    const current = this.getCurrentScene();
    if (current && current.pause) {
      current.pause();
    }

    // Push new scene
    this.sceneStack.push(scene);
    scene.enter(data);
  }

  /**
   * Pop current scene from stack
   */
  pop(transition?: TransitionConfig): void {
    if (this.sceneStack.length <= 1) {
      console.warn('[SceneManager] Cannot pop - only one scene in stack');
      return;
    }

    if (transition && transition.type !== 'none') {
      const current = this.getCurrentScene();
      const previous = this.sceneStack[this.sceneStack.length - 2];
      if (current && previous) {
        this.startTransition(previous, transition, undefined, 'pop');
      }
      return;
    }

    // Exit current scene
    const current = this.sceneStack.pop();
    if (current) {
      current.exit();
    }

    // Resume previous scene
    const previous = this.getCurrentScene();
    if (previous && previous.resume) {
      previous.resume();
    }
  }

  /**
   * Replace current scene
   */
  replace(scene: Scene, transition?: TransitionConfig, data?: any): void {
    if (this.sceneStack.length === 0) {
      this.push(scene, transition, data);
      return;
    }

    if (transition && transition.type !== 'none') {
      this.startTransition(scene, transition, data, 'replace');
      return;
    }

    // Exit current scene
    const current = this.sceneStack.pop();
    if (current) {
      current.exit();
    }

    // Push new scene
    this.sceneStack.push(scene);
    scene.enter(data);
  }

  /**
   * Clear all scenes and push new scene
   */
  reset(scene: Scene, transition?: TransitionConfig, data?: any): void {
    if (transition && transition.type !== 'none') {
      this.startTransition(scene, transition, data, 'reset');
      return;
    }

    // Exit all scenes
    for (const s of this.sceneStack) {
      s.exit();
    }

    // Clear stack
    this.sceneStack = [];

    // Push new scene
    this.sceneStack.push(scene);
    scene.enter(data);
  }

  /**
   * Get current active scene
   */
  getCurrentScene(): Scene | null {
    if (this.sceneStack.length === 0) return null;
    return this.sceneStack[this.sceneStack.length - 1];
  }

  /**
   * Get scene stack depth
   */
  getStackDepth(): number {
    return this.sceneStack.length;
  }

  /**
   * Update current scene
   */
  update(deltaTime: number): void {
    // Update transition
    if (this.transition) {
      this.updateTransition(deltaTime);
      return;
    }

    // Update current scene only (top of stack)
    const current = this.getCurrentScene();
    if (current) {
      current.update(deltaTime);
    }
  }

  /**
   * Render current scene (and transitions)
   */
  render(ctx: CanvasRenderingContext2D): void {
    // Render transition
    if (this.transition) {
      this.renderTransition(ctx);
      return;
    }

    // Render all scenes in stack (bottom to top)
    // This allows overlay scenes to render on top
    for (const scene of this.sceneStack) {
      scene.render(ctx);
    }
  }

  /**
   * Check if transition is active
   */
  isTransitioning(): boolean {
    return this.transition !== null;
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    // Exit all scenes
    for (const scene of this.sceneStack) {
      scene.exit();
    }

    this.sceneStack = [];
    this.transition = null;
  }

  /* ── Internal Transition Helpers ───────────────────────── */

  private startTransition(
    targetScene: Scene,
    config: TransitionConfig,
    data: any,
    mode: 'push' | 'pop' | 'replace' | 'reset',
  ): void {
    const current = this.getCurrentScene();

    this.transition = {
      type: config.type,
      duration: config.duration / 1000, // Convert to seconds
      elapsed: 0,
      fromScene: current,
      toScene: targetScene,
      data,
      config: { ...config, mode } as any,
    };
  }

  private updateTransition(deltaTime: number): void {
    if (!this.transition) return;

    this.transition.elapsed += deltaTime;

    // Check if transition complete
    if (this.transition.elapsed >= this.transition.duration) {
      // Complete transition based on mode
      const mode = (this.transition.config as any)?.mode;
      const { toScene, data } = this.transition;

      switch (mode) {
        case 'push':
          this.sceneStack.push(toScene);
          toScene.enter(data);
          break;
        case 'pop':
          const popped = this.sceneStack.pop();
          if (popped) popped.exit();
          const resumed = this.getCurrentScene();
          if (resumed && resumed.resume) resumed.resume();
          break;
        case 'replace':
          const replaced = this.sceneStack.pop();
          if (replaced) replaced.exit();
          this.sceneStack.push(toScene);
          toScene.enter(data);
          break;
        case 'reset':
          for (const s of this.sceneStack) s.exit();
          this.sceneStack = [toScene];
          toScene.enter(data);
          break;
      }

      this.transition = null;
    }
  }

  private renderTransition(ctx: CanvasRenderingContext2D): void {
    if (!this.transition) return;

    const progress = Math.min(1, this.transition.elapsed / this.transition.duration);
    const { type, config } = this.transition;

    switch (type) {
      case 'fade':
        this.renderFadeTransition(ctx, progress, config?.color ?? '#000000');
        break;
      case 'slide':
        this.renderSlideTransition(ctx, progress, config?.direction ?? 'left');
        break;
    }
  }

  private renderFadeTransition(ctx: CanvasRenderingContext2D, progress: number, color: string): void {
    const { fromScene, toScene } = this.transition!;

    // Render current or new scene
    if (progress < 0.5) {
      fromScene?.render(ctx);
    } else {
      toScene.render(ctx);
    }

    // Render fade overlay
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }

  private renderSlideTransition(
    ctx: CanvasRenderingContext2D,
    progress: number,
    direction: 'up' | 'down' | 'left' | 'right',
  ): void {
    const { fromScene, toScene } = this.transition!;
    const width = ctx.canvas.width;
    const height = ctx.canvas.height;

    let offsetX = 0;
    let offsetY = 0;

    switch (direction) {
      case 'left':
        offsetX = -progress * width;
        break;
      case 'right':
        offsetX = progress * width;
        break;
      case 'up':
        offsetY = -progress * height;
        break;
      case 'down':
        offsetY = progress * height;
        break;
    }

    ctx.save();

    // Render old scene sliding out
    ctx.translate(offsetX, offsetY);
    fromScene?.render(ctx);

    // Render new scene sliding in
    ctx.translate(
      direction === 'left' ? width : direction === 'right' ? -width : 0,
      direction === 'up' ? height : direction === 'down' ? -height : 0,
    );
    toScene.render(ctx);

    ctx.restore();
  }
}
