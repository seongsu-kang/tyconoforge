/* =========================================================
   EVENT BUS — Global Pub/Sub System

   Provides decoupled communication between engine modules.
   Zero dependencies, type-safe event handlers with cleanup.
   ========================================================= */

export type EventCallback<T = any> = (data: T) => void;

export interface EventSubscription {
  unsubscribe(): void;
}

/* ── Event Bus Implementation ──────────────────────── */

class EventBus {
  private handlers: Map<string, Set<EventCallback>> = new Map();

  /**
   * Subscribe to event
   */
  on<T = any>(event: string, callback: EventCallback<T>): EventSubscription {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(callback as EventCallback);

    // Return subscription object
    return {
      unsubscribe: () => this.off(event, callback),
    };
  }

  /**
   * Subscribe to event (once)
   */
  once<T = any>(event: string, callback: EventCallback<T>): EventSubscription {
    const wrappedHandler = (data: T) => {
      callback(data);
      this.off(event, wrappedHandler as EventCallback);
    };
    return this.on(event, wrappedHandler as EventCallback);
  }

  /**
   * Emit event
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
   * Remove specific callback
   */
  off(event: string, callback: EventCallback): void {
    const eventHandlers = this.handlers.get(event);
    if (eventHandlers) {
      eventHandlers.delete(callback);
      if (eventHandlers.size === 0) {
        this.handlers.delete(event);
      }
    }
  }

  /**
   * Remove all listeners for event
   */
  removeAllListeners(event?: string): void {
    if (event) {
      this.handlers.delete(event);
    } else {
      this.handlers.clear();
    }
  }

  /**
   * Get listener count for event
   */
  listenerCount(event: string): number {
    return this.handlers.get(event)?.size ?? 0;
  }

  /**
   * Check if event has listeners
   */
  hasListeners(event: string): boolean {
    const handlers = this.handlers.get(event);
    return handlers !== undefined && handlers.size > 0;
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    this.handlers.clear();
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
