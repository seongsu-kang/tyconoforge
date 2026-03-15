/* =========================================================
   TILE MAP — Tilemap Rendering with Tiled JSON Support

   Features:
   - Multi-layer tilemap rendering
   - Tiled JSON format parsing
   - Efficient viewport culling
   - Collision/walkable layer support
   - Coordinate conversion helpers
   ========================================================= */

import type { Camera } from './camera';

/* ── Types ─────────────────────────────────────────────── */

/**
 * Tiled JSON layer data format.
 */
export interface TiledLayer {
  name: string;
  data: number[];
  width?: number;
  height?: number;
  visible?: boolean;
  opacity?: number;
  properties?: Record<string, any>;
}

/**
 * Tiled JSON map data format.
 */
export interface TiledMapData {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
  tilesets?: any[];
  properties?: Record<string, any>;
}

/**
 * Tile info for collision detection.
 */
export interface TileInfo {
  id: number;
  layer: string;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
}

/* ── TileMap Implementation ────────────────────────────── */

export class TileMap {
  private mapData: TiledMapData;
  private tileset: HTMLImageElement;
  private tileSize: number;

  // Tileset configuration
  private tilesetColumns: number = 0;
  private tilesetRows: number = 0;

  // Cache for layer data
  private layerMap: Map<string, TiledLayer> = new Map();

  // Collision/walkable layers
  private collisionLayers: Set<string> = new Set();
  private walkableLayers: Set<string> = new Set();

  // Render optimization
  private enableCulling: boolean = true;
  private cullingMargin: number = 2; // Extra tiles to render outside viewport

  constructor(mapData: TiledMapData, tileset: HTMLImageElement, tileSize?: number) {
    this.mapData = mapData;
    this.tileset = tileset;
    this.tileSize = tileSize ?? mapData.tilewidth;

    // Calculate tileset dimensions
    this.tilesetColumns = Math.floor(tileset.width / this.tileSize);
    this.tilesetRows = Math.floor(tileset.height / this.tileSize);

    // Build layer lookup map
    this.buildLayerMap();

    // Detect collision/walkable layers from properties
    this.detectSpecialLayers();
  }

  /* ── Rendering ──────────────────────────────────────────── */

  /**
   * Render visible tilemap layers.
   * @param ctx - Canvas rendering context
   * @param camera - Camera for viewport culling
   * @param layerNames - Optional layer filter (renders all if omitted)
   */
  render(ctx: CanvasRenderingContext2D, camera: Camera, layerNames?: string[]): void {
    const layersToRender = layerNames ?? Array.from(this.layerMap.keys());

    // Get visible tile bounds from camera
    const bounds = this.enableCulling
      ? this.getVisibleTileBounds(camera)
      : {
          minX: 0,
          minY: 0,
          maxX: this.mapData.width - 1,
          maxY: this.mapData.height - 1,
        };

    // Render each layer
    for (const layerName of layersToRender) {
      const layer = this.layerMap.get(layerName);
      if (!layer) continue;

      // Skip invisible layers
      if (layer.visible === false) continue;

      this.renderLayer(ctx, layer, camera, bounds);
    }
  }

  /**
   * Render a single layer.
   */
  private renderLayer(
    ctx: CanvasRenderingContext2D,
    layer: TiledLayer,
    camera: Camera,
    bounds: { minX: number; minY: number; maxX: number; maxY: number },
  ): void {
    const opacity = layer.opacity ?? 1;

    // Apply layer opacity
    if (opacity !== 1) {
      ctx.globalAlpha = opacity;
    }

    // Render tiles in visible bounds
    for (let ty = bounds.minY; ty <= bounds.maxY; ty++) {
      for (let tx = bounds.minX; tx <= bounds.maxX; tx++) {
        const tileId = this.getTileAt(layer, tx, ty);

        // Skip empty tiles (ID 0)
        if (tileId === 0) continue;

        this.renderTile(ctx, tileId, tx, ty, camera);
      }
    }

    // Reset opacity
    if (opacity !== 1) {
      ctx.globalAlpha = 1;
    }
  }

