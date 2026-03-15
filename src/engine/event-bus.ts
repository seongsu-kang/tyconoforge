/* =========================================================
   EVENT BUS — Global Pub/Sub System

   Provides decoupled communication between engine modules.
   Zero dependencies, type-safe event handlers with cleanup.
   ========================================================= */

export type EventHandler<T = any> = (data: T) => void;

/* ── Event Bus Implementation ──────────────────────── */

class EventBus {
  private handlers: Map<string, Set<EventHandler>> = new Map();

  /**
   * Subscribe to an event. Returns unsubscribe function.
   * @param event - Event name
   * @param handler - Callback function
   * @returns Cleanup function to remove this handler
   */
  on<T = any>(event: string, handler: EventHandler<T>): () => void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler as EventHandler);

    // Return cleanup function
    return () => this.off(event, handler);
  }

  /**
   * Subscribe to an event, auto-remove after first trigger.
   * @param event - Event name
   * @param handler - Callback function
   */
  once<T = any>(event: string, handler: EventHandler<T>): void {
    const wrappedHandler = (data: T) => {
      handler(data);
      this.off(event, wrappedHandler as EventHandler);
    };
    this.on(event, wrappedHandler as EventHandler);
  }

  /**
   * Emit an event to all subscribers.
   * @param event - Event name
   * @param data - Optional event data
   */
  emit<T = any>(event: string, data?: T): void {
    const eventHandlers = this.handlers.get(event);
    if (!eventHandlers) return;

    // Execute all handlers (copy to avoid modification during iteration)
    const handlers = Array.from(eventHandlers);
    for (const handler of handlers) {
      try {
        handler(data);
      } catch (error) {
        console.error(`[EventBus] Error in handler for "${event}":`, error);
      }
    }
  }

  /**
   * Unsubscribe from an event.
   * @param event - Event name
   * @param handler - Optional specific handler to remove (removes all if omitted)
   */
  off(event: string, handler?: EventHandler): void {
    if (!handler) {
      // Remove all handlers for this event
      this.handlers.delete(event);
      return;
    }

    const eventHandlers = this.handlers.get(event);
    if (eventHandlers) {
      eventHandlers.delete(handler);
      if (eventHandlers.size === 0) {
        this.handlers.delete(event);
      }
    }
  }

  /**
   * Clear all event handlers.
   */
  clear(): void {
    this.handlers.clear();
  }

  /**
   * Get count of handlers for an event (debugging).
   */
  getHandlerCount(event: string): number {
    return this.handlers.get(event)?.size ?? 0;
  }

  /**
   * Get all registered event names (debugging).
   */
  getEventNames(): string[] {
    return Array.from(this.handlers.keys());
  }
}

/* ── Global Singleton ──────────────────────────────── */

/**
 * Global event bus instance.
 *
 * Standard events:
 * - `asset:loaded` - { url: string }
 * - `asset:error` - { url: string, error: Error }
 * - `asset:progress` - { loaded: number, total: number, percentage: number }
 * - `scene:enter` - { name: string, data?: any }
 * - `scene:exit` - { name: string }
 * - `input:keydown` - { key: string }
 * - `input:keyup` - { key: string }
 */
export const eventBus = new EventBus();

// Export class for testing/custom instances
export { EventBus };
