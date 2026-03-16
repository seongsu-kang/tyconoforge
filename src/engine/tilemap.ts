/* =========================================================
   TILEMAP — Tiled JSON loader with layered rendering and collision

   Features:
   - Tiled JSON v1.9+ support
   - Multiple layers (background, collision, foreground)
   - Tile properties (solid, damage, trigger)
   - Viewport culling (only render visible tiles)
   ========================================================= */

import type { Camera } from './camera';

/** Tiled JSON tilemap data */
export interface TiledMapData {
  width: number;          // Map width in tiles
  height: number;         // Map height in tiles
  tilewidth: number;      // Tile width in pixels
  tileheight: number;     // Tile height in pixels
  layers: TileLayer[];    // Tile layers
  tilesets: TilesetDef[]; // Tileset definitions
}

export interface TileMapConfig {
  /** Tiled JSON tilemap data */
  data: TiledMapData;
  /** Tile size in pixels (default: from data) */
  tileSize?: number;
  /** Tileset images (optional if colorMap provided) */
  tilesets?: HTMLImageElement[];
  /**
   * Programmatic tile rendering — map tile GID to color/pattern.
   * When provided, tiles are rendered as colored rectangles instead of tileset images.
   * Useful when no tileset images are available (AI-generated maps).
   *
   * Example:
   *   colorMap: { 1: '#4a7c3f', 2: '#8b7355', 3: '#3498db', 4: '#2d5016' }
   *   // or with patterns:
   *   colorMap: { 1: { fill: '#4a7c3f', stroke: '#3d6b35', label: '🌿' } }
   */
  colorMap?: Record<number, string | { fill: string; stroke?: string; label?: string }>;
}

export interface TileLayer {
  name: string;           // Layer name (e.g., "ground", "collision", "foreground")
  type: "tilelayer";
  width: number;          // Layer width in tiles
  height: number;         // Layer height in tiles
  data: number[];         // Tile GIDs (flat array, row-major)
  visible: boolean;       // Layer visibility
  opacity: number;        // 0.0 - 1.0
  properties?: Record<string, any>; // Custom properties
  offsetX?: number;
  offsetY?: number;
}

export interface TilesetDef {
  firstgid: number;       // First global tile ID
  name: string;           // Tileset name
  tilewidth: number;      // Tile width
  tileheight: number;     // Tile height
  imagewidth: number;     // Tileset image width
  imageheight: number;    // Tileset image height
  columns: number;        // Columns in tileset
  tilecount: number;      // Total tiles
  image: string;          // Image file path
  tiles?: TileProperties[]; // Per-tile properties
}

export interface TileProperties {
  id: number;             // Local tile ID
  properties?: {
    collision?: boolean;  // Is this tile collidable?
    interact?: boolean;   // Is this tile interactable?
    type?: string;        // Custom type (e.g., "water", "door")
  };
}

/** Internal tileset representation with loaded image */
export interface TileSet {
  name: string;
  image: HTMLImageElement;
  firstGid: number;
  tileWidth: number;
  tileHeight: number;
  imageWidth: number;
  imageHeight: number;
  tileCount: number;
  columns: number;
  spacing: number;
  margin: number;
  tileProperties?: Map<number, Record<string, any>>;
}

/** Legacy Tiled property format */
interface TiledProperty {
  name: string;
  type: string;
  value: any;
}

/** Default color palette for programmatic rendering when no colorMap provided */
const DEFAULT_TILE_COLORS: Record<number, string> = {
  1: '#4a7c3f', // grass (dark green)
  2: '#8b7355', // dirt/path (brown)
  3: '#3498db', // water (blue)
  4: '#2d5016', // tree/forest (darker green)
  5: '#95a5a6', // stone/rock (gray)
  6: '#c0392b', // lava/danger (red)
  7: '#f39c12', // sand (yellow)
  8: '#7f8c8d', // wall (dark gray)
  9: '#e8d5b7', // wood/floor (light brown)
  10: '#2c3e50', // cave/dark (very dark)
  11: '#27ae60', // bush (medium green)
  12: '#d4a574', // bridge (tan)
  13: '#ecf0f1', // snow (white)
  14: '#8e44ad', // magic/crystal (purple)
  15: '#e67e22', // roof (orange)
  16: '#1abc9c', // shallow water (teal)
};

