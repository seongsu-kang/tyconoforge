/* =========================================================
   ASSET LOADER — Async resource loading with caching

   Features:
   - Promise-based async loading (images, JSON, audio)
   - Automatic caching to prevent duplicate fetches
   - Batch loading with progress tracking
   - Type-safe manifest format
   ========================================================= */

export interface AssetConfig {
  /** Asset type */
  type: 'image' | 'json' | 'audio';
  /** Asset URL */
  url: string;
  /** Asset key for retrieval */
  key: string;
}

export interface LoadProgress {
  /** Total assets to load */
  total: number;
  /** Assets loaded */
  loaded: number;
  /** Loading percentage (0-100) */
  percent: number;
  /** Currently loading asset key */
  current: string;
}

/* ── Asset Loader Implementation ──────────────────────── */

export class AssetLoader {
  private cache: Map<string, any> = new Map();
  private loading: Map<string, Promise<any>> = new Map();
  private progress: LoadProgress = { loaded: 0, total: 0, percent: 0, current: '' };

  /**
   * Load single image
   */
  async loadImage(key: string, url: string): Promise<HTMLImageElement> {
    // Check cache first
    if (this.cache.has(key)) {
      return this.cache.get(key) as HTMLImageElement;
    }

    // Check if already loading
    if (this.loading.has(key)) {
      return this.loading.get(key) as Promise<HTMLImageElement>;
    }

    // Start loading
    this.progress.current = key;
    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();

      img.onload = () => {
        this.cache.set(key, img);
        this.loading.delete(key);
        resolve(img);
      };

      img.onerror = () => {
        this.loading.delete(key);
        reject(new Error(`Failed to load image: ${url}`));
      };

      img.src = url;
    });

    this.loading.set(key, promise);
    return promise;
  }

  /**
   * Load single JSON
   */
  async loadJSON<T = any>(key: string, url: string): Promise<T> {
    // Check cache first
    if (this.cache.has(key)) {
      return this.cache.get(key) as T;
    }

    // Check if already loading
    if (this.loading.has(key)) {
      return this.loading.get(key) as Promise<T>;
    }

    // Start loading
    this.progress.current = key;
    const promise = fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to load JSON: ${url} (${response.status})`);
        }
        return response.json();
      })
      .then((data: T) => {
        this.cache.set(key, data);
        this.loading.delete(key);
        return data;
      })
      .catch((error) => {
        this.loading.delete(key);
        throw error;
      });

    this.loading.set(key, promise);
    return promise;
  }

  /**
   * Load single audio
   */
  async loadAudio(key: string, url: string): Promise<HTMLAudioElement> {
    // Check cache first
    if (this.cache.has(key)) {
      return this.cache.get(key) as HTMLAudioElement;
    }

    // Check if already loading
    if (this.loading.has(key)) {
      return this.loading.get(key) as Promise<HTMLAudioElement>;
    }

    // Start loading
    this.progress.current = key;
    const promise = new Promise<HTMLAudioElement>((resolve, reject) => {
      const audio = new Audio();

      audio.oncanplaythrough = () => {
        this.cache.set(key, audio);
        this.loading.delete(key);
        resolve(audio);
      };

      audio.onerror = () => {
        this.loading.delete(key);
        reject(new Error(`Failed to load audio: ${url}`));
      };

      audio.src = url;
      audio.load();
    });

    this.loading.set(key, promise);
    return promise;
  }

  /**
   * Load multiple assets
   */
  async loadAssets(assets: AssetConfig[]): Promise<void> {
    // Reset progress
    this.progress = {
      loaded: 0,
      total: assets.length,
      percent: 0,
      current: '',
    };

    // Load all assets
    const promises = assets.map(async (asset) => {
      try {
        this.progress.current = asset.key;

        switch (asset.type) {
          case 'image':
            await this.loadImage(asset.key, asset.url);
            break;
          case 'json':
            await this.loadJSON(asset.key, asset.url);
            break;
          case 'audio':
            await this.loadAudio(asset.key, asset.url);
            break;
          default:
            throw new Error(`Unknown asset type: ${asset.type}`);
        }

        // Update progress
        this.progress.loaded++;
        this.progress.percent = Math.round(
          (this.progress.loaded / this.progress.total) * 100
        );

        return { key: asset.key, success: true };
      } catch (error) {
        console.error(`Failed to load asset "${asset.key}":`, error);
        return { key: asset.key, success: false, error };
      }
    });

    // Wait for all assets to load
    await Promise.all(promises);
  }

  /**
   * Get loaded image
   */
  getImage(key: string): HTMLImageElement | null {
    return this.cache.get(key) ?? null;
  }

  /**
   * Get loaded JSON
   */
  getJSON<T = any>(key: string): T | null {
    return this.cache.get(key) ?? null;
  }

  /**
   * Get loaded audio
   */
  getAudio(key: string): HTMLAudioElement | null {
    return this.cache.get(key) ?? null;
  }

  /**
   * Check if asset is loaded
   */
  has(key: string): boolean {
    return this.cache.has(key);
  }

  /**
   * Get load progress
   */
  getProgress(): LoadProgress {
    return { ...this.progress };
  }

  /**
   * Clear cache
   */
  clear(): void {
    this.cache.clear();
    this.loading.clear();
    this.progress = { loaded: 0, total: 0, percent: 0, current: '' };
  }

  /**
   * Remove specific asset from cache
   */
  remove(key: string): void {
    this.cache.delete(key);
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    this.clear();
  }
}
