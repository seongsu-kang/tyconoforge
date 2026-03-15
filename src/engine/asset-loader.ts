/* =========================================================
   ASSET LOADER — Async resource loading with caching

   Features:
   - Promise-based async loading (images, JSON, audio)
   - Automatic caching to prevent duplicate fetches
   - Batch loading with progress tracking
   - Type-safe manifest format
   ========================================================= */

export type AssetType = 'image' | 'json' | 'audio';

export interface AssetManifest {
  [id: string]: {
    type: AssetType;
    url: string;
  };
}

export interface LoadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

/* ── Asset Loader Implementation ──────────────────────── */

export class AssetLoader {
  private cache: Map<string, any> = new Map();
  private loading: Map<string, Promise<any>> = new Map();
  private progress: LoadProgress = { loaded: 0, total: 0, percentage: 0 };

  /**
   * Load an image from URL.
   * Returns cached image if already loaded.
   */
  async loadImage(url: string): Promise<HTMLImageElement> {
    // Check cache first
    if (this.cache.has(url)) {
      return this.cache.get(url) as HTMLImageElement;
    }

    // Check if already loading
    if (this.loading.has(url)) {
      return this.loading.get(url) as Promise<HTMLImageElement>;
    }

    // Start loading
    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();

      img.onload = () => {
        this.cache.set(url, img);
        this.loading.delete(url);
        resolve(img);
      };

      img.onerror = () => {
        this.loading.delete(url);
        reject(new Error(`Failed to load image: ${url}`));
      };

      img.src = url;
    });

    this.loading.set(url, promise);
    return promise;
  }

  /**
   * Load JSON data from URL.
   * Returns cached data if already loaded.
   */
  async loadJSON<T = any>(url: string): Promise<T> {
    // Check cache first
    if (this.cache.has(url)) {
      return this.cache.get(url) as T;
    }

    // Check if already loading
    if (this.loading.has(url)) {
      return this.loading.get(url) as Promise<T>;
    }

    // Start loading
    const promise = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to load JSON: ${url} (${response.status})`);
        }
        return response.json();
      })
      .then((data: T) => {
        this.cache.set(url, data);
        this.loading.delete(url);
        return data;
      })
      .catch((error) => {
        this.loading.delete(url);
        throw error;
      });

    this.loading.set(url, promise);
    return promise;
  }

  /**
   * Load audio from URL.
   * Returns cached audio if already loaded.
   */
  async loadAudio(url: string): Promise<HTMLAudioElement> {
    // Check cache first
    if (this.cache.has(url)) {
      return this.cache.get(url) as HTMLAudioElement;
    }

    // Check if already loading
    if (this.loading.has(url)) {
      return this.loading.get(url) as Promise<HTMLAudioElement>;
    }

    // Start loading
    const promise = new Promise<HTMLAudioElement>((resolve, reject) => {
      const audio = new Audio();

      audio.oncanplaythrough = () => {
        this.cache.set(url, audio);
        this.loading.delete(url);
        resolve(audio);
      };

      audio.onerror = () => {
        this.loading.delete(url);
        reject(new Error(`Failed to load audio: ${url}`));
      };

      audio.src = url;
      audio.load();
    });

    this.loading.set(url, promise);
    return promise;
  }

  /**
   * Load multiple assets from a manifest.
   * Returns a Map of loaded assets keyed by their manifest ID.
   *
   * @example
   * const manifest = {
   *   'hero': { type: 'image', url: '/sprites/hero.png' },
   *   'map': { type: 'json', url: '/data/map.json' }
   * };
   * const assets = await loader.loadMultiple(manifest);
   * const heroImage = assets.get('hero');
   */
  async loadMultiple(manifest: AssetManifest): Promise<Map<string, any>> {
    const results = new Map<string, any>();
    const entries = Object.entries(manifest);

    // Reset progress
    this.progress = {
      loaded: 0,
      total: entries.length,
      percentage: 0,
    };

    // Load all assets
    const promises = entries.map(async ([id, asset]) => {
      try {
        let loadedAsset: any;

        switch (asset.type) {
          case 'image':
            loadedAsset = await this.loadImage(asset.url);
            break;
          case 'json':
            loadedAsset = await this.loadJSON(asset.url);
            break;
          case 'audio':
            loadedAsset = await this.loadAudio(asset.url);
            break;
          default:
            throw new Error(`Unknown asset type: ${asset.type}`);
        }

        results.set(id, loadedAsset);

        // Update progress
        this.progress.loaded++;
        this.progress.percentage = Math.round(
          (this.progress.loaded / this.progress.total) * 100
        );

        return { id, success: true };
      } catch (error) {
        console.error(`Failed to load asset "${id}":`, error);
        return { id, success: false, error };
      }
    });

    // Wait for all assets to load
    await Promise.all(promises);

    return results;
  }

  /**
   * Get a cached asset by URL or manifest ID.
   * Returns undefined if not loaded.
   */
  get<T = any>(id: string): T | undefined {
    return this.cache.get(id) as T | undefined;
  }

  /**
   * Check if an asset is already loaded.
   */
  has(id: string): boolean {
    return this.cache.has(id);
  }

  /**
   * Clear all cached assets.
   */
  clear(): void {
    this.cache.clear();
    this.loading.clear();
    this.progress = { loaded: 0, total: 0, percentage: 0 };
  }

  /**
   * Clear a specific cached asset.
   */
  remove(id: string): void {
    this.cache.delete(id);
  }

  /**
   * Get current loading progress.
   */
  getProgress(): LoadProgress {
    return { ...this.progress };
  }

  /**
   * Check if currently loading any assets.
   */
  isLoading(): boolean {
    return this.loading.size > 0;
  }

  /**
   * Get all cached asset IDs.
   */
  getCachedIds(): string[] {
    return Array.from(this.cache.keys());
  }

  /**
   * Get cache size (number of cached assets).
   */
  getCacheSize(): number {
    return this.cache.size;
  }
}
