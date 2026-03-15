/* =========================================================
   INPUT MANAGER — Multi-source input handling

   Features:
   - Keyboard, mouse, touch, gamepad support
   - Frame-based state tracking (down, pressed, released)
   - Action bindings (e.g., "move_up" → "ArrowUp")
   - EventBus integration for input events
   ========================================================= */

import { EventBus } from './event-bus';

export type MouseButton = 0 | 1 | 2; // left, middle, right

export interface InputBindings {
  [action: string]: string | string[]; // action name → key(s)
}

/* ── Input Manager Implementation ──────────────────────── */

export class InputManager {
  private eventBus: EventBus;

  // Keyboard state
  private keysDown: Set<string> = new Set();
  private keysPressed: Set<string> = new Set();
  private keysReleased: Set<string> = new Set();

  // Mouse state
  private mousePosition = { x: 0, y: 0 };
  private mouseDown: Set<number> = new Set();
  private mousePressed: Set<number> = new Set();
  private mouseReleased: Set<number> = new Set();

  // Gamepad state
  private gamepads: Map<number, Gamepad> = new Map();
  private gamepadButtons: Map<string, boolean> = new Map(); // "pad:button" → state
  private gamepadAxes: Map<string, number> = new Map(); // "pad:axis" → value

  // Action bindings
  private bindings: Map<string, string[]> = new Map();

  // Canvas element for relative mouse position
  private canvas: HTMLCanvasElement | null = null;

  constructor(eventBus: EventBus) {
    this.eventBus = eventBus;
    this.attachListeners();
  }

  /* ── Keyboard ─────────────────────────────────────────── */

  /**
   * Check if a key is currently held down.
   */
  isKeyDown(key: string): boolean {
    return this.keysDown.has(key);
  }

  /**
   * Check if a key was pressed this frame (down edge).
   */
  wasKeyPressed(key: string): boolean {
    return this.keysPressed.has(key);
  }

  /**
   * Check if a key was released this frame (up edge).
   */
  wasKeyReleased(key: string): boolean {
    return this.keysReleased.has(key);
  }

  /* ── Mouse ────────────────────────────────────────────── */

  /**
   * Get current mouse position (relative to canvas if set, otherwise window).
   */
  getMousePosition(): { x: number; y: number } {
    return { ...this.mousePosition };
  }

  /**
   * Check if a mouse button is currently held down.
   */
  isMouseDown(button: MouseButton = 0): boolean {
    return this.mouseDown.has(button);
  }

  /**
   * Check if a mouse button was pressed this frame.
   */
  wasMousePressed(button: MouseButton = 0): boolean {
    return this.mousePressed.has(button);
  }

  /**
   * Check if a mouse button was released this frame.
   */
  wasMouseReleased(button: MouseButton = 0): boolean {
    return this.mouseReleased.has(button);
  }

