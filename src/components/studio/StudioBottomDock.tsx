import React, { useEffect, useRef, useState } from 'react';
import {
  ALargeSmall,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Blend,
  Brush,
  Check,
  CircleDashed,
  Combine,
  Contrast,
  Crop,
  Download,
  Eraser,
  FileCode2,
  Frame,
  GitCompare,
  Grid,
  Highlighter,
  ImagePlus,
  Layers,
  Maximize2,
  Minus,
  MoveHorizontal,
  PaintBucket,
  Paintbrush,
  Palette,
  PenTool,
  Pipette,
  Plus,
  RotateCcw,
  Scissors,
  Shapes,
  Sliders,
  Sparkles,
  Spline,
  Square,
  SunMedium,
  Type,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import { DEFAULT_IMAGE_ADJUSTMENTS } from '../../db/tayfDb';
import { extractDominantPalette } from '../../engine/imageEffects';
import { BooleanOpType, executeVectorBooleanOp } from '../../engine/vector/booleanOps';
import { renderSingleTextLayerPng } from '../../engine/renderEngine';
import { generateParametricPath, shapeToBezierNodes } from '../../engine/vector/shapes';
import { traceImageDataUrlToVector } from '../../engine/vector/tracer';
import { useBackDismiss } from '../../hooks/useAndroidBackGuard';
import {
  BlendMode,
  CustomFontRecord,
  GlobalAdjustments,
  ImageAdjustments,
  ImagePreset,
  Language,
  Layer,
  ProjectBackground,
  SavedPaletteRecord,
  StudioToolMode,
  TayfProject,
  TextStyle,
  VectorData,
  VectorShapeKind,
} from '../../types/tayf';
import { computeAspectCrop } from '../../utils/geometry';
import { BUILTIN_FONT_FAMILIES } from '../../utils/fontStorage';
import { capDimensionsToMaxEdge } from '../../utils/imageCropMath';
import { t } from '../../utils/i18n';
import { CANVAS_PRESETS, cmToPx, pxToCm } from '../../utils/platform';
import {
  DEFAULT_GLOBAL_ADJUSTMENTS,
  isEmptyAddStateForTab,
  StudioDockTab,
} from '../../utils/studioDock';
import { ColorSwatchButton } from './ColorPickerPopover';

const DIACRITICS = ['َ', 'ُ', 'ِ', 'ْ', 'ّ', 'ً', 'ٌ', 'ٍ', 'ـ'];

const BLEND_MODES: Array<{ id: BlendMode; ar: string; en: string }> = [
  { id: 'normal', ar: 'عادي (Normal)', en: 'Normal' },
  { id: 'multiply', ar: 'مضاعفة (Multiply)', en: 'Multiply' },
  { id: 'screen', ar: 'شاشة (Screen)', en: 'Screen' },
  { id: 'overlay', ar: 'تراكب (Overlay)', en: 'Overlay' },
  { id: 'soft-light', ar: 'إضاءة ناعمة', en: 'Soft Light' },
  { id: 'hard-light', ar: 'إضاءة قوية', en: 'Hard Light' },
  { id: 'darken', ar: 'تعتيم (Darken)', en: 'Darken' },
  { id: 'lighten', ar: 'تفتيح (Lighten)', en: 'Lighten' },
  { id: 'color-dodge', ar: 'توهج لوني', en: 'Color Dodge' },
  { id: 'difference', ar: 'فرق (Difference)', en: 'Difference' },
  { id: 'hue', ar: 'تدرج لوني (Hue)', en: 'Hue' },
  { id: 'color', ar: 'لون (Color)', en: 'Color' },
];

const PRESETS: Array<{ id: ImagePreset; labelAr: string; labelEn: string }> = [
  { id: 'none', labelAr: 'أصلي', labelEn: 'Original' },
  { id: 'solar', labelAr: 'شمسي', labelEn: 'Solar' },
  { id: 'cinema', labelAr: 'سينمائي', labelEn: 'Cinema' },
  { id: 'mono', labelAr: 'أحادي', labelEn: 'Mono' },
  { id: 'vivid', labelAr: 'حيوي', labelEn: 'Vivid' },
  { id: 'warm', labelAr: 'دافئ', labelEn: 'Warm' },
  { id: 'matte', labelAr: 'مات', labelEn: 'Matte' },
];

const SHAPE_KINDS: Array<{ kind: VectorShapeKind; ar: string; en: string }> = [
  { kind: 'rect', ar: 'مستطيل', en: 'Rectangle' },
  { kind: 'circle', ar: 'دائرة', en: 'Circle' },
  { kind: 'polygon', ar: 'مضلع', en: 'Polygon' },
  { kind: 'star', ar: 'نجمة', en: 'Star' },
  { kind: 'arrow', ar: 'سهم', en: 'Arrow' },
  { kind: 'callout', ar: 'فقاعة', en: 'Callout' },
  { kind: 'frame', ar: 'إطار', en: 'Frame' },
];

type RibbonChipId =
  // Text
  | 't-edit'
  | 't-font'
  | 't-size'
  | 't-fill'
  | 't-stroke'
  | 't-shadow'
  | 't-glow'
  | 't-curve'
  | 't-box'
  | 't-spacing'
  // Shapes & Draw
  | 'v-kind'
  | 'v-fill'
  | 'v-gradient'
  | 'v-stroke'
  | 'v-radius'
  | 'v-boolean'
  | 'd-brush'
  // Images & SVG
  | 'i-crop'
  | 'i-magic'
  | 'i-eraser'
  | 'i-adjust'
  | 'i-presets'
  | 'i-selective'
  | 'i-svg-color'
  // Canvas
  | 'c-size'
  | 'c-bg'
  | 'c-grid'
  | 'c-global'
// Shared
  | 's-blend'
  | 's-order';

const TRAY_TITLES: Record<RibbonChipId, { ar: string; en: string }> = {
  't-edit': { ar: 'تعديل النص', en: 'Edit Text' },
  't-font': { ar: 'الخط والأوزان', en: 'Font & Weight' },
  't-size': { ar: 'حجم النص', en: 'Text Size' },
  't-fill': { ar: 'اللون والتعبئة', en: 'Color & Fill' },
  't-stroke': { ar: 'الحد الخارجي', en: 'Text Stroke' },
  't-shadow': { ar: 'الظل', en: 'Text Shadow' },
  't-glow': { ar: 'التوهج', en: 'Outer Glow' },
  't-curve': { ar: 'تقويس النص', en: 'Curve Text' },
  't-box': { ar: 'خلفية النص', en: 'Text Box' },
  't-spacing': { ar: 'التباعد والكشيدة', en: 'Spacing & Kashida' },
  'v-kind': { ar: 'نوع الشكل', en: 'Shape Type' },
  'v-fill': { ar: 'تعبئة الشكل', en: 'Shape Fill' },
  'v-gradient': { ar: 'التدرج اللوني', en: 'Gradient' },
  'v-stroke': { ar: 'الحد الخارجي', en: 'Stroke' },
  'v-radius': { ar: 'استدارة الزوايا', en: 'Corner Radius' },
  'v-boolean': { ar: 'الدمج الهندسي', en: 'Boolean Ops' },
  'd-brush': { ar: 'فرشاة الرسم', en: 'Drawing Brush' },
  'i-crop': { ar: 'قص الصورة', en: 'Crop Image' },
  'i-magic': { ar: 'الممحاة الذكية', en: 'Magic Eraser' },
  'i-eraser': { ar: 'الممحاة اليدوية', en: 'Manual Eraser' },
  'i-adjust': { ar: 'السطوع والألوان', en: 'Adjustments' },
  'i-presets': { ar: 'الفلاتر السريعة', en: 'Filters' },
  'i-selective': { ar: 'اللون الانتقائي', en: 'Selective Color' },
  'i-svg-color': { ar: 'تلوين SVG', en: 'Color SVG' },
  'c-size': { ar: 'أبعاد اللوحة', en: 'Canvas Size' },
  'c-bg': { ar: 'خلفية اللوحة', en: 'Background' },
  'c-grid': { ar: 'الشبكة والمحاذاة', en: 'Grid & Snap' },
  'c-global': { ar: 'تعديل الألوان العام', en: 'Global Adjustments' },
  's-blend': { ar: 'الشفافية والدمج', en: 'Opacity & Blend' },
  's-order': { ar: 'ترتيب الطبقات', en: 'Layer Order' },
};

interface PrecisionSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  ariaLabel?: string;
  onChange: (next: number, commit: boolean) => void;
}

const PrecisionSlider: React.FC<PrecisionSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  ariaLabel,
  onChange,
}) => {
  const clampVal = (v: number) => {
    const clamped = Math.max(min, Math.min(max, v));
    return step < 1 ? Number(clamped.toFixed(2)) : Math.round(clamped);
  };

  return (
    <div className="space-y-1.5 w-full">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 truncate">
          {label}
        </span>
        <span className="px-2 py-0.5 rounded-lg bg-[#FFB800]/15 text-[#9A6300] dark:text-[#FFB800] font-mono text-xs font-bold tabular-nums shrink-0">
          {value}
          {suffix}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(clampVal(value - step), true)}
          aria-label={`${label} -`}
          className="min-w-[38px] min-h-[38px] rounded-xl bg-zinc-200/80 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-zinc-800 dark:text-zinc-100 flex items-center justify-center shrink-0 transition active:scale-95"
        >
          <Minus className="w-4 h-4" />
        </button>
        <input
          type="range"
          aria-label={ariaLabel || label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value), false)}
          onMouseUp={() => onChange(value, true)}
          onTouchEnd={() => onChange(value, true)}
          onPointerUp={() => onChange(value, true)}
          className="flex-1 min-w-0 tayf-slider"
        />
        <button
          type="button"
          onClick={() => onChange(clampVal(value + step), true)}
          aria-label={`${label} +`}
          className="min-w-[38px] min-h-[38px] rounded-xl bg-zinc-200/80 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-zinc-800 dark:text-zinc-100 flex items-center justify-center shrink-0 transition active:scale-95"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

interface StudioBottomDockProps {
  lang: Language;
  project: TayfProject;
  selectedLayer: Layer | null;
  activeTab: StudioDockTab;
  onChangeTab: (tab: StudioDockTab) => void;
  toolMode: StudioToolMode;
  onSetToolMode: (mode: StudioToolMode) => void;
  canUndo?: boolean;
  onUndo?: () => void;
  customFonts: CustomFontRecord[];
  palettes: SavedPaletteRecord[];
  showGrid: boolean;
  snapEnabled: boolean;
  onToggleGridSnap: () => void;
  onToggleSnap: () => void;
  brushSize: number;
  onChangeBrushSize: (v: number) => void;
  brushFeather: number;
  onChangeBrushFeather: (v: number) => void;
  magicTolerance: number;
  onChangeMagicTolerance: (v: number) => void;
  drawSize: number;
  onChangeDrawSize: (v: number) => void;
  drawColor: string;
  onChangeDrawColor: (v: string) => void;
  drawSmoothing: number;
  onChangeDrawSmoothing: (v: number) => void;
  onAddText: () => void;
  onAddShape: (kind: VectorShapeKind) => void;
  onUploadImage: (file: File) => void;
  onUploadSvg: (file: File) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>, commit?: boolean) => void;
  onLayerOrderExtreme: (id: string, op: 'forward' | 'backward' | 'front' | 'back') => void;
  onMergeDown: (id: string) => void;
  onToggleGroup: (id: string) => void;
  onApplyBooleanOp: (topId: string, bottomId: string, resultLayer: Layer) => void;
  onSaveExtractedPalette: (palette: SavedPaletteRecord) => void;
  onConvertImageToVectorLayer: (sourceLayer: Layer, pathData: string, nodes: any[]) => void;
  onUpdateBackground: (bg: ProjectBackground) => void;
  onUpdateCanvasSize: (w: number, h: number) => void;
  onUpdateGlobalAdjustments: (adj: GlobalAdjustments, commit?: boolean) => void;
  onOpenFontsManager?: () => void;
  onUploadBackgroundImage?: (file: File) => void;
  openCanvasSizeSeq?: number;
}