  /**
   * Render a single tile.
   */
  private renderTile(
    ctx: CanvasRenderingContext2D,
    tileId: number,
    tx: number,
    ty: number,
    camera: Camera,
  ): void {
    // Calculate tile position in tileset (tile IDs start at 1)
    const tileIndex = tileId - 1;
    const srcX = (tileIndex % this.tilesetColumns) * this.tileSize;
    const srcY = Math.floor(tileIndex / this.tilesetColumns) * this.tileSize;

    // Calculate world position
    const worldX = tx * this.tileSize;
    const worldY = ty * this.tileSize;

    // Convert to screen position
    const screenPos = camera.worldToScreen(worldX, worldY);

    // Draw tile
    ctx.drawImage(
      this.tileset,
      srcX,
      srcY,
      this.tileSize,
      this.tileSize,
      Math.round(screenPos.x),
      Math.round(screenPos.y),
      this.tileSize,
      this.tileSize,
    );
  }

  /* ── Tile Access ────────────────────────────────────────── */

  /**
   * Get tile ID at position in a specific layer.
   * @param layerName - Layer name or layer object
   * @param tx - Tile X coordinate
   * @param ty - Tile Y coordinate
   * @returns Tile ID (0 if empty or out of bounds)
   */
  getTile(layerName: string | TiledLayer, tx: number, ty: number): number {
    const layer = typeof layerName === 'string' ? this.layerMap.get(layerName) : layerName;
    if (!layer) return 0;

    return this.getTileAt(layer, tx, ty);
  }

  /**
   * Set tile ID at position in a specific layer.
   * @param layerName - Layer name
   * @param tx - Tile X coordinate
   * @param ty - Tile Y coordinate
   * @param tileId - New tile ID
   */
  setTile(layerName: string, tx: number, ty: number, tileId: number): void {
    const layer = this.layerMap.get(layerName);
    if (!layer) {
      console.warn(`[TileMap] Layer "${layerName}" not found`);
      return;
    }

    if (!this.isInBounds(tx, ty)) {
      console.warn(`[TileMap] Tile position (${tx}, ${ty}) out of bounds`);
      return;
    }

    const index = ty * this.mapData.width + tx;
    layer.data[index] = tileId;
  }

  /**
   * Get tile from layer data array.
   */
  private getTileAt(layer: TiledLayer, tx: number, ty: number): number {
    if (!this.isInBounds(tx, ty)) return 0;

    const index = ty * this.mapData.width + tx;
    return layer.data[index] ?? 0;
  }

  /**
   * Get all tiles at a position (across all layers).
   * @param tx - Tile X coordinate
   * @param ty - Tile Y coordinate
   * @returns Array of tile info
   */
  getTilesAt(tx: number, ty: number): TileInfo[] {
    const tiles: TileInfo[] = [];
    const worldPos = this.tileToWorld(tx, ty);

    for (const [layerName, layer] of this.layerMap) {
      const tileId = this.getTileAt(layer, tx, ty);
      if (tileId !== 0) {
        tiles.push({
          id: tileId,
          layer: layerName,
          x: tx,
          y: ty,
          worldX: worldPos.x,
          worldY: worldPos.y,
        });
      }
    }

    return tiles;
  }

  /* ── Collision Detection ────────────────────────────────── */

  /**
   * Check if a tile position is walkable (no collision).
   * @param tx - Tile X coordinate
   * @param ty - Tile Y coordinate
   * @returns True if walkable, false if blocked or out of bounds
   */
  isTileWalkable(tx: number, ty: number): boolean {
    // Out of bounds = not walkable
    if (!this.isInBounds(tx, ty)) return false;

    // Check collision layers (any non-zero tile = blocked)
    for (const layerName of this.collisionLayers) {
      const layer = this.layerMap.get(layerName);
      if (!layer) continue;

      const tileId = this.getTileAt(layer, tx, ty);
      if (tileId !== 0) {
        return false; // Collision detected
      }
    }

    // Check walkable layers (must have at least one walkable tile)
    if (this.walkableLayers.size > 0) {
      let hasWalkableTile = false;

      for (const layerName of this.walkableLayers) {
        const layer = this.layerMap.get(layerName);
        if (!layer) continue;

        const tileId = this.getTileAt(layer, tx, ty);
        if (tileId !== 0) {
          hasWalkableTile = true;
          break;
        }
      }

      return hasWalkableTile;
    }

    // Default: walkable if no collision
    return true;
  }

  /**
   * Check if a world position is walkable.
   * @param worldX - World X coordinate (pixels)
   * @param worldY - World Y coordinate (pixels)
   */
  isWorldPositionWalkable(worldX: number, worldY: number): boolean {
    const tile = this.worldToTile(worldX, worldY);
    return this.isTileWalkable(tile.tx, tile.ty);
  }

