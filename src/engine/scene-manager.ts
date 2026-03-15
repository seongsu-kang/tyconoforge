/* =========================================================
   SCENE MANAGER — Scene Stack with Lifecycle

   Manages scene transitions with async enter/exit hooks,
   scene stack for pause/resume, and data passing.
   ========================================================= */

import { eventBus } from './event-bus';

export interface Scene {
  /** Unique scene name */
  name: string;
  /** Called when scene becomes active (optional async) */
  enter?(data?: any): void | Promise<void>;
  /** Called every frame while scene is active */
  update?(dt: number): void;
  /** Called every frame to render scene */
  render?(ctx: CanvasRenderingContext2D): void;
  /** Called when scene is removed or replaced (optional async) */
  exit?(): void | Promise<void>;
  /** Called when scene is paused (another scene pushed on top) */
  pause?(): void;
  /** Called when scene is resumed (top scene popped) */
  resume?(): void;
}

/* ── Scene Manager Implementation ──────────────────── */

class SceneManager {
  private scenes = new Map<string, Scene>();
  private sceneStack: Scene[] = [];
  private transitioning = false;
  private transitionEffect: TransitionEffect | null = null;

  /**
   * Register a scene for later use.
   * @param name - Unique scene identifier
   * @param scene - Scene implementation
   */
  registerScene(name: string, scene: Scene): void {
    if (this.scenes.has(name)) {
      console.warn(`[SceneManager] Scene "${name}" already registered, overwriting`);
    }
    this.scenes.set(name, { ...scene, name });
  }

  /**
   * Push a new scene onto the stack (pauses current scene).
   * @param name - Scene name (must be registered)
   * @param data - Optional data to pass to scene.enter()
   */
  async pushScene(name: string, data?: any): Promise<void> {
    if (this.transitioning) {
      console.warn('[SceneManager] Already transitioning, ignoring pushScene');
      return;
    }

    const scene = this.scenes.get(name);
    if (!scene) {
      throw new Error(`[SceneManager] Scene "${name}" not registered`);
    }

    this.transitioning = true;

    // Pause current scene
    const currentScene = this.getCurrentScene();
    if (currentScene?.pause) {
      currentScene.pause();
    }

    // Enter new scene
    this.sceneStack.push(scene);
    eventBus.emit('scene:enter', { name, data });

    if (scene.enter) {
      await scene.enter(data);
    }

    this.transitioning = false;
  }

  /**
   * Pop the top scene from the stack (resumes previous scene).
   */
  async popScene(): Promise<void> {
    if (this.transitioning) {
      console.warn('[SceneManager] Already transitioning, ignoring popScene');
      return;
    }

    if (this.sceneStack.length === 0) {
      console.warn('[SceneManager] No scene to pop');
      return;
    }

    this.transitioning = true;

    // Exit current scene
    const currentScene = this.sceneStack.pop()!;
    eventBus.emit('scene:exit', { name: currentScene.name });

    if (currentScene.exit) {
      await currentScene.exit();
    }

    // Resume previous scene
    const previousScene = this.getCurrentScene();
    if (previousScene?.resume) {
      previousScene.resume();
    }

    this.transitioning = false;
  }

  /**
   * Replace the current scene with a new one (no stack change).
   * @param name - Scene name (must be registered)
   * @param data - Optional data to pass to scene.enter()
   */
  async replaceScene(name: string, data?: any): Promise<void> {
    if (this.transitioning) {
      console.warn('[SceneManager] Already transitioning, ignoring replaceScene');
      return;
    }

    const scene = this.scenes.get(name);
    if (!scene) {
      throw new Error(`[SceneManager] Scene "${name}" not registered`);
    }

    this.transitioning = true;

    // Exit current scene
    const currentScene = this.getCurrentScene();
    if (currentScene) {
      eventBus.emit('scene:exit', { name: currentScene.name });
      if (currentScene.exit) {
        await currentScene.exit();
      }
      this.sceneStack.pop();
    }

    // Enter new scene
    this.sceneStack.push(scene);
    eventBus.emit('scene:enter', { name, data });

    if (scene.enter) {
      await scene.enter(data);
    }

    this.transitioning = false;
  }