export class TileMap {
  private tileWidth: number;
  private tileHeight: number;
  private mapWidth: number;
  private mapHeight: number;
  private layers: TileLayer[];
  private tilesets: TileSet[];
  private colorMap: Record<number, string | { fill: string; stroke?: string; label?: string }> | null;

  // Cache for rendering
  private layerCanvases: Map<string, HTMLCanvasElement> = new Map();
  private dirtyLayers: Set<string> = new Set();

  constructor(config: TileMapConfig) {
    const { data, tileSize, tilesets: tilesetImages, colorMap } = config;

    // Extract dimensions from data
    this.mapWidth = data.width;
    this.mapHeight = data.height;
    this.tileWidth = tileSize ?? data.tilewidth;
    this.tileHeight = tileSize ?? data.tileheight;

    // Store colorMap for programmatic rendering
    this.colorMap = colorMap ?? null;

    // Process layers
    this.layers = data.layers.filter(layer => layer.type === 'tilelayer').map(layer => ({
      name: layer.name,
      type: 'tilelayer' as const,
      width: layer.width,
      height: layer.height,
      data: layer.data,
      visible: layer.visible !== false,
      opacity: layer.opacity ?? 1,
      properties: layer.properties,
      offsetX: 0,
      offsetY: 0,
    }));

    // Process tilesets - only if images provided (skip in colorMap mode)
    if (tilesetImages && tilesetImages.length > 0) {
      this.tilesets = data.tilesets.map((tilesetDef, index) => {
        const image = tilesetImages[index];
        if (!image) {
          throw new Error(`Missing tileset image at index ${index}`);
        }

        const tileProperties = new Map<number, Record<string, any>>();
        if (tilesetDef.tiles) {
          for (const tile of tilesetDef.tiles) {
            if (tile.properties) {
              tileProperties.set(tile.id, tile.properties);
            }
          }
        }

        return {
          name: tilesetDef.name,
          image,
          firstGid: tilesetDef.firstgid,
          tileWidth: tilesetDef.tilewidth,
          tileHeight: tilesetDef.tileheight,
          imageWidth: tilesetDef.imagewidth,
          imageHeight: tilesetDef.imageheight,
          tileCount: tilesetDef.tilecount,
          columns: tilesetDef.columns,
          spacing: 0,
          margin: 0,
          tileProperties,
        };
      });
      this.tilesets.sort((a, b) => a.firstGid - b.firstGid);
    } else {
      // Programmatic mode — no tileset images needed
      this.tilesets = [];
    }
  }


  /**
   * Render entire tilemap (or visible portion with camera)
   */
  render(ctx: CanvasRenderingContext2D, camera?: Camera): void {
    let startX = 0;
    let startY = 0;
    let endX = this.mapWidth;
    let endY = this.mapHeight;

    // Viewport culling if camera provided
    if (camera) {
      const viewport = camera.getViewport();
      startX = Math.max(0, Math.floor(viewport.x / this.tileWidth));
      startY = Math.max(0, Math.floor(viewport.y / this.tileHeight));
      endX = Math.min(
        this.mapWidth,
        Math.ceil((viewport.x + viewport.width) / this.tileWidth) + 1,
      );
      endY = Math.min(
        this.mapHeight,
        Math.ceil((viewport.y + viewport.height) / this.tileHeight) + 1,
      );
    }

    // Render each visible layer
    for (const layer of this.layers) {
      if (!layer.visible) continue;

      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = layer.opacity;

      const offsetX = layer.offsetX ?? 0;
      const offsetY = layer.offsetY ?? 0;

      for (let y = startY; y < endY; y++) {
        for (let x = startX; x < endX; x++) {
          const tileIndex = y * this.mapWidth + x;
          const gid = layer.data[tileIndex];

          if (gid === 0) continue; // Empty tile

          this.renderTile(
            ctx,
            gid,
            x * this.tileWidth + offsetX,
            y * this.tileHeight + offsetY,
            camera,
          );
        }
      }

      ctx.globalAlpha = prevAlpha;
    }
  }

