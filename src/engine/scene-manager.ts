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
   * Get the currently active scene.
   */
  getCurrentScene(): Scene | null {
    if (this.sceneStack.length === 0) return null;
    return this.sceneStack[this.sceneStack.length - 1].scene;
  }

  /**
   * Get the current scene name.
   */
  getCurrentSceneName(): string | null {
    if (this.sceneStack.length === 0) return null;
    return this.sceneStack[this.sceneStack.length - 1].name;
  }

  /**
   * Start the scene manager with initial scene.
   * Automatically starts the game loop.
   */
  start(initialScene: string, data?: any): void {
    if (!this.canvas || !this.ctx) {
      console.error('[SceneManager] Canvas not set. Call setCanvas() first.');
      return;
    }

    // Switch to initial scene
    this.switch(initialScene, data);

    // Start game loop
    this.gameLoop.start(
      (dt) => this.updateAll(dt),
      () => this.renderAll()
    );
  }

  /**
   * Stop the scene manager and game loop.
   */
  stop(): void {
    // Exit all scenes
    for (const entry of this.sceneStack) {
      entry.scene.exit();
    }

    this.sceneStack = [];
    this.transition = null;

    // Stop game loop
    this.gameLoop.stop();
  }

  /**
   * Pause the scene manager (stops updates but continues rendering).
   */
  pause(): void {
    this.gameLoop.pause();
  }

  /**
   * Resume the scene manager.
   */
  resume(): void {
    this.gameLoop.resume();
  }

  /* ── Internal Update/Render ───────────────────────────── */

  private updateAll(dt: number): void {
    // Update transition
    if (this.transition) {
      this.updateTransition(dt);
      return;
    }

    // Update current scene only (top of stack)
    const current = this.getCurrentScene();
    if (current) {
      current.update(dt);
    }
  }

  private renderAll(): void {
    if (!this.ctx) return;

    // Render transition
    if (this.transition) {
      this.renderTransition(this.ctx);
      return;
    }

    // Render all scenes in stack (bottom to top)
    // This allows overlay scenes to render on top
    for (const entry of this.sceneStack) {
      entry.scene.render(this.ctx);
    }
  }

  private performSwitch(name: string, scene: Scene, data?: any): void {
    // Exit all current scenes
    for (const entry of this.sceneStack) {
      entry.scene.exit();
      this.eventBus.emit('scene:exit', { name: entry.name });
    }

    // Clear stack
    this.sceneStack = [];

    // Push new scene
    this.sceneStack.push({ name, scene });

    // Enter new scene
    scene.enter(data);

    // Emit event
    this.eventBus.emit('scene:enter', { name, data });
  }

  private updateTransition(dt: number): void {
    if (!this.transition) return;

    this.transition.elapsed += dt;

    // Check if transition complete
    if (this.transition.elapsed >= this.transition.duration) {
      // Perform actual scene switch
      const scene = this.scenes.get(this.transition.toScene)!;
      this.performSwitch(this.transition.toScene, scene, this.transition.data);
      this.transition = null;
    }
  }

  private renderTransition(ctx: CanvasRenderingContext2D): void {
    if (!this.transition || !this.canvas) return;

    const progress = Math.min(1, this.transition.elapsed / this.transition.duration);

    switch (this.transition.effect) {
      case 'fade':
        this.renderFadeTransition(ctx, progress);
        break;
      case 'slide':
        this.renderSlideTransition(ctx, progress);
        break;
    }
  }

  private renderFadeTransition(ctx: CanvasRenderingContext2D, progress: number): void {
    if (!this.canvas) return;

    // Render fade to black
    ctx.fillStyle = 'black';
    ctx.globalAlpha = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.globalAlpha = 1;

    // At halfway point, switch scenes
    if (progress >= 0.5 && this.transition) {
      const toScene = this.scenes.get(this.transition.toScene);
      if (toScene) {
        toScene.render(ctx);
      }
    } else {
      const current = this.getCurrentScene();
      if (current) {
        current.render(ctx);
      }
    }
  }

  private renderSlideTransition(ctx: CanvasRenderingContext2D, progress: number): void {
    if (!this.canvas) return;

    const width = this.canvas.width;
    const offset = Math.floor(progress * width);

    // Save context
    ctx.save();

    // Render old scene sliding out
    ctx.translate(-offset, 0);
    const current = this.getCurrentScene();
    if (current) {
      current.render(ctx);
    }

    // Render new scene sliding in
    ctx.translate(width, 0);
    const toScene = this.scenes.get(this.transition!.toScene);
    if (toScene) {
      toScene.render(ctx);
    }

    // Restore context
    ctx.restore();
  }

  private getTransitionDuration(effect: TransitionEffect): number {
    switch (effect) {
      case 'fade':
        return 0.5; // 500ms
      case 'slide':
        return 0.3; // 300ms
      case 'none':
        return 0;
    }
  }

  /* ── Debug/Utility ────────────────────────────────────── */

  /**
   * Get all registered scene names.
   */
  getSceneNames(): string[] {
    return Array.from(this.scenes.keys());
  }

  /**
   * Get scene stack (debugging).
   */
  getSceneStack(): string[] {
    return this.sceneStack.map((entry) => entry.name);
  }

  /**
   * Check if a scene is registered.
   */
  hasScene(name: string): boolean {
    return this.scenes.has(name);
  }

  /**
   * Check if currently transitioning.
   */
  isTransitioning(): boolean {
    return this.transition !== null;
  }
}