  /**
   * Get the currently active scene (top of stack).
   */
  getCurrentScene(): Scene | null {
    return this.sceneStack.length > 0
      ? this.sceneStack[this.sceneStack.length - 1]
      : null;
  }

  /**
   * Get the scene stack depth.
   */
  getStackDepth(): number {
    return this.sceneStack.length;
  }

  /**
   * Check if a scene is registered.
   * @param name - Scene name
   */
  hasScene(name: string): boolean {
    return this.scenes.has(name);
  }

  /**
   * Unregister a scene.
   * @param name - Scene name
   */
  unregisterScene(name: string): void {
    this.scenes.delete(name);
  }

  /**
   * Clear all scenes (useful for cleanup).
   */
  async clearAll(): Promise<void> {
    // Exit all scenes in reverse order
    while (this.sceneStack.length > 0) {
      await this.popScene();
    }
    this.scenes.clear();
  }

  /**
   * Update the current scene (call in game loop).
   * @param dt - Delta time in seconds
   */
  update(dt: number): void {
    if (this.transitioning) return;

    const currentScene = this.getCurrentScene();
    if (currentScene?.update) {
      currentScene.update(dt);
    }
  }

  /**
   * Render the current scene (call in game loop).
   * Optionally renders all scenes in stack (for overlay effects).
   * @param ctx - Canvas rendering context
   * @param renderAll - If true, render all scenes in stack (default: false)
   */
  render(ctx: CanvasRenderingContext2D, renderAll = false): void {
    if (this.transitioning && this.transitionEffect) {
      this.transitionEffect.render(ctx);
      return;
    }

    if (renderAll) {
      // Render all scenes from bottom to top (for overlays)
      for (const scene of this.sceneStack) {
        if (scene.render) {
          scene.render(ctx);
        }
      }
    } else {
      // Render only current scene
      const currentScene = this.getCurrentScene();
      if (currentScene?.render) {
        currentScene.render(ctx);
      }
    }
  }

  /* ── Transition Effects ────────────────────────────── */

  /**
   * Set a transition effect for scene changes.
   * @param effect - Transition effect implementation
   */
  setTransitionEffect(effect: TransitionEffect | null): void {
    this.transitionEffect = effect;
  }

  /**
   * Create a fade transition.
   * @param duration - Fade duration in milliseconds
   * @param color - Fade color (default: black)
   */
  createFadeTransition(duration = 500, color = '#000000'): TransitionEffect {
    return new FadeTransition(duration, color);
  }
}

/* ── Transition Effects ────────────────────────────── */

export interface TransitionEffect {
  /** Render the transition effect */
  render(ctx: CanvasRenderingContext2D): void;
  /** Check if transition is complete */
  isComplete(): boolean;
  /** Reset transition state */
  reset(): void;
}

class FadeTransition implements TransitionEffect {
  private startTime = 0;
  private complete = false;

  constructor(
    private duration: number,
    private color: string,
  ) {
    this.reset();
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.complete) return;

    const elapsed = performance.now() - this.startTime;
    const progress = Math.min(elapsed / this.duration, 1);

    // Fade out (0 -> 1) then fade in (1 -> 0)
    const alpha = progress < 0.5
      ? progress * 2      // Fade out: 0 -> 1
      : (1 - progress) * 2; // Fade in: 1 -> 0

    ctx.fillStyle = this.color;
    ctx.globalAlpha = alpha;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.globalAlpha = 1;

    if (progress >= 1) {
      this.complete = true;
    }
  }

  isComplete(): boolean {
    return this.complete;
  }

  reset(): void {
    this.startTime = performance.now();
    this.complete = false;
  }
}

/* ── Global Singleton ──────────────────────────────── */

/**
 * Global scene manager instance.
 * Manages all game scenes with transitions and lifecycle hooks.
 */
export const sceneManager = new SceneManager();

// Export class for testing/custom instances
export { SceneManager };
