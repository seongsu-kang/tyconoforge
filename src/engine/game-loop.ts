/* =========================================================
   GAME LOOP — requestAnimationFrame Wrapper

   Fixed timestep update with variable rendering.
   FPS counter, delta time smoothing, pause/resume support.
   ========================================================= */

export interface GameLoopConfig {
  /** Target FPS (default: 60) */
  targetFPS?: number;
  /** Use fixed timestep */
  fixedTimestep?: boolean;
  /** Fixed timestep duration in ms (default: 16.667 for 60fps) */
  timestep?: number;
  /** Maximum frame delta (prevent spiral of death) */
  maxDelta?: number;
}

type UpdateCallback = (deltaTime: number) => void;
type RenderCallback = () => void;

/* ── Game Loop Implementation ──────────────────────── */

export class GameLoop {
  private targetFPS: number;
  private fixedTimestep: boolean;
  private timestep: number;
  private maxDelta: number;
  private frameTime: number; // ms per frame at target FPS

  private updateFn: UpdateCallback | null = null;
  private renderFn: RenderCallback | null = null;

  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private currentFPS = 0;
  private frameCount = 0;
  private fpsTimer = 0;
  private fpsHistory: number[] = [];
  private elapsedTime = 0;

  private running = false;
  private paused = false;

  constructor(config?: GameLoopConfig) {
    this.targetFPS = config?.targetFPS ?? 60;
    this.fixedTimestep = config?.fixedTimestep ?? true;
    this.timestep = config?.timestep ?? 16.667;
    this.maxDelta = config?.maxDelta ?? 100;
    this.frameTime = this.timestep;
  }

  /**
   * Set update callback
   */
  onUpdate(callback: UpdateCallback): void {
    this.updateFn = callback;
  }

  /**
   * Set render callback
   */
  onRender(callback: RenderCallback): void {
    this.renderFn = callback;
  }

  /**
   * Start game loop
   * Supports both legacy (start(update, render)) and new (onUpdate/onRender + start()) APIs
   */
  start(updateFn?: UpdateCallback, renderFn?: RenderCallback): void {
    if (updateFn) this.updateFn = updateFn;
    if (renderFn) this.renderFn = renderFn;

    if (this.running) {
      console.warn('[GameLoop] Already running');
      return;
    }

    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.frameCount = 0;
    this.fpsTimer = 0;
    this.elapsedTime = 0;
    this.fpsHistory = [];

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
   * Get average FPS over last second
   */
  getAverageFPS(): number {
    if (this.fpsHistory.length === 0) return this.currentFPS;
    const sum = this.fpsHistory.reduce((a, b) => a + b, 0);
    return Math.round(sum / this.fpsHistory.length);
  }

  /**
   * Get total elapsed time in milliseconds
   */
  getElapsedTime(): number {
    return this.elapsedTime;
  }

  /**
   * Set target FPS
   */
  setTargetFPS(fps: number): void {
    this.targetFPS = fps;
    this.frameTime = 1000 / fps;
  }

  /**
   * Check if loop is running.
   */
  isRunning(): boolean {
    return this.running;
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    this.stop();
    this.updateFn = null;
    this.renderFn = null;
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
    if (deltaMs > this.maxDelta) {
      deltaMs = this.maxDelta;
    }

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