  /**
   * Render specific layer by name
   */
  renderLayer(ctx: CanvasRenderingContext2D, layerName: string, camera?: Camera): void {
    const layer = this.getLayerByName(layerName);
    if (!layer || !layer.visible) return;

    let startX = 0;
    let startY = 0;
    let endX = this.mapWidth;
    let endY = this.mapHeight;

    // Viewport culling if camera provided
    if (camera) {
      const viewport = camera.getViewport();
      startX = Math.max(0, Math.floor(viewport.x / this.tileWidth));
      startY = Math.max(0, Math.floor(viewport.y / this.tileHeight));
      endX = Math.min(
        this.mapWidth,
        Math.ceil((viewport.x + viewport.width) / this.tileWidth) + 1,
      );
      endY = Math.min(
        this.mapHeight,
        Math.ceil((viewport.y + viewport.height) / this.tileHeight) + 1,
      );
    }

    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = layer.opacity;

    const offsetX = layer.offsetX ?? 0;
    const offsetY = layer.offsetY ?? 0;

    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const tileIndex = y * this.mapWidth + x;
        const gid = layer.data[tileIndex];

        if (gid === 0) continue; // Empty tile

        this.renderTile(
          ctx,
          gid,
          x * this.tileWidth + offsetX,
          y * this.tileHeight + offsetY,
          camera,
        );
      }
    }

    ctx.globalAlpha = prevAlpha;
  }

  /**
   * Render a single tile at world coordinates
   */
  private renderTile(
    ctx: CanvasRenderingContext2D,
    gid: number,
    worldX: number,
    worldY: number,
    camera?: Camera,
  ): void {
    // Convert to screen coordinates if camera provided
    let destX = worldX;
    let destY = worldY;
    if (camera) {
      const screen = camera.worldToScreen(worldX, worldY);
      destX = screen.screenX;
      destY = screen.screenY;
    }

    // Programmatic (colorMap) rendering — no tileset images needed
    if (this.tilesets.length === 0) {
      const colorDef = this.colorMap?.[gid] ?? DEFAULT_TILE_COLORS[gid] ?? '#333';
      const fill = typeof colorDef === 'string' ? colorDef : colorDef.fill;
      const stroke = typeof colorDef === 'object' ? colorDef.stroke : undefined;
      const label = typeof colorDef === 'object' ? colorDef.label : undefined;

      ctx.fillStyle = fill;
      ctx.fillRect(destX, destY, this.tileWidth, this.tileHeight);

      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(destX + 0.5, destY + 0.5, this.tileWidth - 1, this.tileHeight - 1);
      }

      if (label && this.tileWidth >= 16) {
        ctx.fillStyle = '#fff';
        ctx.font = `${Math.floor(this.tileWidth * 0.6)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, destX + this.tileWidth / 2, destY + this.tileHeight / 2);
        ctx.textAlign = 'start';
        ctx.textBaseline = 'alphabetic';
      }
      return;
    }

    // Tileset image rendering
    const tileset = this.getTilesetForGid(gid);
    if (!tileset) return;

    const localId = gid - tileset.firstGid;
    const columns = tileset.columns;
    const margin = tileset.margin ?? 0;
    const spacing = tileset.spacing ?? 0;

    const tileX = localId % columns;
    const tileY = Math.floor(localId / columns);

    const sourceX = margin + tileX * (tileset.tileWidth + spacing);
    const sourceY = margin + tileY * (tileset.tileHeight + spacing);

    ctx.drawImage(
      tileset.image,
      sourceX,
      sourceY,
      tileset.tileWidth,
      tileset.tileHeight,
      destX,
      destY,
      this.tileWidth,
      this.tileHeight,
    );
  }

  /**
   * Get tile GID at tile coordinates for a specific layer
   */
  getTileAt(x: number, y: number, layerName: string): number {
    if (x < 0 || x >= this.mapWidth || y < 0 || y >= this.mapHeight) {
      return 0;
    }

    const layer = this.getLayerByName(layerName);
    if (!layer) return 0;

    const index = y * this.mapWidth + x;
    return layer.data[index] ?? 0;
  }

  /**
   * Set tile at tile coordinates for a specific layer
   */
  setTile(x: number, y: number, layerName: string, tileId: number): void {
    if (x < 0 || x >= this.mapWidth || y < 0 || y >= this.mapHeight) return;

    const layer = this.getLayerByName(layerName);
    if (!layer) return;

    const index = y * this.mapWidth + x;
    layer.data[index] = tileId;
    this.dirtyLayers.add(layerName);
  }

  /**
   * Check if tile at position is collidable
   */
  isCollidable(tileX: number, tileY: number): boolean {
    // Check collision layer
    const collisionLayer = this.layers.find(
      (l) => l.name.toLowerCase() === 'collision' || l.properties?.collision === true,
    );

    if (collisionLayer) {
      if (tileX < 0 || tileX >= this.mapWidth || tileY < 0 || tileY >= this.mapHeight) {
        return true; // Out of bounds = collidable
      }

      const index = tileY * this.mapWidth + tileX;
      const gid = collisionLayer.data[index];

      if (gid === 0) return false;

      // Check tile properties
      const tileset = this.getTilesetForGid(gid);
      if (tileset && tileset.tileProperties) {
        const localId = gid - tileset.firstGid;
        const props = tileset.tileProperties.get(localId);
        if (props && (props.collision === true || props.solid === true)) {
          return true;
        }
      }

      // If no specific property, any non-zero tile in collision layer is collidable
      return gid !== 0;
    }

    // No collision layer, check bounds only
    return tileX < 0 || tileX >= this.mapWidth || tileY < 0 || tileY >= this.mapHeight;
  }

  /** @deprecated Use isCollidable() instead */
  isSolid(x: number, y: number): boolean {
    return this.isCollidable(x, y);
  }

  /**
   * Check if pixel coordinates are collidable
   */
  isCollidableAt(x: number, y: number): boolean {
    const { tileX, tileY } = this.pixelToTile(x, y);
    return this.isCollidable(tileX, tileY);
  }

  /** @deprecated Use isCollidableAt() instead */
  isSolidAt(worldX: number, worldY: number): boolean {
    return this.isCollidableAt(worldX, worldY);
  }

  /**
   * Get layer by name
   */
  getLayerByName(name: string): TileLayer | null {
    return this.layers.find((l) => l.name === name) ?? null;
  }

  /**
   * Get all layers
   */
  getLayers(): TileLayer[] {
    return this.layers;
  }

  /**
   * Get tileset that contains the given GID
   */
  private getTilesetForGid(gid: number): TileSet | null {
    // Tilesets are sorted by firstGid, find last one where firstGid <= gid
    for (let i = this.tilesets.length - 1; i >= 0; i--) {
      if (this.tilesets[i].firstGid <= gid) {
        return this.tilesets[i];
      }
    }
    return null;
  }

  /**
   * Get tile properties at position
   */
  getTileProperties(tileX: number, tileY: number, layerName?: string): TileProperties | null {
    if (tileX < 0 || tileX >= this.mapWidth || tileY < 0 || tileY >= this.mapHeight) {
      return null;
    }

    const layer = layerName ? this.getLayerByName(layerName) : this.layers[0];
    if (!layer) return null;

    const index = tileY * this.mapWidth + tileX;
    const gid = layer.data[index];

    if (gid === 0) return null;

    const tileset = this.getTilesetForGid(gid);
    if (!tileset || !tileset.tileProperties) return null;

    const localId = gid - tileset.firstGid;
    const props = tileset.tileProperties.get(localId);
    if (!props) return null;

    return {
      id: localId,
      properties: props as any,
    };
  }

  /**
   * Get tile properties by GID (internal helper)
   */
  private getTilePropertiesByGid(gid: number): Record<string, any> | null {
    const tileset = this.getTilesetForGid(gid);
    if (!tileset || !tileset.tileProperties) return null;

    const localId = gid - tileset.firstGid;
    return tileset.tileProperties.get(localId) ?? null;
  }

  /**
   * Get map dimensions in tiles
   */
  getMapSize(): { width: number; height: number } {
    return { width: this.mapWidth, height: this.mapHeight };
  }

  /**
   * Get tile dimensions in pixels
   */
  getTileSize(): { width: number; height: number } {
    return { width: this.tileWidth, height: this.tileHeight };
  }

  /**
   * Convert pixel coordinates to tile coordinates
   */
  pixelToTile(x: number, y: number): { tileX: number; tileY: number } {
    return {
      tileX: Math.floor(x / this.tileWidth),
      tileY: Math.floor(y / this.tileHeight),
    };
  }

  /**
   * Convert tile coordinates to pixel coordinates
   */
  tileToPixel(tileX: number, tileY: number): { x: number; y: number } {
    return {
      x: tileX * this.tileWidth,
      y: tileY * this.tileHeight,
    };
  }

  /**
   * Get map dimensions in pixels
   */
  getPixelSize(): { width: number; height: number } {
    return {
      width: this.mapWidth * this.tileWidth,
      height: this.mapHeight * this.tileHeight,
    };
  }

  /** @deprecated Use pixelToTile() instead */
  worldToTile(x: number, y: number): { x: number; y: number } {
    const result = this.pixelToTile(x, y);
    return { x: result.tileX, y: result.tileY };
  }

  /** @deprecated Use tileToPixel() instead */
  tileToWorld(x: number, y: number): { x: number; y: number } {
    return this.tileToPixel(x, y);
  }

  /** @deprecated Use getPixelSize() instead */
  getWorldSize(): { width: number; height: number } {
    return this.getPixelSize();
  }

  /**
   * Get all tiles with a specific property value
   */
  findTiles(propertyName: string, propertyValue: any): Array<{ x: number; y: number; gid: number }> {
    const results: Array<{ x: number; y: number; gid: number }> = [];

    for (const layer of this.layers) {
      for (let y = 0; y < this.mapHeight; y++) {
        for (let x = 0; x < this.mapWidth; x++) {
          const index = y * this.mapWidth + x;
          const gid = layer.data[index];

          if (gid === 0) continue;

          const props = this.getTilePropertiesByGid(gid);
          if (props && props[propertyName] === propertyValue) {
            results.push({ x, y, gid });
          }
        }
      }
    }

    return results;
  }

  /**
   * Show/hide layer
   */
  setLayerVisible(name: string, visible: boolean): void {
    const layer = this.getLayerByName(name);
    if (layer) {
      layer.visible = visible;
    }
  }

  /**
   * Set layer opacity
   */
  setLayerOpacity(name: string, opacity: number): void {
    const layer = this.getLayerByName(name);
    if (layer) {
      layer.opacity = Math.max(0, Math.min(1, opacity));
    }
  }

  /**
   * Get layer property
   */
  getLayerProperty(layerName: string, propertyName: string): any {
    const layer = this.getLayerByName(layerName);
    return layer?.properties?.[propertyName];
  }

  /**
   * Render specific layer to offscreen canvas (for caching)
   */
  renderLayerToCanvas(layerName: string): HTMLCanvasElement | null {
    const layer = this.getLayerByName(layerName);
    if (!layer) return null;

    const canvas = document.createElement('canvas');
    canvas.width = this.mapWidth * this.tileWidth;
    canvas.height = this.mapHeight * this.tileHeight;
    const ctx = canvas.getContext('2d')!;

    ctx.globalAlpha = layer.opacity;

    for (let y = 0; y < this.mapHeight; y++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const index = y * this.mapWidth + x;
        const gid = layer.data[index];

        if (gid === 0) continue;

        this.renderTile(ctx, gid, x * this.tileWidth, y * this.tileHeight);
      }
    }

    return canvas;
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    this.layerCanvases.clear();
    this.dirtyLayers.clear();
    this.layers = [];
    this.tilesets = [];
  }
}
