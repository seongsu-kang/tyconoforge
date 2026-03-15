export type {
  ColorToken,
  Pixel,
  CharacterBlueprint,
  CharacterLayer,
  FacilityBlueprint,
  Direction,
  DirectionalLayers,
} from './blueprint';

export {
  darken,
  lighten,
  resolveColor,
  mirrorPixels,
  resolveDirectionalLayer,
  swapHairLayer,
  swapLayer,
  registerCharacter,
  registerFacility,
  getCharacterBlueprint,
  getFacilityBlueprint,
  getAllCharacterIds,
  getAllFacilityIds,
} from './blueprint';

export {
  renderCharacter,
  renderFacility,
  renderLayerToCanvas,
  composeLayers,
  renderPixelsAt,
} from './renderer';

export type { HairStyleMeta } from './hairstyles';

export {
  registerHairStyle,
  getHairStyle,
  getHairForDirection,
  getAllHairStyles,
  getHairRequiredLevel,
  isHairUnlocked,
  getHairCost,
} from './hairstyles';

export type { OutfitStyleMeta } from './outfits';

export {
  registerOutfitStyle,
  getOutfitStyle,
  getOutfitForDirection,
  getAllOutfitStyles,
  getOutfitRequiredLevel,
  isOutfitUnlocked,
  getOutfitCost,
} from './outfits';

export type { AccessoryMeta } from './accessories';

export {
  registerAccessory,
  getAccessory,
  getAccessoryForDirection,
  getAllAccessories,
  getAccessoryRequiredLevel,
  isAccessoryUnlocked,
  getAccessoryCost,
} from './accessories';

export { extractAppearance } from './color-extract';

export type { CharacterAppearance } from './types';

// Standalone rendering API
export {
  render,
  renderTo,
  renderToDataURL,
  renderWithCustom,
  loadBlueprint,
  getCustomBlueprint,
  listCustomBlueprints,
  clearCustomBlueprints,
  validateBlueprint,
  exportBlueprint,
  HAIRSTYLES,
  OUTFIT_STYLES,
  OUTFITS,
  ACCESSORIES,
  HAIR_STYLES,
} from './standalone';

export type { Blueprint, BlueprintPixel } from './standalone';

// ── Engine Modules ──────────────────────────────────────

export { Camera } from './engine/camera';
export type { CameraConfig } from './engine/camera';

export { TileMap } from './engine/tilemap';
export type { TileMapConfig, TileLayer, TilesetDef, TiledMapData, TileProperties } from './engine/tilemap';

export { Sprite } from './engine/sprite';
export type { SpriteSheetConfig, AnimationDef } from './engine/sprite';

export { Movement } from './engine/movement';
export type { MovementConfig, Position, TilePosition } from './engine/movement';

export { GameLoop } from './engine/game-loop';
export type { GameLoopConfig } from './engine/game-loop';

export { EventBus, eventBus } from './engine/event-bus';
export type { EventCallback, EventSubscription } from './engine/event-bus';

export { AssetLoader } from './engine/asset-loader';
export type { AssetConfig, LoadProgress } from './engine/asset-loader';

export { InputManager } from './engine/input-manager';
export type { InputConfig, InputAction, InputKey } from './engine/input-manager';

export { SceneManager, Scene } from './engine/scene-manager';
export type { Scene, TransitionConfig, SceneConfig } from './engine/scene-manager';
