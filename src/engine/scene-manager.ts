/* =========================================================
   SCENE MANAGER — Scene lifecycle with transitions

   Features:
   - Scene lifecycle (enter/update/render/exit)
   - Scene stack for overlays/menus
   - Transition effects (fade, slide, none)
   - Data passing between scenes
   - GameLoop integration
   ========================================================= */

import { GameLoop } from './game-loop';
import { EventBus } from './event-bus';

export type TransitionEffect = 'fade' | 'slide' | 'none';

export interface Scene {
  /**
   * Called when scene becomes active.
   * @param data - Optional data passed from previous scene
   */
  enter(data?: any): void;

  /**
   * Called every frame during update phase.
   * @param dt - Delta time in seconds
   */
  update(dt: number): void;

  /**
   * Called every frame during render phase.
   * @param ctx - Canvas rendering context
   */
  render(ctx: CanvasRenderingContext2D): void;

  /**
   * Called when scene becomes inactive.
   */
  exit(): void;
}

interface SceneEntry {
  name: string;
  scene: Scene;
}

interface SceneTransition {
  effect: TransitionEffect;
  duration: number;
  elapsed: number;
  fromScene: string | null;
  toScene: string;
  data?: any;
}

/* ── Scene Manager Implementation ──────────────────────── */

export class SceneManager {
  private gameLoop: GameLoop;
  private eventBus: EventBus;

  // Scene registry
  private scenes: Map<string, Scene> = new Map();

  // Scene stack (top = current active scene)
  private sceneStack: SceneEntry[] = [];

  // Transition state
  private transition: SceneTransition | null = null;

  // Canvas for rendering
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  constructor(gameLoop: GameLoop, eventBus: EventBus) {
    this.gameLoop = gameLoop;
    this.eventBus = eventBus;
  }

  /**
   * Set canvas for rendering scenes.
   */
  setCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  /**
   * Register a scene with a unique name.
   */
  register(name: string, scene: Scene): void {
    if (this.scenes.has(name)) {
      console.warn(`[SceneManager] Scene "${name}" already registered, overwriting`);
    }
    this.scenes.set(name, scene);
  }

  /**
   * Unregister a scene.
   */
  unregister(name: string): void {
    this.scenes.delete(name);
  }

  /**
   * Switch to a new scene, replacing the entire stack.
   * @param name - Scene name
   * @param data - Optional data to pass to new scene
   * @param transition - Transition effect (default: 'none')
   */
  switch(name: string, data?: any, transition: TransitionEffect = 'none'): void {
    const scene = this.scenes.get(name);
    if (!scene) {
      console.error(`[SceneManager] Scene "${name}" not found`);
      return;
    }

    const currentScene = this.getCurrentScene();
    const currentName = this.sceneStack.length > 0 ? this.sceneStack[this.sceneStack.length - 1].name : null;

    // Start transition
    if (transition !== 'none') {
      this.transition = {
        effect: transition,
        duration: this.getTransitionDuration(transition),
        elapsed: 0,
        fromScene: currentName,
        toScene: name,
        data,
      };
    } else {
      // Immediate switch
      this.performSwitch(name, scene, data);
    }
  }

  /**
   * Push a new scene onto the stack (keeps previous scenes paused).
   * Useful for overlays, menus, dialogs.
   */
  push(name: string, data?: any): void {
    const scene = this.scenes.get(name);
    if (!scene) {
      console.error(`[SceneManager] Scene "${name}" not found`);
      return;
    }

    // Push new scene
    this.sceneStack.push({ name, scene });

    // Enter new scene
    scene.enter(data);

    // Emit event
    this.eventBus.emit('scene:push', { name, data });
  }

  /**
   * Pop the current scene from the stack, returning to previous scene.
   * Returns false if stack is empty or only has one scene.
   */
  pop(): boolean {
    if (this.sceneStack.length <= 1) {
      console.warn('[SceneManager] Cannot pop - stack has only one scene');
      return false;
    }

    // Exit current scene
    const current = this.sceneStack.pop()!;
    current.scene.exit();

    // Emit event
    this.eventBus.emit('scene:pop', { name: current.name });

    return true;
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
