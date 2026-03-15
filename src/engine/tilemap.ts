/* =========================================================
   TILEMAP — Tiled JSON loader with layered rendering and collision

   Features:
   - Tiled JSON v1.9+ support
   - Multiple layers (background, collision, foreground)
   - Tile properties (solid, damage, trigger)
   - Viewport culling (only render visible tiles)
   ========================================================= */

import type { Camera } from './camera';

export interface TileMapConfig {
  tileWidth: number;
  tileHeight: number;
  mapWidth: number; // in tiles
  mapHeight: number; // in tiles
  layers: TileLayer[];
  tilesets: TileSet[];
}

export interface TileLayer {
  name: string;
  data: number[]; // flattened tile indices (0 = empty)
  visible: boolean;
  opacity: number;
  properties?: Record<string, any>;
  offsetX?: number;
  offsetY?: number;
}

export interface TileSet {
  name: string;
  image: HTMLImageElement;
  firstGid: number; // first global ID for this tileset
  tileWidth: number;
  tileHeight: number;
  imageWidth: number;
  imageHeight: number;
  tileCount: number;
  columns: number;
  spacing?: number;
  margin?: number;
  tileProperties?: Map<number, Record<string, any>>; // local tile ID → properties
}

/**
 * Tiled JSON format interfaces
 */
interface TiledJSON {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: TiledLayer[];
  tilesets: TiledTileset[];
  properties?: TiledProperty[];
}

interface TiledLayer {
  name: string;
  type: string;
  data: number[];
  width: number;
  height: number;
  visible: boolean;
  opacity: number;
  x?: number;
  y?: number;
  properties?: TiledProperty[];
}

interface TiledTileset {
  firstgid: number;
  name: string;
  tilewidth: number;
  tileheight: number;
  tilecount: number;
  columns: number;
  image: string;
  imagewidth: number;
  imageheight: number;
  margin?: number;
  spacing?: number;
  tiles?: TiledTileData[];
}

interface TiledTileData {
  id: number;
  properties?: TiledProperty[];
}

interface TiledProperty {
  name: string;
  type: string;
  value: any;
}

export class TileMap {
  private tileWidth: number;
  private tileHeight: number;
  private mapWidth: number;
  private mapHeight: number;
  private layers: TileLayer[];
  private tilesets: TileSet[];

  // Cache for rendering
  private layerCanvases: Map<string, HTMLCanvasElement> = new Map();
  private dirtyLayers: Set<string> = new Set();

  constructor(config: TileMapConfig) {
    this.tileWidth = config.tileWidth;
    this.tileHeight = config.tileHeight;
    this.mapWidth = config.mapWidth;
    this.mapHeight = config.mapHeight;
    this.layers = config.layers;
    this.tilesets = config.tilesets;

    // Sort tilesets by firstGid for efficient lookup
    this.tilesets.sort((a, b) => a.firstGid - b.firstGid);
  }

  /**
   * Load TileMap from Tiled JSON format
   */
  static async fromTiledJSON(json: TiledJSON | string): Promise<TileMap> {
    const data: TiledJSON = typeof json === 'string' ? JSON.parse(json) : json;

    // Load tileset images
    const tilesets: TileSet[] = [];
    for (const ts of data.tilesets) {
      const image = await loadImage(ts.image);

      // Parse tile properties
      const tileProperties = new Map<number, Record<string, any>>();
      if (ts.tiles) {
        for (const tileData of ts.tiles) {
          if (tileData.properties) {
            const props: Record<string, any> = {};
            for (const prop of tileData.properties) {
              props[prop.name] = prop.value;
            }
            tileProperties.set(tileData.id, props);
          }
        }
      }

      tilesets.push({
        name: ts.name,
        image,
        firstGid: ts.firstgid,
        tileWidth: ts.tilewidth,
        tileHeight: ts.tileheight,
        imageWidth: ts.imagewidth,
        imageHeight: ts.imageheight,
        tileCount: ts.tilecount,
        columns: ts.columns,
        spacing: ts.spacing ?? 0,
        margin: ts.margin ?? 0,
        tileProperties,
      });
    }

    // Parse layers
    const layers: TileLayer[] = [];
    for (const layer of data.layers) {
      if (layer.type !== 'tilelayer') continue; // Skip object layers

      const properties: Record<string, any> = {};
      if (layer.properties) {
        for (const prop of layer.properties) {
          properties[prop.name] = prop.value;
        }
      }

      layers.push({
        name: layer.name,
        data: layer.data,
        visible: layer.visible,
        opacity: layer.opacity,
        properties,
        offsetX: layer.x ?? 0,
        offsetY: layer.y ?? 0,
      });
    }

    return new TileMap({
      tileWidth: data.tilewidth,
      tileHeight: data.tileheight,
      mapWidth: data.width,
      mapHeight: data.height,
      layers,
      tilesets,
    });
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
   * Render a single tile at world coordinates
   */
  private renderTile(
    ctx: CanvasRenderingContext2D,
    gid: number,
    worldX: number,
    worldY: number,
    camera?: Camera,
  ): void {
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

    // Convert to screen coordinates if camera provided
    let destX = worldX;
    let destY = worldY;
    if (camera) {
      const screen = camera.worldToScreen(worldX, worldY);
      destX = screen.x;
      destY = screen.y;
    }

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
   * Check if a tile position is solid (collision check)
   * Checks 'solid' property on tiles in 'collision' layer
   */
  isSolid(x: number, y: number): boolean {
    // Check collision layer
    const collisionLayer = this.layers.find(
      (l) => l.name.toLowerCase() === 'collision' || l.properties?.collision === true,
    );

    if (collisionLayer) {
      if (x < 0 || x >= this.mapWidth || y < 0 || y >= this.mapHeight) {
        return true; // Out of bounds = solid
      }

      const index = y * this.mapWidth + x;
      const gid = collisionLayer.data[index];

      if (gid === 0) return false;

      // Check tile properties
      const tileset = this.getTilesetForGid(gid);
      if (tileset && tileset.tileProperties) {
        const localId = gid - tileset.firstGid;
        const props = tileset.tileProperties.get(localId);
        if (props && props.solid === true) {
          return true;
        }
      }

      // If no specific property, any non-zero tile in collision layer is solid
      return gid !== 0;
    }

    // No collision layer, check bounds only
    return x < 0 || x >= this.mapWidth || y < 0 || y >= this.mapHeight;
  }

  /**
   * Check if world coordinates (pixels) are solid
   */
  isSolidAt(worldX: number, worldY: number): boolean {
    const tileX = Math.floor(worldX / this.tileWidth);
    const tileY = Math.floor(worldY / this.tileHeight);
    return this.isSolid(tileX, tileY);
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
   * Get tile properties
   */
  getTileProperties(gid: number): Record<string, any> | null {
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
   * Get map dimensions in pixels
   */
  getWorldSize(): { width: number; height: number } {
    return {
      width: this.mapWidth * this.tileWidth,
      height: this.mapHeight * this.tileHeight,
    };
  }

  /**
   * Convert world coordinates to tile coordinates
   */
  worldToTile(x: number, y: number): { x: number; y: number } {
    return {
      x: Math.floor(x / this.tileWidth),
      y: Math.floor(y / this.tileHeight),
    };
  }

  /**
   * Convert tile coordinates to world coordinates (top-left corner)
   */
  tileToWorld(x: number, y: number): { x: number; y: number } {
    return {
      x: x * this.tileWidth,
      y: y * this.tileHeight,
    };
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

          const props = this.getTileProperties(gid);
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
}

/**
 * Helper function to load image
 */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}
