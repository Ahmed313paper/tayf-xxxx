export type Language = 'ar' | 'en';
export type ThemeMode = 'dark' | 'light';
export type HomeTab = 'projects' | 'templates' | 'assets' | 'settings';

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'difference'
  | 'hue'
  | 'color';

export type LayerType = 'text' | 'vector' | 'image' | 'group';

export interface GradientStop {
  offset: number; // 0..100
  color: string;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  color: string;
  fillType: 'solid' | 'gradient' | 'image';
  gradientStops: GradientStop[];
  gradientAngle: number;
  textureDataUrl?: string;
  strokeWidth: number;
  strokeColor: string;
  shadowBlur: number;
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  innerShadowBlur: number;
  innerShadowColor: string;
  outerGlowBlur: number;
  outerGlowColor: string;
  curveAngle: number; // -180..180
  pillBgEnabled: boolean;
  pillBgColor: string;
  pillBgRadius: number;
  pillBgPaddingX: number;
  pillBgPaddingY: number;
  letterSpacing: number;
  lineHeight: number;
  align: 'right' | 'center' | 'left';
  kashidaLevel: number; // 0..3
}

export type VectorShapeKind =
  | 'rect'
  | 'circle'
  | 'polygon'
  | 'star'
  | 'arrow'
  | 'callout'
  | 'frame'
  | 'path'
  | 'svg';

export interface BezierNode {
  id: string;
  x: number;
  y: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
  smooth?: boolean;
}

export interface VectorData {
  shapeKind: VectorShapeKind;
  pathData: string;
  nodes?: BezierNode[];
  closed?: boolean;
  svgMarkup?: string;
  svgViewBox?: { w: number; h: number };
  fillType: 'solid' | 'gradient' | 'none';
  fillColor: string;
  gradientStops: GradientStop[];
  gradientAngle: number;
  strokeColor: string;
  strokeWidth: number;
  cornerRadius: number;
  sides: number;
  innerRadiusRatio: number;
}

export type ImagePreset = 'none' | 'solar' | 'cinema' | 'mono' | 'vivid' | 'warm' | 'matte';

export interface ImageAdjustments {
  brightness: number; // -100..100
  contrast: number; // -100..100
  exposure: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
  saturation: number; // -100..100
  warmth: number; // -100..100
  clarity: number; // 0..100
  blur: number; // 0..30
  grain: number; // 0..100
  vignette: number; // 0..100
  preset: ImagePreset;
}

export interface SelectiveColorConfig {
  enabled: boolean;
  targetHue: number; // 0..360
  hueTolerance: number; // 5..90
  brushMode: boolean;
}

export interface ImageCrop {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  w: number; // 0..1 normalized
  h: number; // 0..1 normalized
  aspect?: string;
}

export interface ImageLayerData {
  assetId: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  crop: ImageCrop;
  adjustments: ImageAdjustments;
  maskDataUrl?: string;
  selectiveMaskDataUrl?: string;
  selectiveColor: SelectiveColorConfig;
  extractedPalette?: string[];
}

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number; // 0..100
  visible: boolean;
  locked: boolean;
  blendMode: BlendMode;
  clipToBelow?: boolean;
  groupId?: string | null;
  text?: string;
  textStyle?: TextStyle;
  vector?: VectorData;
  image?: ImageLayerData;
}

export interface ProjectBackground {
  type: 'solid' | 'gradient' | 'transparent' | 'image';
  color: string;
  gradientTo?: string;
  gradientAngle?: number;
  imageDataUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
}

export interface GlobalAdjustments {
  brightness: number; // -50..50
  contrast: number; // -50..50
  saturation: number; // -100..100
  warmth: number; // -50..50
}

export interface TayfProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  width: number; // single slide width in px
  height: number; // single slide height in px
  slideCount: number; // 1..10 for seamless carousel
  activeSlideIndex: number;
  unit?: 'px' | 'cm';
  background: ProjectBackground;
  globalAdjustments?: GlobalAdjustments;
  layers: Layer[];
  thumbnailDataUrl?: string;
}

export interface SmartObjectRecord {
  id: string;
  mimeType: string;
  dataUrl: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface CustomFontRecord {
  id: string;
  family: string;
  fileName: string;
  format: string;
  dataUrl: string;
  createdAt: number;
  lang?: 'ar' | 'en';
}

export interface SavedPaletteRecord {
  id: string;
  name: string;
  colors: string[];
  createdAt: number;
}

export interface AssetItemRecord {
  id: string;
  name: string;
  kind: 'image' | 'svg';
  dataUrl: string;
  svgMarkup?: string;
  width: number;
  height: number;
  createdAt: number;
}

export type AssetLibraryKind = 'drawing' | 'sticker';
export type DrawingCategory = 'geometric' | 'ornaments' | 'imported';
export type StickerCategory = 'badges' | 'icons' | 'imported';
export type AssetLibraryCategory = DrawingCategory | StickerCategory;

export interface LibraryAssetRecord {
  id: string;
  library: AssetLibraryKind;
  category: AssetLibraryCategory;
  name: string;
  kind: 'svg' | 'image';
  format: 'svg' | 'png' | 'webp';
  dataUrl: string;
  svgMarkup?: string;
  width: number;
  height: number;
  createdAt: number;
  isBuiltin?: boolean;
}

export interface AppSettings {
  id: 'preferences';
  language: Language;
  theme: ThemeMode;
  showGrid: boolean;
  snapEnabled: boolean;
  palmRejection: boolean;
  defaultFontFamily: string;
  defaultExportScale: 1 | 2 | 3;
  defaultExportFormat: 'png' | 'jpg';
}

export type StudioToolMode =
  | 'select'
  | 'hand'
  | 'zoom'
  | 'pen'
  | 'freehand'
  | 'node-edit'
  | 'eraser'
  | 'mask-brush'
  | 'magic-eraser'
  | 'selective-color'
  | 'eyedropper'
  | 'crop';

export interface CanvasPreset {
  id: string;
  labelAr: string;
  labelEn: string;
  ratioLabel: string;
  width: number;
  height: number;
  category: 'social' | 'print' | 'cinema';
}

export type DetectedOS =
  | 'Android'
  | 'HarmonyOS'
  | 'iOS'
  | 'iPadOS'
  | 'Windows'
  | 'macOS'
  | 'Linux';
