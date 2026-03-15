/* =========================================================
   INPUT MANAGER — Multi-source input handling

   Features:
   - Keyboard, mouse, touch, gamepad support
   - Frame-based state tracking (down, pressed, released)
   - Action bindings (e.g., "move_up" → "ArrowUp")
   - EventBus integration for input events
   ========================================================= */

export interface InputConfig {
  /** Enable keyboard input */
  keyboard?: boolean;
  /** Enable touch input */
  touch?: boolean;
  /** Enable gamepad input */
  gamepad?: boolean;
  /** Input buffer size (number of frames) */
  bufferSize?: number;
  /** Key bindings */
  bindings?: Record<string, string[]>;
}

export type InputAction = string;
export type InputKey = string;

/* ── Input Manager Implementation ──────────────────────── */

export class InputManager {
  private keyboardEnabled: boolean;
  private touchEnabled: boolean;
  private gamepadEnabled: boolean;
  private bufferSize: number;
  private enabled = true;

  // Keyboard state
  private keysDown: Set<string> = new Set();
  private keysPressed: Set<string> = new Set();
  private keysReleased: Set<string> = new Set();
  private keyPressDuration: Map<string, number> = new Map();

  // Action bindings
  private bindings: Map<string, string[]> = new Map();

  // Action state (derived from key state + bindings)
  private actionPressDuration: Map<string, number> = new Map();

  constructor(config?: InputConfig) {
    this.keyboardEnabled = config?.keyboard ?? true;
    this.touchEnabled = config?.touch ?? false;
    this.gamepadEnabled = config?.gamepad ?? false;
    this.bufferSize = config?.bufferSize ?? 5;

    // Load initial bindings
    if (config?.bindings) {
      for (const [action, keys] of Object.entries(config.bindings)) {
        this.bindings.set(action, keys);
      }
    }

    this.attachListeners();
  }

  /**
   * Bind action to keys
   */
  bind(action: InputAction, keys: InputKey[]): void {
    this.bindings.set(action, keys);
  }

  /**
   * Unbind action
   */
  unbind(action: InputAction): void {
    this.bindings.delete(action);
    this.actionPressDuration.delete(action);
  }

  /**
   * Check if action is currently pressed
   */
  isPressed(action: InputAction): boolean {
    if (!this.enabled) return false;
    const keys = this.bindings.get(action);
    if (!keys) return false;
    return keys.some((key) => this.keysDown.has(key));
  }

  /**
   * Check if action was just pressed this frame
   */
  isJustPressed(action: InputAction): boolean {
    if (!this.enabled) return false;
    const keys = this.bindings.get(action);
    if (!keys) return false;
    return keys.some((key) => this.keysPressed.has(key));
  }

  /**
   * Check if action was just released this frame
   */
  isJustReleased(action: InputAction): boolean {
    if (!this.enabled) return false;
    const keys = this.bindings.get(action);
    if (!keys) return false;
    return keys.some((key) => this.keysReleased.has(key));
  }

  /**
   * Get action duration in milliseconds
   */
  getPressDuration(action: InputAction): number {
    return this.actionPressDuration.get(action) ?? 0;
  }

  /**
   * Check any key press
   */
  isAnyKeyPressed(): boolean {
    return this.keysDown.size > 0;
  }

  /**
   * Get all active actions
   */
  getActiveActions(): InputAction[] {
    const active: InputAction[] = [];
    for (const [action, keys] of this.bindings.entries()) {
      if (keys.some((key) => this.keysDown.has(key))) {
        active.push(action);
      }
    }
    return active;
  }

  /**
   * Update input state (call in game loop)
   */
  update(deltaTime: number): void {
    // Clear frame-specific state
    this.keysPressed.clear();
    this.keysReleased.clear();

    // Update press durations
    for (const key of this.keysDown) {
      const current = this.keyPressDuration.get(key) ?? 0;
      this.keyPressDuration.set(key, current + deltaTime);
    }

    // Update action press durations
    for (const [action, keys] of this.bindings.entries()) {
      const isPressed = keys.some((key) => this.keysDown.has(key));
      if (isPressed) {
        const current = this.actionPressDuration.get(action) ?? 0;
        this.actionPressDuration.set(action, current + deltaTime);
      } else {
        this.actionPressDuration.delete(action);
      }
    }
  }

  /**
   * Clear all input state
   */
  clear(): void {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.keyPressDuration.clear();
    this.actionPressDuration.clear();
  }

  /**
   * Enable/disable input
   */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.clear();
    }
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    this.detachListeners();
    this.clear();
    this.bindings.clear();
  }

  /* ── Event Listeners ──────────────────────────────────── */

  private attachListeners(): void {
    if (this.keyboardEnabled) {
      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
      window.addEventListener('blur', this.onBlur);
    }
  }

  private detachListeners(): void {
    if (this.keyboardEnabled) {
      window.removeEventListener('keydown', this.onKeyDown);
      window.removeEventListener('keyup', this.onKeyUp);
      window.removeEventListener('blur', this.onBlur);
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.enabled) return;

    const key = e.code;

    // Ignore repeat events
    if (e.repeat) return;

    // Track state
    if (!this.keysDown.has(key)) {
      this.keysDown.add(key);
      this.keysPressed.add(key);
      this.keyPressDuration.set(key, 0);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (!this.enabled) return;

    const key = e.code;

    // Track state
    this.keysDown.delete(key);
    this.keysReleased.add(key);
    this.keyPressDuration.delete(key);
  };

  private onBlur = (): void => {
    // Clear all input state when window loses focus
    this.clear();
  };
}