export const StudioBottomDock: React.FC<StudioBottomDockProps> = ({
  lang,
  project,
  selectedLayer,
  activeTab,
  onChangeTab,
  toolMode,
  onSetToolMode,
  canUndo = false,
  onUndo,
  customFonts,
  onOpenFontsManager,
  onUploadBackgroundImage,
  openCanvasSizeSeq = 0,
  palettes,
  showGrid,
  snapEnabled,
  onToggleGridSnap,
  onToggleSnap,
  brushSize,
  onChangeBrushSize,
  brushFeather,
  onChangeBrushFeather,
  magicTolerance,
  onChangeMagicTolerance,
  drawSize,
  onChangeDrawSize,
  drawColor,
  onChangeDrawColor,
  drawSmoothing,
  onChangeDrawSmoothing,
  onAddText,
  onAddShape,
  onUploadImage,
  onUploadSvg,
  onUpdateLayer,
  onLayerOrderExtreme,
  onMergeDown,
  onToggleGroup,
  onApplyBooleanOp,
  onSaveExtractedPalette,
  onConvertImageToVectorLayer,
  onUpdateBackground,
  onUpdateCanvasSize,
  onUpdateGlobalAdjustments,
}) => {
  const [activeChip, setActiveChip] = useState<RibbonChipId | null>(null);
  const [tracingBusy, setTracingBusy] = useState(false);
  const [sizeUnit, setSizeUnit] = useState<'px' | 'cm'>(project.unit || 'px');
  const [wInput, setWInput] = useState(project.width);
  const [hInput, setHInput] = useState(project.height);

  const imgInputRef = useRef<HTMLInputElement>(null);
  const svgInputRef = useRef<HTMLInputElement>(null);
  const texInputRef = useRef<HTMLInputElement>(null);
  const bgImgInputRef = useRef<HTMLInputElement>(null);

  const traySnapshotRef = useRef<{
    layerId?: string;
    layer?: Layer | null;
    background?: ProjectBackground;
    width?: number;
    height?: number;
    globalAdjustments?: GlobalAdjustments;
    brushSize?: number;
    brushFeather?: number;
    magicTolerance?: number;
  } | null>(null);

  useEffect(() => {
    setWInput(sizeUnit === 'cm' ? pxToCm(project.width) : project.width);
    setHInput(sizeUnit === 'cm' ? pxToCm(project.height) : project.height);
  }, [project.width, project.height, sizeUnit]);

  const isDrawingMode = toolMode === 'freehand' || toolMode === 'pen';

  // Close incompatible tray when switching tabs or changing selection (preserve continuous drawing)
  useEffect(() => {
    if (toolMode === 'freehand' || toolMode === 'pen') return;
    setActiveChip(null);
    traySnapshotRef.current = null;
  }, [activeTab, selectedLayer?.id, toolMode]);

  // Automatically open & focus أبعاد اللوحة when Mode A background crop completes
  useEffect(() => {
    if (!openCanvasSizeSeq) return;
    traySnapshotRef.current = {
      width: project.width,
      height: project.height,
      background: JSON.parse(JSON.stringify(project.background)),
    };
    setActiveChip('c-size');
  }, [openCanvasSizeSeq]);

  const toggleChip = (chip: RibbonChipId) => {
    if (activeChip === chip) {
      setActiveChip(null);
      traySnapshotRef.current = null;
      return;
    }
    traySnapshotRef.current = {
      layerId: selectedLayer?.id,
      layer: selectedLayer ? JSON.parse(JSON.stringify(selectedLayer)) : null,
      background: JSON.parse(JSON.stringify(project.background)),
      width: project.width,
      height: project.height,
      globalAdjustments: project.globalAdjustments
        ? JSON.parse(JSON.stringify(project.globalAdjustments))
        : undefined,
      brushSize,
      brushFeather,
      magicTolerance,
    };
    setActiveChip(chip);
  };

  const handleConfirmTray = () => {
    traySnapshotRef.current = null;
    setActiveChip(null);
  };

  useBackDismiss(activeChip !== null, handleConfirmTray, 60, 'studio-param-tray');

  const handleCancelTray = () => {
    const snap = traySnapshotRef.current;
    if (snap) {
      if (activeChip === 'c-bg') {
        if (snap.background) onUpdateBackground(snap.background);
      } else if (activeChip === 'c-size') {
        if (snap.width && snap.height && (snap.width !== project.width || snap.height !== project.height)) {
          onUpdateCanvasSize(snap.width, snap.height);
        }
      } else if (activeChip === 'c-global') {
        if (snap.globalAdjustments) {
          onUpdateGlobalAdjustments(snap.globalAdjustments, true);
        }
      } else if (snap.layerId && snap.layer && selectedLayer?.id === snap.layerId) {
        onUpdateLayer(snap.layerId, snap.layer, true);
      }
      if (typeof snap.brushSize === 'number' && snap.brushSize !== brushSize) {
        onChangeBrushSize(snap.brushSize);
      }
      if (typeof snap.brushFeather === 'number' && snap.brushFeather !== brushFeather) {
        onChangeBrushFeather(snap.brushFeather);
      }
      if (typeof snap.magicTolerance === 'number' && snap.magicTolerance !== magicTolerance) {
        onChangeMagicTolerance(snap.magicTolerance);
      }
    }
    traySnapshotRef.current = null;
    setActiveChip(null);
  };

  const isEmptyState = isEmptyAddStateForTab(activeTab, selectedLayer, toolMode);
  const allFontFamilies = Array.from(
    new Set([...BUILTIN_FONT_FAMILIES, ...customFonts.map((f) => f.family)]),
  );
  const globalAdj = project.globalAdjustments || DEFAULT_GLOBAL_ADJUSTMENTS;

  const chipBtnClass = (isActive: boolean) =>
    `min-w-[76px] h-[70px] px-3.5 rounded-2xl flex flex-col items-center justify-center shrink-0 whitespace-nowrap transition active:scale-95 ${
      isActive
        ? 'bg-[#FFB800] text-[#09090B] shadow-md'
        : 'bg-white dark:bg-white/[0.05] border border-black/[0.08] dark:border-white/[0.08] text-zinc-800 dark:text-zinc-200 hover:border-[#FFB800]/60'
    }`;

  const chipIconClass = (isActive: boolean) =>
    `w-6 h-6 shrink-0 ${isActive ? 'text-[#09090B]' : 'text-[#FFB800]'}`;

  const quickAddChipClass =
    'min-w-[76px] h-[70px] px-3.5 rounded-2xl bg-[#FFB800]/15 border border-[#FFB800]/55 text-[#9A6300] dark:text-[#FFB800] flex flex-col items-center justify-center shrink-0 whitespace-nowrap hover:bg-[#FFB800] hover:text-[#09090B] transition active:scale-95';

  const secondaryAddChipClass =
    'min-w-[76px] h-[70px] px-3.5 rounded-2xl bg-white dark:bg-[#1A1A22] border border-black/[0.1] dark:border-white/15 text-zinc-800 dark:text-zinc-100 flex flex-col items-center justify-center shrink-0 whitespace-nowrap hover:border-[#FFB800] transition active:scale-95';

  const dockDivider = (
    <div aria-hidden="true" className="h-10 w-px bg-black/10 dark:bg-white/10 mx-1 shrink-0" />
  );

  // Text helpers
  const st = selectedLayer?.type === 'text' ? selectedLayer.textStyle : undefined;
  const updateTextStyle = (patch: Partial<TextStyle>, commit = true) => {
    if (!selectedLayer || !st) return;
    onUpdateLayer(selectedLayer.id, { textStyle: { ...st, ...patch } }, commit);
  };

  // Vector helpers
  const vec = selectedLayer?.type === 'vector' ? selectedLayer.vector : undefined;
  const updateVector = (patch: Partial<VectorData>, commit = true) => {
    if (!selectedLayer || !vec) return;
    const nextVec: VectorData = { ...vec, ...patch };
    if (
      nextVec.shapeKind !== 'path' &&
      nextVec.shapeKind !== 'svg' &&
      ('shapeKind' in patch ||
        'cornerRadius' in patch ||
        'sides' in patch ||
        'innerRadiusRatio' in patch)
    ) {
      nextVec.pathData = generateParametricPath(nextVec.shapeKind, selectedLayer.width, selectedLayer.height, {
        cornerRadius: nextVec.cornerRadius,
        sides: nextVec.sides,
        innerRadiusRatio: nextVec.innerRadiusRatio,
      });
      if ('shapeKind' in patch) {
        nextVec.nodes = shapeToBezierNodes(nextVec.shapeKind, selectedLayer.width, selectedLayer.height, {
          sides: nextVec.sides,
          innerRadiusRatio: nextVec.innerRadiusRatio,
        });
      }
    }
    onUpdateLayer(selectedLayer.id, { vector: nextVec }, commit);
  };

  const layerIndex = selectedLayer
    ? project.layers.findIndex((l) => l.id === selectedLayer.id)
    : -1;
  const layerBelow = layerIndex > 0 ? project.layers[layerIndex - 1] : null;
  const canBoolean =
    !!selectedLayer &&
    selectedLayer.type === 'vector' &&
    vec?.shapeKind !== 'svg' &&
    !!layerBelow &&
    layerBelow.type === 'vector' &&
    layerBelow.vector?.shapeKind !== 'svg';

  const runBoolean = (op: BooleanOpType) => {
    if (!selectedLayer || !vec || !layerBelow) return;
    const res = executeVectorBooleanOp(selectedLayer, layerBelow, op);
    if (!res) return;
    const mergedLayer: Layer = {
      ...selectedLayer,
      id: `lyr_bool_${Date.now()}`,
      name: `${selectedLayer.name} (${op})`,
      x: res.x,
      y: res.y,
      width: res.width,
      height: res.height,
      rotation: 0,
      vector: {
        ...vec,
        shapeKind: 'path',
        pathData: res.pathData,
        nodes: res.nodes,
        closed: true,
      },
    };
    onApplyBooleanOp(selectedLayer.id, layerBelow.id, mergedLayer);
  };

  // Image helpers
  const imgData = selectedLayer?.type === 'image' ? selectedLayer.image : undefined;
  const updateImageAdj = (patch: Partial<ImageAdjustments>, commit = true) => {
    if (!selectedLayer || !imgData) return;
    onUpdateLayer(
      selectedLayer.id,
      { image: { ...imgData, adjustments: { ...imgData.adjustments, ...patch } } },
      commit,
    );
  };

  const handleExtractPalette = () => {
    if (!selectedLayer || !imgData) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 96;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 96, 96);
      const colors = extractDominantPalette(ctx.getImageData(0, 0, 96, 96).data, 5);
      onUpdateLayer(selectedLayer.id, { image: { ...imgData, extractedPalette: colors } }, true);
      onSaveExtractedPalette({
        id: `pal_${Date.now()}`,
        name: `${selectedLayer.name} Palette`,
        colors,
        createdAt: Date.now(),
      });
    };
    img.src = imgData.dataUrl;
  };

  const handleTraceToVector = async () => {
    if (!selectedLayer || !imgData) return;
    setTracingBusy(true);
    try {
      const traced = await traceImageDataUrlToVector(imgData.dataUrl, selectedLayer.width, selectedLayer.height, {
        threshold: 145,
        simplify: 1.5,
      });
      if (traced.pathData) {
        onConvertImageToVectorLayer(selectedLayer, traced.pathData, traced.nodes);
      }
    } finally {
      setTracingBusy(false);
    }
  };

  const handleToggleNodeEdit = () => {
    if (!selectedLayer || !vec) return;
    if (toolMode === 'node-edit') {
      onSetToolMode('select');
      return;
    }
    if (!vec.nodes || vec.nodes.length === 0) {
      const nodes = shapeToBezierNodes(vec.shapeKind, selectedLayer.width, selectedLayer.height, {
        sides: vec.sides,
        innerRadiusRatio: vec.innerRadiusRatio,
      });
      updateVector({ nodes }, true);
    }
    setActiveChip(null);
    onSetToolMode('node-edit');
  };

  const handleExportTransparentTextPng = async () => {
    if (!selectedLayer || selectedLayer.type !== 'text') return;
    const pngUrl = await renderSingleTextLayerPng(selectedLayer);
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${selectedLayer.name || 'tayf_text'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Tier 1 Tabs in RTL Order Right-to-Left: 1. النص -> 2. أشكال ورسم -> 3. صور و SVG -> 4. اللوحة
  const tabs: Array<{ id: StudioDockTab; labelAr: string; labelEn: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'text', labelAr: 'النص', labelEn: 'Text', icon: Type },
    { id: 'shapes', labelAr: 'أشكال ورسم', labelEn: 'Shapes & Draw', icon: Shapes },
    { id: 'images', labelAr: 'صور و SVG', labelEn: 'Images & SVG', icon: ImagePlus },
    { id: 'canvas', labelAr: 'اللوحة', labelEn: 'Canvas', icon: Frame },
  ];

  const renderPersistentDrawingBar = () => {
    if (!isDrawingMode) return null;

    return (
      <div
        data-testid="drawing-properties-bar"
        className="tayf-sheet-enter border-t border-[#FFB800]/30 bg-[#FFFFFF] dark:bg-[#141418] max-h-[38dvh] overflow-y-auto no-scrollbar"
      >
        <div className="max-w-7xl mx-auto">
          <div className="h-[48px] px-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Brush className="w-5 h-5 text-[#FFB800] shrink-0" />
              <span className="text-sm font-extrabold text-[#9A6300] dark:text-[#FFB800] truncate">
                {lang === 'ar' ? 'خصائص الرسم المستمر' : 'Drawing Properties'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={!canUndo}
                onClick={() => onUndo?.()}
                aria-label={lang === 'ar' ? 'تراجع عن الضربة الأخيرة' : 'Undo stroke'}
                className="min-h-[40px] px-3 rounded-xl bg-zinc-200/80 dark:bg-white/10 disabled:opacity-35 text-zinc-800 dark:text-zinc-100 text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
              >
                <Undo2 className="w-4 h-4 text-[#FFB800]" />
                <span>{t(lang, 'undo')}</span>
              </button>
              <button
                type="button"
                data-testid="exit-drawing-mode"
                onClick={() => {
                  setActiveChip(null);
                  onSetToolMode('select');
                }}
                aria-label={lang === 'ar' ? 'إنهاء وضع الرسم' : 'Exit Drawing Mode'}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition active:scale-95"
              >
                <X className="w-4 h-4" />
                <span>{lang === 'ar' ? 'إنهاء' : 'Done'}</span>
              </button>
            </div>
          </div>

          <div className="p-4 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-1 min-w-[200px] items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSetToolMode('freehand')}
                  className={`flex-1 min-h-[42px] px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition active:scale-95 ${
                    toolMode === 'freehand'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  <Brush className="w-4 h-4 shrink-0" />
                  <span>{lang === 'ar' ? 'فرشاة حرة' : 'Freehand'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetToolMode('pen')}
                  className={`flex-1 min-h-[42px] px-3.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition active:scale-95 ${
                    toolMode === 'pen'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  <PenTool className="w-4 h-4 shrink-0" />
                  <span>{t(lang, 'penTool')}</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="text-xs font-bold text-zinc-700 dark:text-zinc-200">
                  {lang === 'ar' ? 'اللون' : 'Color'}
                </span>
                <ColorSwatchButton
                  ariaLabel={lang === 'ar' ? 'لون الرسم' : 'Brush Color'}
                  value={drawColor}
                  palettes={palettes}
                  lang={lang}
                  onChange={onChangeDrawColor}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PrecisionSlider
                label={lang === 'ar' ? 'حجم الخط' : 'Brush Size'}
                ariaLabel={lang === 'ar' ? 'حجم الخط' : 'Brush Size'}
                value={drawSize}
                min={2}
                max={64}
                suffix="px"
                onChange={(next) => onChangeDrawSize(next)}
              />
              <PrecisionSlider
                label={lang === 'ar' ? 'تنعيم الخط' : 'Brush Smoothing'}
                ariaLabel={lang === 'ar' ? 'تنعيم الخط' : 'Brush Smoothing'}
                value={drawSmoothing}
                min={0}
                max={100}
                suffix="%"
                onChange={(next) => onChangeDrawSmoothing(next)}
              />
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderTrayResetButton = () => {
    if (!activeChip) return null;
    if (activeChip === 't-size' && st) {
      return (
        <button
          type="button"
          data-testid="tray-reset"
          onClick={() => updateTextStyle({ fontSize: 56 }, true)}
          aria-label={t(lang, 'reset')}
          className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300 hover:text-[#FFB800] transition active:scale-95"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      );
    }
    if (activeChip === 't-shadow' && st) {
      return (
        <button
          type="button"
          data-testid="tray-reset"
          onClick={() => updateTextStyle({ shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 4, innerShadowBlur: 0 }, true)}
          aria-label={t(lang, 'reset')}
          className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300 hover:text-[#FFB800] transition active:scale-95"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      );
    }
    if (activeChip === 't-curve' && st) {
      return (
        <button
          type="button"
          data-testid="tray-reset"
          onClick={() => updateTextStyle({ curveAngle: 0 }, true)}
          aria-label={t(lang, 'reset')}
          className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300 hover:text-[#FFB800] transition active:scale-95"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      );
    }
    if (activeChip === 'i-adjust' && imgData) {
      return (
        <button
          type="button"
          data-testid="tray-reset"
          onClick={() => updateImageAdj({ ...DEFAULT_IMAGE_ADJUSTMENTS }, true)}
          aria-label={t(lang, 'reset')}
          className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300 hover:text-[#FFB800] transition active:scale-95"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      );
    }
    if (activeChip === 'c-global') {
      return (
        <button
          type="button"
          data-testid="tray-reset"
          onClick={() => onUpdateGlobalAdjustments({ ...DEFAULT_GLOBAL_ADJUSTMENTS }, true)}
          aria-label={t(lang, 'reset')}
          className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-300 hover:text-[#FFB800] transition active:scale-95"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      );
    }
    return null;
  };

  const renderParameterTray = () => {
    if (isDrawingMode || !activeChip) return null;

    const titleMeta = TRAY_TITLES[activeChip];
    const trayTitle = titleMeta ? (lang === 'ar' ? titleMeta.ar : titleMeta.en) : (lang === 'ar' ? 'خصائص الأداة' : 'Tool Options');

    return (
      <div
        data-testid="dock-param-tray"
        className="tayf-sheet-enter border-t border-black/10 dark:border-white/10 bg-[#FFFFFF] dark:bg-[#141418] min-h-[220px] max-h-[42dvh] flex flex-col shadow-[0_-12px_32px_rgba(0,0,0,0.28)]"
      >
        <div className="max-w-7xl mx-auto w-full flex flex-col min-h-0 flex-1">
          {/* Structured 48px Drawer Header */}
          <div className="h-[48px] shrink-0 px-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-[#9A6300] dark:text-[#FFB800] truncate">
              {trayTitle}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              {renderTrayResetButton()}
              <button
                type="button"
                data-testid="tray-cancel"
                onClick={handleCancelTray}
                aria-label={lang === 'ar' ? 'إلغاء' : 'Cancel'}
                className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/10 text-zinc-600 dark:text-zinc-200 hover:bg-rose-500/15 hover:text-rose-500 transition active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
              <button
                type="button"
                data-testid="tray-confirm"
                onClick={handleConfirmTray}
                aria-label={lang === 'ar' ? 'تطبيق' : 'Confirm'}
                className="min-w-[42px] min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-1 bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-extrabold text-xs shadow-sm transition active:scale-95"
              >
                <Check className="w-5 h-5" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'تطبيق' : 'Apply'}</span>
              </button>
            </div>
          </div>

          <div className="p-4 space-y-4 overflow-y-auto no-scrollbar flex-1">

          {/* TEXT TRAYS */}
          {activeChip === 't-edit' && selectedLayer?.type === 'text' && st && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <textarea
                  dir="auto"
                  rows={2}
                  aria-label={t(lang, 'textContent')}
                  value={selectedLayer.text ?? ''}
                  onChange={(e) => onUpdateLayer(selectedLayer.id, { text: e.target.value }, true)}
                  className="flex-1 rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0D0D12] px-3.5 py-2.5 text-sm font-bold text-zinc-900 dark:text-white focus:border-[#FFB800] focus:outline-none"
                />
                <div className="flex sm:flex-col items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {(
                      [
                        { id: 'right', icon: AlignRight },
                        { id: 'center', icon: AlignCenter },
                        { id: 'left', icon: AlignLeft },
                      ] as const
                    ).map((a) => {
                      const Icon = a.icon;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          aria-label={`Align ${a.id}`}
                          onClick={() => updateTextStyle({ align: a.id })}
                          className={`min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center transition active:scale-95 ${
                            st.align === a.id
                              ? 'bg-[#FFB800] text-[#09090B]'
                              : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={handleExportTransparentTextPng}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#FFB800]/50 text-[#B87A00] dark:text-[#FFB800] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition active:scale-95"
                  >
                    <Download className="w-4 h-4" />
                    {t(lang, 'exportTextPng')}
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-zinc-500 me-1">{t(lang, 'tashkeelKashida')}:</span>
                {DIACRITICS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onUpdateLayer(selectedLayer.id, { text: `${selectedLayer.text ?? ''}${d}` }, true)}
                    className="min-w-[38px] min-h-[38px] rounded-xl bg-zinc-200/80 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-base font-bold transition active:scale-95"
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeChip === 't-font' && st && (
            <div className="space-y-4">
              {onOpenFontsManager && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                    {lang === 'ar'
                      ? `${allFontFamilies.length} خط متاح`
                      : `${allFontFamilies.length} fonts available`}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenFontsManager}
                    data-testid="studio-open-fonts-manager"
                    className="min-h-[36px] px-3 rounded-xl border border-[#FFB800]/50 text-[#C68600] dark:text-[#FFB800] hover:bg-[#FFB800]/10 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'ar' ? 'إدارة خطوط النصوص' : 'Manage Fonts'}</span>
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {allFontFamilies.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => updateTextStyle({ fontFamily: f })}
                    style={{ fontFamily: `"${f}", sans-serif` }}
                    className={`min-h-[44px] px-3 rounded-xl text-sm font-bold truncate border transition active:scale-95 ${
                      st.fontFamily === f
                        ? 'bg-[#FFB800] border-[#FFB800] text-[#09090B] shadow-sm'
                        : 'bg-zinc-100 dark:bg-white/[0.06] border-black/10 dark:border-white/10 text-zinc-900 dark:text-zinc-100 hover:border-[#FFB800]/50'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                  {[400, 600, 700, 800].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => updateTextStyle({ fontWeight: w })}
                      className={`flex-1 min-h-[42px] rounded-xl text-xs font-mono font-bold transition active:scale-95 ${
                        st.fontWeight === w
                          ? 'bg-[#FFB800] text-[#09090B]'
                          : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateTextStyle({ fontStyle: st.fontStyle === 'italic' ? 'normal' : 'italic' })
                  }
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold italic transition active:scale-95 ${
                    st.fontStyle === 'italic'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  {lang === 'ar' ? 'مائل (Italic)' : 'Italic'}
                </button>
              </div>
            </div>
          )}

          {activeChip === 't-size' && st && (
            <PrecisionSlider
              label={t(lang, 'fontSize')}
              ariaLabel={t(lang, 'fontSize')}
              value={st.fontSize}
              min={16}
              max={220}
              suffix="px"
              onChange={(next, commit) => updateTextStyle({ fontSize: next }, commit)}
            />
          )}

          {activeChip === 't-fill' && st && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2.5">
                  {(['solid', 'gradient', 'image'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => updateTextStyle({ fillType: m })}
                      className={`min-h-[42px] px-4 rounded-xl text-xs font-bold transition active:scale-95 ${
                        st.fillType === m
                          ? 'bg-[#FFB800] text-[#09090B]'
                          : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      {m === 'solid' ? t(lang, 'solid') : m === 'gradient' ? t(lang, 'gradient') : t(lang, 'texture')}
                    </button>
                  ))}
                </div>
                {st.fillType === 'solid' && (
                  <ColorSwatchButton
                    ariaLabel={lang === 'ar' ? 'لون النص' : 'Text Color'}
                    value={st.color}
                    palettes={palettes}
                    lang={lang}
                    onRequestEyedropper={() => onSetToolMode('eyedropper')}
                    onChange={(next) => updateTextStyle({ color: next })}
                  />
                )}
                {st.fillType === 'image' && (
                  <div>
                    <input
                      ref={texInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          updateTextStyle({ fillType: 'image', textureDataUrl: reader.result as string }, true);
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => texInputRef.current?.click()}
                      className="min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-white/10 text-white text-xs font-bold flex items-center gap-2 transition active:scale-95"
                    >
                      <ImagePlus className="w-4 h-4 text-[#FFB800]" />
                      {lang === 'ar' ? 'اختيار صورة للتلبيس' : 'Pick Texture Image'}
                    </button>
                  </div>
                )}
              </div>
              {st.fillType === 'gradient' && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex items-center gap-3 shrink-0">
                    <ColorSwatchButton
                      ariaLabel={lang === 'ar' ? 'بداية التدرج' : 'Gradient Start'}
                      value={st.gradientStops[0]?.color || '#FFB800'}
                      palettes={palettes}
                      lang={lang}
                      onRequestEyedropper={() => onSetToolMode('eyedropper')}
                      onChange={(next) =>
                        updateTextStyle({
                          gradientStops: [
                            { offset: 0, color: next },
                            st.gradientStops[1] || { offset: 100, color: '#FFFFFF' },
                          ],
                        })
                      }
                    />
                    <ColorSwatchButton
                      ariaLabel={lang === 'ar' ? 'نهاية التدرج' : 'Gradient End'}
                      value={st.gradientStops[1]?.color || '#FFFFFF'}
                      palettes={palettes}
                      lang={lang}
                      onRequestEyedropper={() => onSetToolMode('eyedropper')}
                      onChange={(next) =>
                        updateTextStyle({
                          gradientStops: [
                            st.gradientStops[0] || { offset: 0, color: '#FFB800' },
                            { offset: 100, color: next },
                          ],
                        })
                      }
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <PrecisionSlider
                      label={lang === 'ar' ? 'زاوية التدرج' : 'Angle'}
                      value={st.gradientAngle}
                      min={0}
                      max={360}
                      suffix="°"
                      onChange={(next, commit) => updateTextStyle({ gradientAngle: next }, commit)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {activeChip === 't-stroke' && st && (
            <div className="flex items-center gap-4">
              <ColorSwatchButton
                ariaLabel={t(lang, 'stroke')}
                value={st.strokeColor}
                palettes={palettes}
                lang={lang}
                onRequestEyedropper={() => onSetToolMode('eyedropper')}
                onChange={(next) => updateTextStyle({ strokeColor: next })}
              />
              <div className="flex-1 min-w-0">
                <PrecisionSlider
                  label={t(lang, 'stroke')}
                  value={st.strokeWidth}
                  min={0}
                  max={20}
                  suffix="px"
                  onChange={(next, commit) => updateTextStyle({ strokeWidth: next }, commit)}
                />
              </div>
            </div>
          )}

          {activeChip === 't-shadow' && st && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="flex items-center gap-3">
                <ColorSwatchButton
                  ariaLabel={t(lang, 'shadow')}
                  value={st.shadowColor}
                  palettes={palettes}
                  lang={lang}
                  onRequestEyedropper={() => onSetToolMode('eyedropper')}
                  onChange={(next) => updateTextStyle({ shadowColor: next })}
                />
                <div className="flex-1 min-w-0">
                  <PrecisionSlider
                    label={t(lang, 'shadow')}
                    value={st.shadowBlur}
                    min={0}
                    max={48}
                    suffix="px"
                    onChange={(next, commit) => updateTextStyle({ shadowBlur: next }, commit)}
                  />
                </div>
              </div>
              <PrecisionSlider
                label={t(lang, 'innerShadow')}
                value={st.innerShadowBlur}
                min={0}
                max={24}
                suffix="px"
                onChange={(next, commit) => updateTextStyle({ innerShadowBlur: next }, commit)}
              />
              <PrecisionSlider
                label={lang === 'ar' ? 'الإزاحة الأفقية (X)' : 'Offset X'}
                value={st.shadowOffsetX}
                min={-24}
                max={24}
                suffix="px"
                onChange={(next, commit) => updateTextStyle({ shadowOffsetX: next }, commit)}
              />
              <PrecisionSlider
                label={lang === 'ar' ? 'الإزاحة العمودية (Y)' : 'Offset Y'}
                value={st.shadowOffsetY}
                min={-24}
                max={24}
                suffix="px"
                onChange={(next, commit) => updateTextStyle({ shadowOffsetY: next }, commit)}
              />
            </div>
          )}

          {activeChip === 't-glow' && st && (
            <div className="flex items-center gap-4">
              <ColorSwatchButton
                ariaLabel={t(lang, 'outerGlow')}
                value={st.outerGlowColor}
                palettes={palettes}
                lang={lang}
                onRequestEyedropper={() => onSetToolMode('eyedropper')}
                onChange={(next) => updateTextStyle({ outerGlowColor: next })}
              />
              <div className="flex-1 min-w-0">
                <PrecisionSlider
                  label={t(lang, 'outerGlow')}
                  value={st.outerGlowBlur}
                  min={0}
                  max={48}
                  suffix="px"
                  onChange={(next, commit) => updateTextStyle({ outerGlowBlur: next }, commit)}
                />
              </div>
            </div>
          )}

          {activeChip === 't-curve' && st && (
            <PrecisionSlider
              label={t(lang, 'curveText')}
              ariaLabel={t(lang, 'curveText')}
              value={st.curveAngle}
              min={-180}
              max={180}
              suffix="°"
              onChange={(next, commit) => updateTextStyle({ curveAngle: next }, commit)}
            />
          )}

          {activeChip === 't-box' && st && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={st.pillBgEnabled}
                  onClick={() => updateTextStyle({ pillBgEnabled: !st.pillBgEnabled })}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 transition active:scale-95 ${
                    st.pillBgEnabled
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                  }`}
                >
                  <Highlighter className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تفعيل الخلفية' : 'Enable Box'}</span>
                </button>
                <ColorSwatchButton
                  ariaLabel={lang === 'ar' ? 'لون خلفية النص' : 'Box Color'}
                  value={st.pillBgColor}
                  palettes={palettes}
                  lang={lang}
                  onRequestEyedropper={() => onSetToolMode('eyedropper')}
                  onChange={(next) => updateTextStyle({ pillBgColor: next, pillBgEnabled: true })}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <PrecisionSlider
                  label={lang === 'ar' ? 'استدارة الحواف' : 'Radius'}
                  value={st.pillBgRadius}
                  min={0}
                  max={80}
                  suffix="px"
                  onChange={(next, commit) => updateTextStyle({ pillBgRadius: next }, commit)}
                />
                <PrecisionSlider
                  label={lang === 'ar' ? 'الحشوة' : 'Padding'}
                  value={st.pillBgPaddingX}
                  min={0}
                  max={64}
                  suffix="px"
                  onChange={(next, commit) =>
                    updateTextStyle(
                      {
                        pillBgPaddingX: next,
                        pillBgPaddingY: Math.round(next * 0.55),
                      },
                      commit,
                    )
                  }
                />
              </div>
            </div>
          )}

          {activeChip === 't-spacing' && st && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <PrecisionSlider
                label={lang === 'ar' ? 'تباعد الأسطر' : 'Line Height'}
                ariaLabel={lang === 'ar' ? 'تباعد الأسطر' : 'Line Height'}
                value={st.lineHeight}
                min={0.9}
                max={2.4}
                step={0.05}
                onChange={(next, commit) => updateTextStyle({ lineHeight: next }, commit)}
              />
              <PrecisionSlider
                label={lang === 'ar' ? 'تباعد الحروف' : 'Letter Space'}
                ariaLabel={lang === 'ar' ? 'تباعد الحروف' : 'Letter Space'}
                value={st.letterSpacing}
                min={-4}
                max={24}
                suffix="px"
                onChange={(next, commit) => updateTextStyle({ letterSpacing: next }, commit)}
              />
              <PrecisionSlider
                label={lang === 'ar' ? 'مدّ الكشيدة' : 'Kashida'}
                value={st.kashidaLevel}
                min={0}
                max={3}
                onChange={(next, commit) => updateTextStyle({ kashidaLevel: next }, commit)}
              />
            </div>
          )}

          {/* SHAPES & DRAW TRAYS */}
          {activeChip === 'v-kind' && vec && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
                {SHAPE_KINDS.map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => updateVector({ shapeKind: item.kind })}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition active:scale-95 ${
                      vec.shapeKind === item.kind
                        ? 'bg-[#FFB800] text-[#09090B]'
                        : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                    }`}
                  >
                    {lang === 'ar' ? item.ar : item.en}
                  </button>
                ))}
              </div>
              {(vec.shapeKind === 'polygon' || vec.shapeKind === 'star') && (
                <PrecisionSlider
                  label={lang === 'ar' ? 'عدد الأضلاع' : 'Sides'}
                  value={vec.sides}
                  min={3}
                  max={16}
                  onChange={(next, commit) => updateVector({ sides: next }, commit)}
                />
              )}
            </div>
          )}

          {activeChip === 'v-fill' && vec && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => updateVector({ fillType: 'solid' })}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold transition active:scale-95 ${
                    vec.fillType === 'solid'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {t(lang, 'solid')}
                </button>
                <button
                  type="button"
                  onClick={() => updateVector({ fillType: 'none' })}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold transition active:scale-95 ${
                    vec.fillType === 'none'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {lang === 'ar' ? 'بدون تعبئة ∅' : 'No Fill ∅'}
                </button>
              </div>
              {vec.fillType !== 'none' && (
                <ColorSwatchButton
                  ariaLabel={lang === 'ar' ? 'لون التعبئة' : 'Fill Color'}
                  value={vec.fillColor}
                  palettes={palettes}
                  lang={lang}
                  onRequestEyedropper={() => onSetToolMode('eyedropper')}
                  onChange={(next) => updateVector({ fillType: 'solid', fillColor: next })}
                />
              )}
            </div>
          )}

          {activeChip === 'v-gradient' && vec && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => updateVector({ fillType: vec.fillType === 'gradient' ? 'solid' : 'gradient' })}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold transition active:scale-95 ${
                    vec.fillType === 'gradient'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {vec.fillType === 'gradient'
                    ? (lang === 'ar' ? 'التدرج مفعل' : 'Gradient On')
                    : (lang === 'ar' ? 'تفعيل التدرج' : 'Enable Gradient')}
                </button>
                <ColorSwatchButton
                  ariaLabel={lang === 'ar' ? 'بداية التدرج' : 'Gradient Start'}
                  value={vec.gradientStops[0]?.color || '#FFB800'}
                  palettes={palettes}
                  lang={lang}
                  onRequestEyedropper={() => onSetToolMode('eyedropper')}
                  onChange={(next) =>
                    updateVector({
                      fillType: 'gradient',
                      gradientStops: [
                        { offset: 0, color: next },
                        vec.gradientStops[1] || { offset: 100, color: '#FF6B00' },
                      ],
                    })
                  }
                />
                <ColorSwatchButton
                  ariaLabel={lang === 'ar' ? 'نهاية التدرج' : 'Gradient End'}
                  value={vec.gradientStops[1]?.color || '#FF6B00'}
                  palettes={palettes}
                  lang={lang}
                  onRequestEyedropper={() => onSetToolMode('eyedropper')}
                  onChange={(next) =>
                    updateVector({
                      fillType: 'gradient',
                      gradientStops: [
                        vec.gradientStops[0] || { offset: 0, color: '#FFB800' },
                        { offset: 100, color: next },
                      ],
                    })
                  }
                />
              </div>
              <PrecisionSlider
                label={lang === 'ar' ? 'زاوية التدرج' : 'Angle'}
                value={vec.gradientAngle}
                min={0}
                max={360}
                suffix="°"
                onChange={(next, commit) => updateVector({ fillType: 'gradient', gradientAngle: next }, commit)}
              />
            </div>
          )}

          {activeChip === 'v-stroke' && vec && (
            <div className="flex items-center gap-4">
              <ColorSwatchButton
                ariaLabel={t(lang, 'stroke')}
                value={vec.strokeColor}
                palettes={palettes}
                lang={lang}
                onRequestEyedropper={() => onSetToolMode('eyedropper')}
                onChange={(next) => updateVector({ strokeColor: next })}
              />
              <div className="flex-1 min-w-0">
                <PrecisionSlider
                  label={t(lang, 'stroke')}
                  value={vec.strokeWidth}
                  min={0}
                  max={28}
                  suffix="px"
                  onChange={(next, commit) => updateVector({ strokeWidth: next }, commit)}
                />
              </div>
            </div>
          )}

          {activeChip === 'v-radius' && vec && (
            <PrecisionSlider
              label={lang === 'ar' ? 'استدارة الزوايا' : 'Corner Radius'}
              value={vec.cornerRadius}
              min={0}
              max={160}
              suffix="px"
              onChange={(next, commit) => updateVector({ cornerRadius: next }, commit)}
            />
          )}

          {activeChip === 'v-boolean' && (
            <div className="flex flex-wrap items-center gap-3">
              {canBoolean ? (
                <>
                  <button
                    type="button"
                    onClick={() => runBoolean('union')}
                    className="min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-white text-xs font-bold flex items-center gap-2 transition active:scale-95"
                  >
                    <Combine className="w-4 h-4" />
                    {t(lang, 'union')}
                  </button>
                  <button
                    type="button"
                    onClick={() => runBoolean('subtract')}
                    className="min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-white text-xs font-bold flex items-center gap-2 transition active:scale-95"
                  >
                    <Minus className="w-4 h-4" />
                    {t(lang, 'subtract')}
                  </button>
                  <button
                    type="button"
                    onClick={() => runBoolean('intersect')}
                    className="min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-white text-xs font-bold flex items-center gap-2 transition active:scale-95"
                  >
                    <GitCompare className="w-4 h-4" />
                    {t(lang, 'intersect')}
                  </button>
                </>
              ) : (
                <p className="text-xs text-zinc-500">
                  {lang === 'ar'
                    ? 'ضع شكلين متجهين فوق بعضهما في الطبقات لتطبيق الدمج أو الطرح أو التقاطع.'
                    : 'Place two vector shape layers above one another to apply Union, Subtract, or Intersect.'}
                </p>
              )}
            </div>
          )}

          {/* IMAGE & SVG TRAYS */}
          {activeChip === 'i-crop' && selectedLayer && imgData && (
            <div className="flex flex-wrap items-center gap-3">
              {(['Free', '1:1', '4:5', '9:16', '16:9'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => {
                    const nextCrop = computeAspectCrop(imgData.naturalWidth, imgData.naturalHeight, ratio);
                    onUpdateLayer(
                      selectedLayer.id,
                      { image: { ...imgData, crop: { ...nextCrop, aspect: ratio } } },
                      true,
                    );
                  }}
                  className={`min-h-[42px] px-4 rounded-xl font-mono text-xs font-bold transition active:scale-95 ${
                    imgData.crop.aspect === ratio
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          )}

          {activeChip === 'i-magic' && imgData && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSetToolMode(toolMode === 'magic-eraser' ? 'select' : 'magic-eraser')}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 transition active:scale-95 ${
                    toolMode === 'magic-eraser'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  <Wand2 className="w-4 h-4" />
                  {toolMode === 'magic-eraser'
                    ? (lang === 'ar' ? 'اضغط على اللون في الصورة' : 'Tap Color to Erase')
                    : t(lang, 'magicEraser')}
                </button>
                {imgData.maskDataUrl && selectedLayer && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, { image: { ...imgData, maskDataUrl: undefined } }, true)
                    }
                    className="min-h-[42px] px-4 rounded-xl border border-rose-500/40 text-rose-500 text-xs font-bold transition active:scale-95"
                  >
                    {t(lang, 'reset')}
                  </button>
                )}
              </div>
              <PrecisionSlider
                label={lang === 'ar' ? 'الحساسية' : 'Tolerance'}
                value={magicTolerance}
                min={10}
                max={120}
                onChange={(next) => onChangeMagicTolerance(next)}
              />
            </div>
          )}

          {activeChip === 'i-eraser' && imgData && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSetToolMode(toolMode === 'eraser' ? 'select' : 'eraser')}
                  className={`flex-1 min-w-[120px] min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition active:scale-95 ${
                    toolMode === 'eraser'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  <Eraser className="w-4 h-4" />
                  {t(lang, 'manualEraser')}
                </button>
                <button
                  type="button"
                  onClick={() => onSetToolMode(toolMode === 'mask-brush' ? 'select' : 'mask-brush')}
                  className={`flex-1 min-w-[120px] min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition active:scale-95 ${
                    toolMode === 'mask-brush'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  <Paintbrush className="w-4 h-4" />
                  {t(lang, 'maskBrush')}
                </button>
                {imgData.maskDataUrl && selectedLayer && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateLayer(selectedLayer.id, { image: { ...imgData, maskDataUrl: undefined } }, true)
                    }
                    className="min-h-[42px] px-4 rounded-xl border border-rose-500/40 text-rose-500 text-xs font-bold transition active:scale-95"
                  >
                    {t(lang, 'reset')}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <PrecisionSlider
                  label={lang === 'ar' ? 'حجم الفرشاة' : 'Brush Size'}
                  value={brushSize}
                  min={10}
                  max={140}
                  suffix="px"
                  onChange={(next) => onChangeBrushSize(next)}
                />
                <PrecisionSlider
                  label={lang === 'ar' ? 'التنعيم' : 'Feather'}
                  value={brushFeather}
                  min={0}
                  max={100}
                  suffix="%"
                  onChange={(next) => onChangeBrushFeather(next)}
                />
              </div>
            </div>
          )}

          {activeChip === 'i-adjust' && imgData && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(
                [
                  { key: 'brightness', labelAr: 'السطوع', labelEn: 'Brightness', min: -100, max: 100 },
                  { key: 'contrast', labelAr: 'التباين', labelEn: 'Contrast', min: -100, max: 100 },
                  { key: 'exposure', labelAr: 'التعريض', labelEn: 'Exposure', min: -100, max: 100 },
                  { key: 'highlights', labelAr: 'الإضاءات', labelEn: 'Highlights', min: -100, max: 100 },
                  { key: 'shadows', labelAr: 'الظلال', labelEn: 'Shadows', min: -100, max: 100 },
                  { key: 'saturation', labelAr: 'التشبع', labelEn: 'Saturation', min: -100, max: 100 },
                  { key: 'warmth', labelAr: 'الدفء', labelEn: 'Warmth', min: -100, max: 100 },
                  { key: 'clarity', labelAr: 'الوضوح', labelEn: 'Clarity', min: 0, max: 100 },
                  { key: 'blur', labelAr: 'التمويه', labelEn: 'Blur', min: 0, max: 24 },
                  { key: 'grain', labelAr: 'التحبيب', labelEn: 'Grain', min: 0, max: 100 },
                  { key: 'vignette', labelAr: 'التظليل', labelEn: 'Vignette', min: 0, max: 100 },
                ] as const
              ).map((s) => (
                <PrecisionSlider
                  key={s.key}
                  label={lang === 'ar' ? s.labelAr : s.labelEn}
                  ariaLabel={lang === 'ar' ? s.labelAr : s.labelEn}
                  value={imgData.adjustments[s.key]}
                  min={s.min}
                  max={s.max}
                  onChange={(next, commit) => updateImageAdj({ [s.key]: next }, commit)}
                />
              ))}
            </div>
          )}

          {activeChip === 'i-presets' && imgData && (
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => updateImageAdj({ preset: p.id })}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold shrink-0 transition active:scale-95 ${
                    imgData.adjustments.preset === p.id
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {lang === 'ar' ? p.labelAr : p.labelEn}
                </button>
              ))}
            </div>
          )}

          {activeChip === 'i-selective' && selectedLayer && imgData && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={imgData.selectiveColor.enabled}
                  onClick={() =>
                    onUpdateLayer(
                      selectedLayer.id,
                      {
                        image: {
                          ...imgData,
                          selectiveColor: { ...imgData.selectiveColor, enabled: !imgData.selectiveColor.enabled },
                        },
                      },
                      true,
                    )
                  }
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 transition active:scale-95 ${
                    imgData.selectiveColor.enabled
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  <Contrast className="w-4 h-4" />
                  <span>{t(lang, 'selectiveColor')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetToolMode(toolMode === 'eyedropper' ? 'select' : 'eyedropper')}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 transition active:scale-95 ${
                    toolMode === 'eyedropper' ? 'bg-[#FFB800] text-[#09090B]' : 'bg-zinc-200/80 dark:bg-white/10'
                  }`}
                >
                  <Pipette className="w-4 h-4" />
                  {t(lang, 'eyedropper')}
                </button>
                <button
                  type="button"
                  onClick={handleExtractPalette}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-white/10 text-white text-xs font-bold flex items-center gap-2 transition active:scale-95"
                >
                  <Palette className="w-4 h-4 text-[#FFB800]" />
                  {t(lang, 'extractPalette')}
                </button>
              </div>
              <PrecisionSlider
                label={lang === 'ar' ? 'درجة اللون (Hue)' : 'Hue'}
                value={imgData.selectiveColor.targetHue}
                min={0}
                max={360}
                suffix="°"
                onChange={(next, commit) =>
                  onUpdateLayer(
                    selectedLayer.id,
                    {
                      image: {
                        ...imgData,
                        selectiveColor: {
                          ...imgData.selectiveColor,
                          enabled: true,
                          targetHue: next,
                        },
                      },
                    },
                    commit,
                  )
                }
              />
              {imgData.extractedPalette && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {imgData.extractedPalette.map((hex, idx) => (
                    <span
                      key={idx}
                      style={{ backgroundColor: hex }}
                      title={hex}
                      className="w-9 h-9 rounded-xl border border-white/20 shadow"
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeChip === 'i-svg-color' && (
            <div className="flex flex-wrap items-center gap-3">
              {vec?.shapeKind === 'svg' ? (
                <>
                  <button
                    type="button"
                    onClick={() => updateVector({ fillType: 'none' })}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-bold transition active:scale-95 ${
                      vec.fillType === 'none' ? 'bg-[#FFB800] text-[#09090B]' : 'bg-zinc-200/80 dark:bg-white/10'
                    }`}
                  >
                    {lang === 'ar' ? 'ألوان SVG الأصلية' : 'Original SVG Colors'}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateVector({ fillType: 'solid' })}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-bold transition active:scale-95 ${
                      vec.fillType === 'solid' ? 'bg-[#FFB800] text-[#09090B]' : 'bg-zinc-200/80 dark:bg-white/10'
                    }`}
                  >
                    {lang === 'ar' ? 'تلوين موحد' : 'Solid Recolor'}
                  </button>
                  <ColorSwatchButton
                    ariaLabel={lang === 'ar' ? 'لون SVG' : 'SVG Color'}
                    value={vec.fillColor}
                    palettes={palettes}
                    lang={lang}
                    onRequestEyedropper={() => onSetToolMode('eyedropper')}
                    onChange={(next) => updateVector({ fillType: 'solid', fillColor: next })}
                  />
                </>
              ) : (
                <p className="text-xs text-zinc-500">
                  {lang === 'ar'
                    ? 'اختر ملف SVG أو حوّل الصورة إلى فيكتور أولاً لتلوين المسارات المتجهة بدقة.'
                    : 'Select an SVG layer or trace this image to vector first to recolor vector paths.'}
                </p>
              )}
            </div>
          )}

          {/* CANVAS TRAYS */}
          {activeChip === 'c-size' && (
            <div className="space-y-4">
              <div
                data-testid="canvas-size-presets-row"
                className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1"
              >
                {project.background.type === 'image' && project.background.imageDataUrl && (
                  <button
                    type="button"
                    data-testid="canvas-preset-original-bg"
                    onClick={() => {
                      if (project.background.imageWidth && project.background.imageHeight) {
                        const capped = capDimensionsToMaxEdge(
                          project.background.imageWidth,
                          project.background.imageHeight,
                        );
                        onUpdateCanvasSize(capped.width, capped.height);
                        return;
                      }
                      const img = new Image();
                      img.onload = () => {
                        const capped = capDimensionsToMaxEdge(img.naturalWidth, img.naturalHeight);
                        onUpdateCanvasSize(capped.width, capped.height);
                      };
                      img.src = project.background.imageDataUrl!;
                    }}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-2 transition active:scale-95 ${
                      project.background.imageWidth === project.width &&
                      project.background.imageHeight === project.height
                        ? 'bg-[#FFB800] text-[#09090B]'
                        : 'bg-[#FFB800]/15 border border-[#FFB800]/45 text-[#B87A00] dark:text-[#FFB800]'
                    }`}
                  >
                    <span>{lang === 'ar' ? 'أصلي الصورة' : 'Original Photo'}</span>
                    {project.background.imageWidth && project.background.imageHeight && (
                      <span dir="ltr" className="font-mono text-[11px] opacity-85 tabular-nums">
                        {project.background.imageWidth}×{project.background.imageHeight}
                      </span>
                    )}
                  </button>
                )}
                {CANVAS_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`canvas-preset-${preset.id}`}
                    onClick={() => onUpdateCanvasSize(preset.width, preset.height)}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-2 transition active:scale-95 ${
                      project.width === preset.width && project.height === preset.height
                        ? 'bg-[#FFB800] text-[#09090B]'
                        : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                    }`}
                  >
                    <span className="font-mono">{preset.ratioLabel}</span>
                    <span>{lang === 'ar' ? preset.labelAr : preset.labelEn}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 bg-zinc-200/80 dark:bg-white/10 rounded-xl p-1">
                  {(['px', 'cm'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setSizeUnit(u)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition ${
                        sizeUnit === u ? 'bg-[#FFB800] text-[#09090B]' : 'text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  aria-label={t(lang, 'width')}
                  value={wInput}
                  onChange={(e) => setWInput(Number(e.target.value))}
                  className="w-24 min-h-[42px] rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0D0D12] px-3 text-xs font-mono tabular-nums"
                />
                <span className="text-xs text-zinc-500">×</span>
                <input
                  type="number"
                  aria-label={t(lang, 'height')}
                  value={hInput}
                  onChange={(e) => setHInput(Number(e.target.value))}
                  className="w-24 min-h-[42px] rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0D0D12] px-3 text-xs font-mono tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => {
                    const pw = sizeUnit === 'cm' ? cmToPx(wInput) : Math.max(64, Math.round(wInput));
                    const ph = sizeUnit === 'cm' ? cmToPx(hInput) : Math.max(64, Math.round(hInput));
                    onUpdateCanvasSize(pw, ph);
                  }}
                  className="min-h-[42px] px-5 rounded-xl bg-[#FFB800] text-[#09090B] text-xs font-bold transition active:scale-95"
                >
                  {t(lang, 'apply')}
                </button>
              </div>
            </div>
          )}

          {activeChip === 'c-bg' && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {(
                  [
                    { id: 'solid', ar: t(lang, 'solid'), en: t(lang, 'solid') },
                    { id: 'gradient', ar: t(lang, 'gradient'), en: t(lang, 'gradient') },
                    { id: 'transparent', ar: 'شفاف', en: 'Transparent' },
                    { id: 'image', ar: 'صورة', en: 'Image' },
                  ] as const
                ).map((bt) => (
                  <button
                    key={bt.id}
                    type="button"
                    onClick={() => {
                      if (bt.id === 'image' && !project.background.imageDataUrl) {
                        bgImgInputRef.current?.click();
                        return;
                      }
                      onUpdateBackground({
                        ...project.background,
                        type: bt.id,
                        gradientTo: project.background.gradientTo || '#1F1F27',
                      });
                    }}
                    className={`min-h-[42px] px-4 rounded-xl text-xs font-bold transition active:scale-95 ${
                      project.background.type === bt.id
                        ? 'bg-[#FFB800] text-[#09090B]'
                        : 'bg-zinc-200/80 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
                    }`}
                  >
                    {lang === 'ar' ? bt.ar : bt.en}
                  </button>
                ))}
              </div>

              {(project.background.type === 'solid' || project.background.type === 'gradient') && (
                <div className="flex items-center gap-3">
                  <ColorSwatchButton
                    ariaLabel={lang === 'ar' ? 'لون الخلفية الأساسي' : 'Background Primary Color'}
                    value={project.background.color}
                    palettes={palettes}
                    lang={lang}
                    onChange={(next) => onUpdateBackground({ ...project.background, color: next })}
                  />
                  {project.background.type === 'gradient' && (
                    <ColorSwatchButton
                      ariaLabel={lang === 'ar' ? 'لون التدرج الثانوي' : 'Background Gradient Color'}
                      value={project.background.gradientTo || '#1F1F27'}
                      palettes={palettes}
                      lang={lang}
                      onChange={(next) => onUpdateBackground({ ...project.background, gradientTo: next })}
                    />
                  )}
                </div>
              )}

              {project.background.type === 'image' && (
                <button
                  type="button"
                  onClick={() => bgImgInputRef.current?.click()}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-900 dark:bg-white/10 text-white text-xs font-bold flex items-center gap-2 transition active:scale-95"
                >
                  <ImagePlus className="w-4 h-4 text-[#FFB800]" />
                  {lang === 'ar' ? 'تغيير صورة الخلفية' : 'Change Image'}
                </button>
              )}
              <input
                ref={bgImgInputRef}
                data-testid="bg-image-file-input"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (onUploadBackgroundImage) {
                    onUploadBackgroundImage(f);
                  } else {
                    const reader = new FileReader();
                    reader.onload = () => {
                      onUpdateBackground({
                        ...project.background,
                        type: 'image',
                        imageDataUrl: reader.result as string,
                      });
                    };
                    reader.readAsDataURL(f);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>
          )}

          {activeChip === 'c-grid' && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={showGrid}
                onClick={onToggleGridSnap}
                className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 transition active:scale-95 ${
                  showGrid ? 'bg-[#FFB800] text-[#09090B]' : 'bg-zinc-200/80 dark:bg-white/10'
                }`}
              >
                <Grid className="w-4 h-4" />
                {lang === 'ar' ? 'إظهار الشبكة' : 'Show Grid'}
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={snapEnabled}
                onClick={onToggleSnap}
                className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 transition active:scale-95 ${
                  snapEnabled ? 'bg-[#FFB800] text-[#09090B]' : 'bg-zinc-200/80 dark:bg-white/10'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                {lang === 'ar' ? 'المحاذاة المغناطيسية' : 'Magnetic Snap'}
              </button>
            </div>
          )}

          {activeChip === 'c-global' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(
                [
                  { key: 'brightness', ar: 'السطوع العام', en: 'Brightness', min: -50, max: 50 },
                  { key: 'contrast', ar: 'التباين العام', en: 'Contrast', min: -50, max: 50 },
                  { key: 'saturation', ar: 'التشبع اللوني', en: 'Saturation', min: -100, max: 100 },
                  { key: 'warmth', ar: 'الدفء اللوني', en: 'Warmth', min: -50, max: 50 },
                ] as const
              ).map((item) => (
                <PrecisionSlider
                  key={item.key}
                  label={lang === 'ar' ? item.ar : item.en}
                  ariaLabel={lang === 'ar' ? item.ar : item.en}
                  value={globalAdj[item.key]}
                  min={item.min}
                  max={item.max}
                  onChange={(next, commit) =>
                    onUpdateGlobalAdjustments({ ...globalAdj, [item.key]: next }, commit)
                  }
                />
              ))}
            </div>
          )}

          {/* SHARED: BLEND & OPACITY */}
          {activeChip === 's-blend' && selectedLayer && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <PrecisionSlider
                label={t(lang, 'opacity')}
                ariaLabel={t(lang, 'opacity')}
                value={selectedLayer.opacity}
                min={0}
                max={100}
                suffix="%"
                onChange={(next, commit) => onUpdateLayer(selectedLayer.id, { opacity: next }, commit)}
              />
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">{t(lang, 'blendMode')}</span>
                <select
                  aria-label={t(lang, 'blendMode')}
                  value={selectedLayer.blendMode}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, { blendMode: e.target.value as BlendMode }, true)
                  }
                  className="w-full min-h-[42px] rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#0D0D12] px-3 text-xs font-bold"
                >
                  {BLEND_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lang === 'ar' ? m.ar : m.en}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {/* SHARED: LAYER ORDER */}
          {activeChip === 's-order' && selectedLayer && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onLayerOrderExtreme(selectedLayer.id, 'forward')}
                className="min-h-[42px] px-4 rounded-xl bg-zinc-200/80 dark:bg-white/10 text-xs font-bold flex items-center gap-2 transition active:scale-95"
              >
                <ArrowUp className="w-4 h-4 text-[#FFB800]" />
                {lang === 'ar' ? 'تقديم' : 'Forward'}
              </button>
              <button
                type="button"
                onClick={() => onLayerOrderExtreme(selectedLayer.id, 'backward')}
                className="min-h-[42px] px-4 rounded-xl bg-zinc-200/80 dark:bg-white/10 text-xs font-bold flex items-center gap-2 transition active:scale-95"
              >
                <ArrowDown className="w-4 h-4 text-[#FFB800]" />
                {lang === 'ar' ? 'تأخير' : 'Backward'}
              </button>
              <button
                type="button"
                onClick={() => onLayerOrderExtreme(selectedLayer.id, 'front')}
                className="min-h-[42px] px-4 rounded-xl bg-zinc-200/80 dark:bg-white/10 text-xs font-bold flex items-center gap-2 transition active:scale-95"
              >
                <ArrowUpToLine className="w-4 h-4" />
                {lang === 'ar' ? 'للأمام كلياً' : 'To Front'}
              </button>
              <button
                type="button"
                onClick={() => onLayerOrderExtreme(selectedLayer.id, 'back')}
                className="min-h-[42px] px-4 rounded-xl bg-zinc-200/80 dark:bg-white/10 text-xs font-bold flex items-center gap-2 transition active:scale-95"
              >
                <ArrowDownToLine className="w-4 h-4" />
                {lang === 'ar' ? 'للخلف كلياً' : 'To Back'}
              </button>
              {layerIndex > 0 && (
                <button
                  type="button"
                  onClick={() => onMergeDown(selectedLayer.id)}
                  className="min-h-[42px] px-4 rounded-xl bg-zinc-200/80 dark:bg-white/10 text-xs font-bold flex items-center gap-2 transition active:scale-95"
                >
                  <Layers className="w-4 h-4" />
                  {t(lang, 'mergeDown')}
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleGroup(selectedLayer.id)}
                className="min-h-[42px] px-4 rounded-xl bg-zinc-200/80 dark:bg-white/10 text-xs font-bold transition active:scale-95"
              >
                {selectedLayer.groupId ? t(lang, 'ungroup') : t(lang, 'group')}
              </button>
            </div>
          )}
          </div>
        </div>
      </div>
    );
  };

  const renderTier2Strip = () => {
    const labelCls = 'text-[12px] font-medium mt-2 leading-tight whitespace-nowrap';

    // 1. TAB 1: TEXT
    if (activeTab === 'text') {
      if (isEmptyState) {
        return (
          <div className="w-full flex items-center justify-center">
            <button
              type="button"
              data-testid="dock-cta-add-text"
              onClick={onAddText}
              className="min-h-[48px] px-7 rounded-full bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-bold text-sm shadow-[0_0_20px_rgba(255,184,0,0.25)] flex items-center gap-2 whitespace-nowrap shrink-0 transition active:scale-95"
            >
              <Plus className="w-5 h-5" />
              <span>{lang === 'ar' ? 'اضغط لإضافة نص' : 'Tap to Add Text'}</span>
            </button>
          </div>
        );
      }

      return (
        <div className="flex items-center gap-2.5 overflow-x-auto scroll-smooth scrollbar-none no-scrollbar px-1">
          <button type="button" onClick={onAddText} className={quickAddChipClass}>
            <Plus className="w-6 h-6 shrink-0" strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'نص جديد' : 'New Text'}</span>
          </button>
          {dockDivider}
          <button type="button" onClick={() => toggleChip('t-edit')} className={chipBtnClass(activeChip === 't-edit')}>
            <Type className={chipIconClass(activeChip === 't-edit')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'تعديل' : 'Edit'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('t-font')} className={chipBtnClass(activeChip === 't-font')}>
            <ALargeSmall className={chipIconClass(activeChip === 't-font')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'الخط' : 'Font'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('t-size')} className={chipBtnClass(activeChip === 't-size')}>
            <Maximize2 className={chipIconClass(activeChip === 't-size')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'الحجم' : 'Size'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('t-fill')} className={chipBtnClass(activeChip === 't-fill')}>
            <Palette className={chipIconClass(activeChip === 't-fill')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'اللون' : 'Color'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('t-stroke')} className={chipBtnClass(activeChip === 't-stroke')}>
            <PenTool className={chipIconClass(activeChip === 't-stroke')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'خط محيط' : 'Stroke'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('t-shadow')} className={chipBtnClass(activeChip === 't-shadow')}>
            <Contrast className={chipIconClass(activeChip === 't-shadow')} strokeWidth={1.8} />
            <span className={labelCls}>{t(lang, 'shadow')}</span>
          </button>
          <button type="button" onClick={() => toggleChip('t-glow')} className={chipBtnClass(activeChip === 't-glow')}>
            <Sparkles className={chipIconClass(activeChip === 't-glow')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'التوهج' : 'Glow'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('t-curve')} className={chipBtnClass(activeChip === 't-curve')}>
            <Spline className={chipIconClass(activeChip === 't-curve')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'انحناء' : 'Curve'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('t-box')} className={chipBtnClass(activeChip === 't-box')}>
            <Highlighter className={chipIconClass(activeChip === 't-box')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'خلفية' : 'Box'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('t-spacing')} className={chipBtnClass(activeChip === 't-spacing')}>
            <MoveHorizontal className={chipIconClass(activeChip === 't-spacing')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'تباعد' : 'Spacing'}</span>
          </button>
          {dockDivider}
          <button type="button" onClick={() => toggleChip('s-blend')} className={chipBtnClass(activeChip === 's-blend')}>
            <Blend className={chipIconClass(activeChip === 's-blend')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'الشفافية' : 'Opacity'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('s-order')} className={chipBtnClass(activeChip === 's-order')}>
            <Layers className={chipIconClass(activeChip === 's-order')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'الترتيب' : 'Order'}</span>
          </button>
        </div>
      );
    }

    // 2. TAB 2: SHAPES & DRAW
    if (activeTab === 'shapes') {
      if (isEmptyState) {
        return (
          <div className="w-full flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              data-testid="dock-cta-add-shape"
              onClick={() => onAddShape('polygon')}
              className="min-h-[48px] px-6 rounded-full bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-bold text-xs sm:text-sm shadow-[0_0_20px_rgba(255,184,0,0.22)] flex items-center gap-2 whitespace-nowrap shrink-0 transition active:scale-95"
            >
              <Plus className="w-5 h-5" />
              <span>{lang === 'ar' ? 'إضافة شكل' : 'Add Shape'}</span>
            </button>
            <button
              type="button"
              data-testid="dock-cta-freehand"
              onClick={() => onSetToolMode('freehand')}
              className="min-h-[48px] px-6 rounded-full bg-white dark:bg-[#18181E] border border-[#FFB800]/65 text-zinc-900 dark:text-white font-bold text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-[#FFB800]/10 transition active:scale-95"
            >
              <Brush className="w-5 h-5 text-[#FFB800]" />
              <span>{lang === 'ar' ? '+ رسم حر / قلم' : '+ Freehand / Pen'}</span>
            </button>
          </div>
        );
      }

      return (
        <div className="flex items-center gap-2.5 overflow-x-auto scroll-smooth scrollbar-none no-scrollbar px-1">
          <button
            type="button"
            onClick={() => {
              onSetToolMode('select');
              onAddShape('polygon');
            }}
            className={quickAddChipClass}
          >
            <Plus className="w-6 h-6 shrink-0" strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'شكل' : 'Shape'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (isDrawingMode) {
                onSetToolMode('select');
                setActiveChip(null);
              } else {
                onSetToolMode('freehand');
              }
            }}
            className={isDrawingMode ? chipBtnClass(true) : secondaryAddChipClass}
          >
            <Brush className={chipIconClass(isDrawingMode)} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'رسم' : 'Draw'}</span>
          </button>

          {vec && vec.shapeKind !== 'svg' && !isDrawingMode && (
            <>
              {dockDivider}
              <button type="button" onClick={() => toggleChip('v-kind')} className={chipBtnClass(activeChip === 'v-kind')}>
                <Square className={chipIconClass(activeChip === 'v-kind')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'الشكل' : 'Shape'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('v-fill')} className={chipBtnClass(activeChip === 'v-fill')}>
                <PaintBucket className={chipIconClass(activeChip === 'v-fill')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'التعبئة' : 'Fill'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('v-gradient')} className={chipBtnClass(activeChip === 'v-gradient')}>
                <Palette className={chipIconClass(activeChip === 'v-gradient')} strokeWidth={1.8} />
                <span className={labelCls}>{t(lang, 'gradient')}</span>
              </button>
              <button type="button" onClick={() => toggleChip('v-stroke')} className={chipBtnClass(activeChip === 'v-stroke')}>
                <PenTool className={chipIconClass(activeChip === 'v-stroke')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'خط محيط' : 'Stroke'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('v-radius')} className={chipBtnClass(activeChip === 'v-radius')}>
                <CircleDashed className={chipIconClass(activeChip === 'v-radius')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'الزوايا' : 'Radius'}</span>
              </button>
              <button
                type="button"
                onClick={handleToggleNodeEdit}
                className={chipBtnClass(toolMode === 'node-edit')}
              >
                <Spline className={chipIconClass(toolMode === 'node-edit')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'العقد' : 'Nodes'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSetToolMode('pen')}
                className={chipBtnClass(false)}
              >
                <PenTool className={chipIconClass(false)} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'القلم' : 'Pen'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('v-boolean')} className={chipBtnClass(activeChip === 'v-boolean')}>
                <Combine className={chipIconClass(activeChip === 'v-boolean')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'دمج هندسي' : 'Boolean'}</span>
              </button>
              {dockDivider}
              <button type="button" onClick={() => toggleChip('s-blend')} className={chipBtnClass(activeChip === 's-blend')}>
                <Blend className={chipIconClass(activeChip === 's-blend')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'الشفافية' : 'Opacity'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('s-order')} className={chipBtnClass(activeChip === 's-order')}>
                <Layers className={chipIconClass(activeChip === 's-order')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'الترتيب' : 'Order'}</span>
              </button>
            </>
          )}
        </div>
      );
    }

    // 3. TAB 3: IMAGES & SVG
    if (activeTab === 'images') {
      if (isEmptyState) {
        return (
          <div className="w-full flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              data-testid="dock-cta-add-image"
              onClick={() => imgInputRef.current?.click()}
              className="min-h-[48px] px-6 rounded-full bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-bold text-xs sm:text-sm shadow-[0_0_20px_rgba(255,184,0,0.22)] flex items-center gap-2 whitespace-nowrap shrink-0 transition active:scale-95"
            >
              <Plus className="w-5 h-5" />
              <span>{lang === 'ar' ? 'إضافة صورة' : 'Add Image'}</span>
            </button>
            <button
              type="button"
              data-testid="dock-cta-add-svg"
              onClick={() => svgInputRef.current?.click()}
              className="min-h-[48px] px-6 rounded-full bg-white dark:bg-[#18181E] border border-[#FFB800]/65 text-zinc-900 dark:text-white font-bold text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-[#FFB800]/10 transition active:scale-95"
            >
              <FileCode2 className="w-5 h-5 text-[#FFB800]" />
              <span>{lang === 'ar' ? '+ إضافة SVG' : '+ Add SVG'}</span>
            </button>
          </div>
        );
      }

      const isSvg = selectedLayer?.type === 'vector' && vec?.shapeKind === 'svg';

      return (
        <div className="flex items-center gap-2.5 overflow-x-auto scroll-smooth scrollbar-none no-scrollbar px-1">
          <button type="button" onClick={() => imgInputRef.current?.click()} className={quickAddChipClass}>
            <Plus className="w-6 h-6 shrink-0" strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'صورة' : 'Image'}</span>
          </button>
          <button type="button" onClick={() => svgInputRef.current?.click()} className={secondaryAddChipClass}>
            <FileCode2 className="w-6 h-6 shrink-0 text-[#FFB800]" strokeWidth={1.8} />
            <span className={labelCls}>SVG</span>
          </button>
          {dockDivider}

          {isSvg ? (
            <>
              <button type="button" onClick={() => toggleChip('i-svg-color')} className={chipBtnClass(activeChip === 'i-svg-color')}>
                <Palette className={chipIconClass(activeChip === 'i-svg-color')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'تلوين' : 'Color'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('v-stroke')} className={chipBtnClass(activeChip === 'v-stroke')}>
                <PenTool className={chipIconClass(activeChip === 'v-stroke')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'خط محيط' : 'Stroke'}</span>
              </button>
              {selectedLayer && (
                <button
                  type="button"
                  onClick={() => onUpdateLayer(selectedLayer.id, { clipToBelow: !selectedLayer.clipToBelow }, true)}
                  className={chipBtnClass(!!selectedLayer.clipToBelow)}
                >
                  <Scissors className={chipIconClass(!!selectedLayer.clipToBelow)} strokeWidth={1.8} />
                  <span className={labelCls}>{lang === 'ar' ? 'قناع قص' : 'Clip'}</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" onClick={() => toggleChip('i-crop')} className={chipBtnClass(activeChip === 'i-crop')}>
                <Crop className={chipIconClass(activeChip === 'i-crop')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'القص' : 'Crop'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('i-magic')} className={chipBtnClass(activeChip === 'i-magic' || toolMode === 'magic-eraser')}>
                <Wand2 className={chipIconClass(activeChip === 'i-magic' || toolMode === 'magic-eraser')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'ممحاة ذكية' : 'Magic Erase'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('i-eraser')} className={chipBtnClass(activeChip === 'i-eraser' || toolMode === 'eraser' || toolMode === 'mask-brush')}>
                <Eraser className={chipIconClass(activeChip === 'i-eraser' || toolMode === 'eraser' || toolMode === 'mask-brush')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'ممحاة' : 'Eraser'}</span>
              </button>
              {selectedLayer && (
                <button
                  type="button"
                  onClick={() => onUpdateLayer(selectedLayer.id, { clipToBelow: !selectedLayer.clipToBelow }, true)}
                  className={chipBtnClass(!!selectedLayer.clipToBelow)}
                >
                  <Scissors className={chipIconClass(!!selectedLayer.clipToBelow)} strokeWidth={1.8} />
                  <span className={labelCls}>{lang === 'ar' ? 'قناع قص' : 'Clip'}</span>
                </button>
              )}
              <button type="button" onClick={() => toggleChip('i-adjust')} className={chipBtnClass(activeChip === 'i-adjust')}>
                <Sliders className={chipIconClass(activeChip === 'i-adjust')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'التعديلات' : 'Adjust'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('i-presets')} className={chipBtnClass(activeChip === 'i-presets')}>
                <Sparkles className={chipIconClass(activeChip === 'i-presets')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'الفلاتر' : 'Filters'}</span>
              </button>
              <button type="button" onClick={() => toggleChip('i-selective')} className={chipBtnClass(activeChip === 'i-selective')}>
                <Pipette className={chipIconClass(activeChip === 'i-selective')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'انتقائي' : 'Selective'}</span>
              </button>
              <button
                type="button"
                disabled={tracingBusy}
                onClick={handleTraceToVector}
                className={chipBtnClass(false)}
              >
                <Spline className={chipIconClass(false)} strokeWidth={1.8} />
                <span className={labelCls}>{tracingBusy ? '...' : (lang === 'ar' ? 'فيكتور' : 'Vectorize')}</span>
              </button>
              <button type="button" onClick={() => toggleChip('i-svg-color')} className={chipBtnClass(activeChip === 'i-svg-color')}>
                <Palette className={chipIconClass(activeChip === 'i-svg-color')} strokeWidth={1.8} />
                <span className={labelCls}>{lang === 'ar' ? 'تلوين' : 'Color SVG'}</span>
              </button>
            </>
          )}

          {dockDivider}
          <button type="button" onClick={() => toggleChip('s-blend')} className={chipBtnClass(activeChip === 's-blend')}>
            <Blend className={chipIconClass(activeChip === 's-blend')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'الشفافية' : 'Opacity'}</span>
          </button>
          <button type="button" onClick={() => toggleChip('s-order')} className={chipBtnClass(activeChip === 's-order')}>
            <Layers className={chipIconClass(activeChip === 's-order')} strokeWidth={1.8} />
            <span className={labelCls}>{lang === 'ar' ? 'الترتيب' : 'Order'}</span>
          </button>
        </div>
      );
    }

    // 4. TAB 4: CANVAS
    return (
      <div className="flex items-center gap-2.5 overflow-x-auto scroll-smooth scrollbar-none no-scrollbar px-1">
        <button type="button" onClick={() => toggleChip('c-size')} className={chipBtnClass(activeChip === 'c-size')}>
          <Maximize2 className={chipIconClass(activeChip === 'c-size')} strokeWidth={1.8} />
          <span className={labelCls}>{lang === 'ar' ? 'المقاس' : 'Size'}</span>
        </button>
        <button type="button" onClick={() => toggleChip('c-bg')} className={chipBtnClass(activeChip === 'c-bg')}>
          <Palette className={chipIconClass(activeChip === 'c-bg')} strokeWidth={1.8} />
          <span className={labelCls}>{lang === 'ar' ? 'الخلفية' : 'Background'}</span>
        </button>
        {dockDivider}
        <button type="button" onClick={() => toggleChip('c-grid')} className={chipBtnClass(activeChip === 'c-grid')}>
          <Grid className={chipIconClass(activeChip === 'c-grid')} strokeWidth={1.8} />
          <span className={labelCls}>{lang === 'ar' ? 'الشبكة' : 'Grid'}</span>
        </button>
        <button type="button" onClick={() => toggleChip('c-global')} className={chipBtnClass(activeChip === 'c-global')}>
          <SunMedium className={chipIconClass(activeChip === 'c-global')} strokeWidth={1.8} />
          <span className={labelCls}>{lang === 'ar' ? 'تعديل عام' : 'Global'}</span>
        </button>
      </div>
    );
  };

  return (
    <section
      aria-label="Context Tool Dock"
      className="tayf-studio-dock-wrapper shrink-0 z-30 select-none"
    >
      {/* Hidden File Pickers */}
      <input
        ref={imgInputRef}
        data-testid="layer-image-file-input"
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadImage(f);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={svgInputRef}
        type="file"
        accept=".svg,image/svg+xml"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadSvg(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Persistent Drawing Properties Bar (stays open across multiple strokes until Done is tapped) */}
      {renderPersistentDrawingBar()}

      {/* Expandable Taller Property Drawer (Right above Tier 2 when a tool tile is tapped) */}
      {renderParameterTray()}

      {/* TIER 2: HORIZONTAL SCROLLABLE TOOLS STRIP (PixelLab-style 90px Icon-Above-Label) */}
      <div
        data-testid="studio-dock-tier2"
        className="h-[90px] min-h-[88px] border-t border-black/10 dark:border-white/10 bg-[#F4F4F6] dark:bg-[#141418] px-3 sm:px-5 py-2.5 flex items-center"
      >
        <div
          key={`${activeTab}-${isEmptyState ? 'empty' : 'tools'}-${isDrawingMode ? 'draw' : 'std'}`}
          className="max-w-7xl mx-auto w-full tayf-dock-enter"
        >
          {renderTier2Strip()}
        </div>
      </div>

      {/* TIER 1: BOTTOM-MOST SPACIOUS CATEGORY NAVIGATION BAR */}
      <nav
        aria-label={lang === 'ar' ? 'أقسام أدوات الاستوديو' : 'Studio Tool Categories'}
        data-testid="studio-dock-tier1"
        className="border-t border-black/10 dark:border-white/10 bg-[#FFFFFF] dark:bg-[#09090B] pb-[max(10px,env(safe-area-inset-bottom))]"
      >
        <div className="max-w-7xl mx-auto flex items-stretch px-1.5 sm:px-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`dock-tab-${tab.id}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onChangeTab(tab.id)}
                className={`relative flex-1 min-h-[62px] py-2 px-1.5 rounded-xl flex flex-col items-center justify-center gap-1 transition whitespace-nowrap active:scale-95 ${
                  isActive
                    ? 'bg-[#FFB800]/10 text-[#9A6300] dark:text-[#FFB800]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[3px] rounded-full bg-[#FFB800]"
                  />
                )}
                <Icon className="w-6 h-6 shrink-0" />
                <span className="text-[11px] sm:text-xs font-bold leading-none mt-0.5 truncate max-w-full">
                  {lang === 'ar' ? tab.labelAr : tab.labelEn}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </section>
  );
};
