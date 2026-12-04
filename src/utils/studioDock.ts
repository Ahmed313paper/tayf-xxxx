import { nodesToSvgPath } from '../engine/vector/shapes';
import { BezierNode, GlobalAdjustments, Layer, StudioToolMode } from '../types/tayf';

export type StudioDockTab = 'text' | 'shapes' | 'images' | 'canvas';

export const DEFAULT_GLOBAL_ADJUSTMENTS: GlobalAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
};

export function buildGlobalArtboardCssFilter(adj?: GlobalAdjustments): string | undefined {
  if (!adj) return undefined;
  const parts: string[] = [];
  if (adj.brightness !== 0) parts.push(`brightness(${100 + adj.brightness}%)`);
  if (adj.contrast !== 0) parts.push(`contrast(${100 + adj.contrast}%)`);
  if (adj.saturation !== 0) parts.push(`saturate(${100 + adj.saturation}%)`);
  if (adj.warmth > 0) parts.push(`sepia(${Math.min(55, adj.warmth)}%)`);
  if (adj.warmth < 0) parts.push(`hue-rotate(${Math.round(adj.warmth * 0.6)}deg)`);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

export function resolveDockTabForLayer(layer: Layer | null | undefined): StudioDockTab | null {
  if (!layer) return null;
  if (layer.type === 'text') return 'text';
  if (layer.type === 'image') return 'images';
  if (layer.type === 'vector') {
    if (layer.vector?.shapeKind === 'svg') return 'images';
    return 'shapes';
  }
  return null;
}

export function isEmptyAddStateForTab(
  tab: StudioDockTab,
  selectedLayer: Layer | null | undefined,
  toolMode: StudioToolMode,
): boolean {
  if (tab === 'canvas') return false;
  if (tab === 'text') return selectedLayer?.type !== 'text';
  if (tab === 'shapes') {
    const hasShapeLayer =
      selectedLayer?.type === 'vector' && selectedLayer.vector?.shapeKind !== 'svg';
    const isDrawing = toolMode === 'pen' || toolMode === 'freehand';
    return !hasShapeLayer && !isDrawing;
  }
  if (tab === 'images') {
    const hasImageOrSvg =
      selectedLayer?.type === 'image' ||
      (selectedLayer?.type === 'vector' && selectedLayer.vector?.shapeKind === 'svg');
    return !hasImageOrSvg;
  }
  return false;
}

export function resolveToolModeOnTabChange(
  currentMode: StudioToolMode,
  nextTab: StudioDockTab,
): StudioToolMode {
  if (nextTab === 'shapes' && (currentMode === 'freehand' || currentMode === 'pen')) {
    return currentMode;
  }
  return 'select';
}

export function resolveToolModeOnLayerSelect(
  currentMode: StudioToolMode,
  layer: Layer | null | undefined,
): StudioToolMode {
  if (!layer) return 'select';
  if (layer.type === 'text') return 'select';
  if (layer.type === 'image') {
    if (
      currentMode === 'eraser' ||
      currentMode === 'mask-brush' ||
      currentMode === 'magic-eraser' ||
      currentMode === 'eyedropper' ||
      currentMode === 'crop'
    ) {
      return currentMode;
    }
    return 'select';
  }
  if (layer.type === 'vector') {
    if (layer.vector?.shapeKind === 'svg') return 'select';
    if (currentMode === 'node-edit' || currentMode === 'freehand' || currentMode === 'pen') {
      return currentMode;
    }
    return 'select';
  }
  return 'select';
}

export function computeCenteredLayerBox(
  projectWidth: number,
  projectHeight: number,
  slideIndex: number,
  boxWidth: number,
  boxHeight: number,
): { x: number; y: number; width: number; height: number } {
  const safeSlide = Math.max(0, slideIndex);
  const w = Math.max(16, Math.round(boxWidth));
  const h = Math.max(16, Math.round(boxHeight));
  return {
    x: Math.round(safeSlide * projectWidth + (projectWidth - w) / 2),
    y: Math.round((projectHeight - h) / 2),
    width: w,
    height: h,
  };
}

export function buildFreehandVectorStroke(
  rawPoints: Array<{ x: number; y: number }>,
  smoothing = 50,
): {
  x: number;
  y: number;
  width: number;
  height: number;
  nodes: BezierNode[];
  pathData: string;
} | null {
  if (rawPoints.length < 2) return null;

  const clampedSmooth = Math.max(0, Math.min(100, smoothing));
  const minDist = 3 + (clampedSmooth / 100) * 14;

  const sampled: Array<{ x: number; y: number }> = [rawPoints[0]];
  for (let i = 1; i < rawPoints.length - 1; i++) {
    const prev = sampled[sampled.length - 1];
    const curr = rawPoints[i];
    if (Math.hypot(curr.x - prev.x, curr.y - prev.y) >= minDist) {
      sampled.push(curr);
    }
  }
  const lastRaw = rawPoints[rawPoints.length - 1];
  const lastSampled = sampled[sampled.length - 1];
  if (Math.hypot(lastRaw.x - lastSampled.x, lastRaw.y - lastSampled.y) >= 1.5 || sampled.length === 1) {
    sampled.push(lastRaw);
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of sampled) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const rawW = maxX - minX;
  const rawH = maxY - minY;
  const padX = rawW < 12 ? (12 - rawW) / 2 : 0;
  const padY = rawH < 12 ? (12 - rawH) / 2 : 0;
  const boxX = Math.round((minX - padX) * 100) / 100;
  const boxY = Math.round((minY - padY) * 100) / 100;
  const width = Math.max(12, Math.round((rawW + padX * 2) * 100) / 100);
  const height = Math.max(12, Math.round((rawH + padY * 2) * 100) / 100);

  const tension = (clampedSmooth / 100) * 0.24;
  const localPts = sampled.map((p) => ({
    x: Math.round((p.x - boxX) * 100) / 100,
    y: Math.round((p.y - boxY) * 100) / 100,
  }));

  const nodes: BezierNode[] = localPts.map((pt, i) => {
    const prev = localPts[Math.max(0, i - 1)];
    const next = localPts[Math.min(localPts.length - 1, i + 1)];
    const vx = (next.x - prev.x) * tension;
    const vy = (next.y - prev.y) * tension;
    return {
      id: `fh_${i}`,
      x: pt.x,
      y: pt.y,
      inX: Math.round((pt.x - (i === 0 ? 0 : vx)) * 100) / 100,
      inY: Math.round((pt.y - (i === 0 ? 0 : vy)) * 100) / 100,
      outX: Math.round((pt.x + (i === localPts.length - 1 ? 0 : vx)) * 100) / 100,
      outY: Math.round((pt.y + (i === localPts.length - 1 ? 0 : vy)) * 100) / 100,
      smooth: tension > 0,
    };
  });

  return {
    x: boxX,
    y: boxY,
    width,
    height,
    nodes,
    pathData: nodesToSvgPath(nodes, false),
  };
}