  /**
   * Set canvas element for relative mouse coordinates.
   */
  setCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
  }

  /* ── Gamepad ──────────────────────────────────────────── */

  /**
   * Get gamepad axis value (-1 to 1).
   * @param padIndex - Gamepad index (0-3)
   * @param axisIndex - Axis index (0 = left X, 1 = left Y, 2 = right X, 3 = right Y)
   */
  getGamepadAxis(padIndex: number, axisIndex: number): number {
    const key = `${padIndex}:${axisIndex}`;
    return this.gamepadAxes.get(key) ?? 0;
  }

  /**
   * Check if a gamepad button is currently held down.
   * @param padIndex - Gamepad index (0-3)
   * @param buttonIndex - Button index (varies by controller)
   */
  isGamepadButtonDown(padIndex: number, buttonIndex: number): boolean {
    const key = `${padIndex}:${buttonIndex}`;
    return this.gamepadButtons.get(key) ?? false;
  }

  /**
   * Get all connected gamepads.
   */
  getGamepads(): Gamepad[] {
    return Array.from(this.gamepads.values());
  }

  /* ── Action Bindings ──────────────────────────────────── */

  /**
   * Bind an action to one or more keys.
   * @example
   * inputManager.bindKey('move_up', 'ArrowUp');
   * inputManager.bindKey('jump', ['Space', 'KeyW']);
   */
  bindKey(action: string, key: string | string[]): void {
    const keys = Array.isArray(key) ? key : [key];
    this.bindings.set(action, keys);
  }

  /**
   * Unbind an action.
   */
  unbindKey(action: string): void {
    this.bindings.delete(action);
  }

  /**
   * Check if an action is currently active (any bound key is down).
   */
  isActionActive(action: string): boolean {
    const keys = this.bindings.get(action);
    if (!keys) return false;
    return keys.some((key) => this.keysDown.has(key));
  }

  /**
   * Check if an action was pressed this frame.
   */
  wasActionPressed(action: string): boolean {
    const keys = this.bindings.get(action);
    if (!keys) return false;
    return keys.some((key) => this.keysPressed.has(key));
  }

  /**
   * Check if an action was released this frame.
   */
  wasActionReleased(action: string): boolean {
    const keys = this.bindings.get(action);
    if (!keys) return false;
    return keys.some((key) => this.keysReleased.has(key));
  }

  /**
   * Load bindings from an object.
   */
  loadBindings(bindings: InputBindings): void {
    for (const [action, key] of Object.entries(bindings)) {
      this.bindKey(action, key);
    }
  }

  /**
   * Get all current bindings.
   */
  getBindings(): InputBindings {
    const result: InputBindings = {};
    for (const [action, keys] of this.bindings.entries()) {
      result[action] = keys.length === 1 ? keys[0] : keys;
    }
    return result;
  }

  /* ── Update ───────────────────────────────────────────── */

  /**
   * Update input state. Call once per frame BEFORE processing input.
   * Clears "pressed" and "released" states from previous frame.
   */
  update(): void {
    // Clear frame-specific state
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.mousePressed.clear();
    this.mouseReleased.clear();

    // Update gamepad state
    this.updateGamepads();
  }

  /**
   * Cleanup event listeners.
   */
  destroy(): void {
    this.detachListeners();
    this.keysDown.clear();
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.mouseDown.clear();
    this.mousePressed.clear();
    this.mouseReleased.clear();
    this.gamepads.clear();
    this.gamepadButtons.clear();
    this.gamepadAxes.clear();
    this.bindings.clear();
  }

  /* ── Event Listeners ──────────────────────────────────── */

  private attachListeners(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
  }

  private detachListeners(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('gamepadconnected', this.onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const key = e.code;

    // Ignore repeat events
    if (e.repeat) return;

    // Track state
    if (!this.keysDown.has(key)) {
      this.keysDown.add(key);
      this.keysPressed.add(key);

      // Emit event
      this.eventBus.emit('input:keydown', { key, event: e });
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    const key = e.code;

    // Track state
    this.keysDown.delete(key);
    this.keysReleased.add(key);

    // Emit event
    this.eventBus.emit('input:keyup', { key, event: e });
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.canvas) {
      const rect = this.canvas.getBoundingClientRect();
      this.mousePosition.x = e.clientX - rect.left;
      this.mousePosition.y = e.clientY - rect.top;
    } else {
      this.mousePosition.x = e.clientX;
      this.mousePosition.y = e.clientY;
    }

    // Emit event
    this.eventBus.emit('input:mousemove', {
      x: this.mousePosition.x,
      y: this.mousePosition.y,
      event: e,
    });
  };

  private onMouseDown = (e: MouseEvent): void => {
    const button = e.button as MouseButton;

    if (!this.mouseDown.has(button)) {
      this.mouseDown.add(button);
      this.mousePressed.add(button);

      // Emit event
      this.eventBus.emit('input:mousedown', {
        button,
        x: this.mousePosition.x,
        y: this.mousePosition.y,
        event: e,
      });
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    const button = e.button as MouseButton;

    this.mouseDown.delete(button);
    this.mouseReleased.add(button);

    // Emit event
    this.eventBus.emit('input:mouseup', {
      button,
      x: this.mousePosition.x,
      y: this.mousePosition.y,
      event: e,
    });
  };

  private onBlur = (): void => {
    // Clear all input state when window loses focus
    this.keysDown.clear();
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.mouseDown.clear();
    this.mousePressed.clear();
    this.mouseReleased.clear();
  };

  private onGamepadConnected = (e: GamepadEvent): void => {
    console.log(`[InputManager] Gamepad connected: ${e.gamepad.id}`);
    this.gamepads.set(e.gamepad.index, e.gamepad);
  };

  private onGamepadDisconnected = (e: GamepadEvent): void => {
    console.log(`[InputManager] Gamepad disconnected: ${e.gamepad.id}`);
    this.gamepads.delete(e.gamepad.index);
  };

  private updateGamepads(): void {
    // Poll gamepads (Chrome doesn't fire events for buttons/axes)
    const pads = navigator.getGamepads();

    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad) continue;

      this.gamepads.set(pad.index, pad);

      // Update buttons
      for (let b = 0; b < pad.buttons.length; b++) {
        const key = `${pad.index}:${b}`;
        this.gamepadButtons.set(key, pad.buttons[b].pressed);
      }

      // Update axes
      for (let a = 0; a < pad.axes.length; a++) {
        const key = `${pad.index}:${a}`;
        // Apply dead zone
        const value = Math.abs(pad.axes[a]) < 0.1 ? 0 : pad.axes[a];
        this.gamepadAxes.set(key, value);
      }
    }
  }
}
