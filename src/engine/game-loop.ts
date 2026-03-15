/* =========================================================
   GAME LOOP — requestAnimationFrame Wrapper

   Fixed timestep update with variable rendering.
   FPS counter, delta time smoothing, pause/resume support.
   ========================================================= */

export interface GameLoopConfig {
  /** Target FPS (default 60) */
  targetFPS?: number;
  /** Maximum delta time in ms to prevent spiral of death (default 100ms) */
  maxDeltaTime?: number;
}

/* ── Game Loop Implementation ──────────────────────── */

export class GameLoop {
  private targetFPS: number;
  private maxDeltaTime: number;
  private frameTime: number; // ms per frame at target FPS

  private updateFn: ((dt: number) => void) | null = null;
  private renderFn: (() => void) | null = null;

  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private currentFPS = 0;
  private frameCount = 0;
  private fpsTimer = 0;
  private deltaTime = 0;

  private running = false;
  private paused = false;

  constructor(config?: GameLoopConfig) {
    this.targetFPS = config?.targetFPS ?? 60;
    this.maxDeltaTime = config?.maxDeltaTime ?? 100;
    this.frameTime = 1000 / this.targetFPS;
  }

  /**
   * Start the game loop.
   * @param updateFn - Fixed timestep update callback (receives dt in seconds)
   * @param renderFn - Variable framerate render callback
   */
  start(updateFn: (dt: number) => void, renderFn: () => void): void {
    if (this.running) {
      console.warn('[GameLoop] Already running');
      return;
    }

    this.updateFn = updateFn;
    this.renderFn = renderFn;
    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.frameCount = 0;
    this.fpsTimer = 0;

    this.rafId = requestAnimationFrame((time) => this.loop(time));
  }

  /**
   * Stop the game loop completely.
   */
  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.running = false;
    this.paused = false;
  }

  /**
   * Pause the game loop (stops update, continues render).
   */
  pause(): void {
    if (!this.running) return;
    this.paused = true;
  }

  /**
   * Resume from pause.
   */
  resume(): void {
    if (!this.running) return;
    if (!this.paused) return;

    this.paused = false;
    this.lastTime = performance.now(); // Reset to avoid large delta jump
    this.accumulator = 0;
  }

  /**
   * Get current FPS (updated every second).
   */
  getFPS(): number {
    return this.currentFPS;
  }

  /**
   * Get last frame's delta time in milliseconds.
   */
  getDeltaTime(): number {
    return this.deltaTime;
  }

  /**
   * Check if loop is running.
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * Check if loop is paused.
   */
  isPaused(): boolean {
    return this.paused;
  }

  /* ── Internal Loop ─────────────────────────────────── */

  private loop(currentTime: number): void {
    if (!this.running) return;

    // Schedule next frame first
    this.rafId = requestAnimationFrame((time) => this.loop(time));

    // Calculate delta time
    let deltaMs = currentTime - this.lastTime;
    this.lastTime = currentTime;

    // Clamp delta to prevent spiral of death
    if (deltaMs > this.maxDeltaTime) {
      deltaMs = this.maxDeltaTime;
    }

    this.deltaTime = deltaMs;

    // Update FPS counter
    this.updateFPS(deltaMs);

    // Skip updates if paused (still render)
    if (this.paused) {
      if (this.renderFn) {
        this.renderFn();
      }
      return;
    }

    // Fixed timestep accumulator
    this.accumulator += deltaMs;

    // Run update at fixed intervals
    const dt = this.frameTime / 1000; // Convert to seconds
    while (this.accumulator >= this.frameTime) {
      if (this.updateFn) {
        this.updateFn(dt);
      }
      this.accumulator -= this.frameTime;
    }

    // Render at variable framerate
    if (this.renderFn) {
      this.renderFn();
    }
  }

  private updateFPS(deltaMs: number): void {
    this.frameCount++;
    this.fpsTimer += deltaMs;

    // Update FPS every second
    if (this.fpsTimer >= 1000) {
      this.currentFPS = Math.round((this.frameCount / this.fpsTimer) * 1000);
      this.frameCount = 0;
      this.fpsTimer = 0;
    }
  }
}