  /**
   * Get collision layer names.
   */
  getCollisionLayers(): string[] {
    return Array.from(this.collisionLayers);
  }

  /**
   * Get walkable layer names.
   */
  getWalkableLayers(): string[] {
    return Array.from(this.walkableLayers);
  }

  /**
   * Add a collision layer.
   */
  addCollisionLayer(layerName: string): void {
    if (this.layerMap.has(layerName)) {
      this.collisionLayers.add(layerName);
    }
  }

  /**
   * Add a walkable layer.
   */
  addWalkableLayer(layerName: string): void {
    if (this.layerMap.has(layerName)) {
      this.walkableLayers.add(layerName);
    }
  }

  /* ── Coordinate Conversion ──────────────────────────────── */

  /**
   * Convert world pixel coordinates to tile coordinates.
   * @param worldX - World X coordinate (pixels)
   * @param worldY - World Y coordinate (pixels)
   * @returns Tile coordinates
   */
  worldToTile(worldX: number, worldY: number): { tx: number; ty: number } {
    return {
      tx: Math.floor(worldX / this.tileSize),
      ty: Math.floor(worldY / this.tileSize),
    };
  }

  /**
   * Convert tile coordinates to world pixel coordinates (top-left of tile).
   * @param tx - Tile X coordinate
   * @param ty - Tile Y coordinate
   * @returns World pixel coordinates
   */
  tileToWorld(tx: number, ty: number): { x: number; y: number } {
    return {
      x: tx * this.tileSize,
      y: ty * this.tileSize,
    };
  }

  /**
   * Get tile center position in world coordinates.
   * @param tx - Tile X coordinate
   * @param ty - Tile Y coordinate
   */
  getTileCenter(tx: number, ty: number): { x: number; y: number } {
    const halfTile = this.tileSize / 2;
    return {
      x: tx * this.tileSize + halfTile,
      y: ty * this.tileSize + halfTile,
    };
  }

  /* ── Map Info ────────────────────────────────────────────── */

  /**
   * Get map width in tiles.
   */
  getWidth(): number {
    return this.mapData.width;
  }

  /**
   * Get map height in tiles.
   */
  getHeight(): number {
    return this.mapData.height;
  }

  /**
   * Get tile size in pixels.
   */
  getTileSize(): number {
    return this.tileSize;
  }

  /**
   * Get map width in pixels.
   */
  getPixelWidth(): number {
    return this.mapData.width * this.tileSize;
  }

  /**
   * Get map height in pixels.
   */
  getPixelHeight(): number {
    return this.mapData.height * this.tileSize;
  }

  /**
   * Get layer by name.
   */
  getLayer(layerName: string): TiledLayer | undefined {
    return this.layerMap.get(layerName);
  }

  /**
   * Get all layer names.
   */
  getLayerNames(): string[] {
    return Array.from(this.layerMap.keys());
  }

  /**
   * Check if layer exists.
   */
  hasLayer(layerName: string): boolean {
    return this.layerMap.has(layerName);
  }

  /**
   * Get raw map data.
   */
  getMapData(): TiledMapData {
    return this.mapData;
  }

  /**
   * Get tileset image.
   */
  getTileset(): HTMLImageElement {
    return this.tileset;
  }

  /* ── Culling & Optimization ─────────────────────────────── */

  /**
   * Enable/disable viewport culling.
   */
  setCullingEnabled(enabled: boolean): void {
    this.enableCulling = enabled;
  }

  /**
   * Set culling margin (extra tiles to render outside viewport).
   */
  setCullingMargin(margin: number): void {
    this.cullingMargin = margin;
  }

  /**
   * Get visible tile bounds based on camera viewport.
   */
  private getVisibleTileBounds(camera: Camera): {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } {
    const viewport = camera.getViewport();

    // Convert viewport to tile coordinates
    const topLeft = this.worldToTile(viewport.x, viewport.y);
    const bottomRight = this.worldToTile(
      viewport.x + viewport.width,
      viewport.y + viewport.height,
    );

    // Apply margin and clamp to map bounds
    return {
      minX: Math.max(0, topLeft.tx - this.cullingMargin),
      minY: Math.max(0, topLeft.ty - this.cullingMargin),
      maxX: Math.min(this.mapData.width - 1, bottomRight.tx + this.cullingMargin),
      maxY: Math.min(this.mapData.height - 1, bottomRight.ty + this.cullingMargin),
    };
  }

  /* ── Utilities ───────────────────────────────────────────── */

  /**
   * Check if tile coordinates are within map bounds.
   */
  private isInBounds(tx: number, ty: number): boolean {
    return tx >= 0 && tx < this.mapData.width && ty >= 0 && ty < this.mapData.height;
  }

  /**
   * Build layer lookup map for quick access.
   */
  private buildLayerMap(): void {
    this.layerMap.clear();

    for (const layer of this.mapData.layers) {
      // Ensure layer has data array
      if (!layer.data) {
        layer.data = [];
      }

      // Set default visibility
      if (layer.visible === undefined) {
        layer.visible = true;
      }

      this.layerMap.set(layer.name, layer);
    }
  }

  /**
   * Detect collision and walkable layers from properties.
   */
  private detectSpecialLayers(): void {
    for (const [layerName, layer] of this.layerMap) {
      const props = layer.properties ?? {};

      // Check for collision property
      if (props.collision === true || props.collide === true || layerName.toLowerCase().includes('collision')) {
        this.collisionLayers.add(layerName);
      }

      // Check for walkable property
      if (props.walkable === true || layerName.toLowerCase().includes('walkable')) {
        this.walkableLayers.add(layerName);
      }
    }
  }

  /**
   * Find tiles by ID across all layers.
   * @param tileId - Tile ID to search for
   * @param layerName - Optional layer filter
   * @returns Array of tile positions
   */
  findTiles(tileId: number, layerName?: string): Array<{ tx: number; ty: number; layer: string }> {
    const results: Array<{ tx: number; ty: number; layer: string }> = [];

    const layersToSearch = layerName ? [this.layerMap.get(layerName)] : Array.from(this.layerMap.values());

    for (const layer of layersToSearch) {
      if (!layer) continue;

      for (let ty = 0; ty < this.mapData.height; ty++) {
        for (let tx = 0; tx < this.mapData.width; tx++) {
          if (this.getTileAt(layer, tx, ty) === tileId) {
            results.push({ tx, ty, layer: layer.name });
          }
        }
      }
    }

    return results;
  }

  /**
   * Get neighbors of a tile (4-directional).
   * @param tx - Tile X coordinate
   * @param ty - Tile Y coordinate
   * @param includeDiagonals - Include diagonal neighbors (8-directional)
   */
  getNeighbors(
    tx: number,
    ty: number,
    includeDiagonals: boolean = false,
  ): Array<{ tx: number; ty: number; direction: string }> {
    const neighbors: Array<{ tx: number; ty: number; direction: string }> = [];

    // Cardinal directions
    const directions = [
      { dx: 0, dy: -1, name: 'up' },
      { dx: 0, dy: 1, name: 'down' },
      { dx: -1, dy: 0, name: 'left' },
      { dx: 1, dy: 0, name: 'right' },
    ];

    // Add diagonals if requested
    if (includeDiagonals) {
      directions.push(
        { dx: -1, dy: -1, name: 'up-left' },
        { dx: 1, dy: -1, name: 'up-right' },
        { dx: -1, dy: 1, name: 'down-left' },
        { dx: 1, dy: 1, name: 'down-right' },
      );
    }

    for (const { dx, dy, name } of directions) {
      const nx = tx + dx;
      const ny = ty + dy;

      if (this.isInBounds(nx, ny)) {
        neighbors.push({ tx: nx, ty: ny, direction: name });
      }
    }

    return neighbors;
  }

  /**
   * Get layer property value.
   * @param layerName - Layer name
   * @param propertyName - Property key
   * @param defaultValue - Default value if not found
   */
  getLayerProperty<T = any>(layerName: string, propertyName: string, defaultValue?: T): T | undefined {
    const layer = this.layerMap.get(layerName);
    if (!layer || !layer.properties) return defaultValue;

    return layer.properties[propertyName] ?? defaultValue;
  }

  /**
   * Set layer visibility.
   */
  setLayerVisible(layerName: string, visible: boolean): void {
    const layer = this.layerMap.get(layerName);
    if (layer) {
      layer.visible = visible;
    }
  }

  /**
   * Set layer opacity.
   */
  setLayerOpacity(layerName: string, opacity: number): void {
    const layer = this.layerMap.get(layerName);
    if (layer) {
      layer.opacity = Math.max(0, Math.min(1, opacity));
    }
  }
}
