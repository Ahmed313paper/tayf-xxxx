import { Layer } from '../types/tayf';

export interface SnapGuide {
  axis: 'x' | 'y';
  position: number;
}

export interface SnapResult {
  x: number;
  y: number;
  guides: SnapGuide[];
}

export function snapScalarToGrid(value: number, gridStep: number, threshold = 8): number | null {
  if (!gridStep || gridStep <= 0) return null;
  const snapped = Math.round(value / gridStep) * gridStep;
  return Math.abs(value - snapped) <= threshold ? snapped : null;
}

export function computeSmartSnap(
  movingRect: { x: number; y: number; width: number; height: number },
  otherLayers: Layer[],
  canvasWidth: number,
  canvasHeight: number,
  slideCount = 1,
  threshold = 8,
  gridStep = 0,
): SnapResult {
  const slideW = canvasWidth / Math.max(1, slideCount);
  const candidateXs: number[] = [canvasWidth / 2];
  const candidateYs: number[] = [canvasHeight / 2];

  for (let s = 0; s < slideCount; s++) {
    candidateXs.push(s * slideW, s * slideW + slideW / 2, (s + 1) * slideW);
  }

  for (const layer of otherLayers) {
    if (!layer.visible) continue;
    candidateXs.push(layer.x, layer.x + layer.width / 2, layer.x + layer.width);
    candidateYs.push(layer.y, layer.y + layer.height / 2, layer.y + layer.height);
  }

  let bestX = movingRect.x;
  let bestDx = threshold + 1;
  let snapGuideX: number | null = null;

  const movingAnchorsX = [
    { offset: 0, val: movingRect.x },
    { offset: movingRect.width / 2, val: movingRect.x + movingRect.width / 2 },
    { offset: movingRect.width, val: movingRect.x + movingRect.width },
  ];

  for (const anchor of movingAnchorsX) {
    for (const target of candidateXs) {
      const dist = Math.abs(anchor.val - target);
      if (dist <= threshold && dist < bestDx) {
        bestDx = dist;
        bestX = target - anchor.offset;
        snapGuideX = target;
      }
    }
  }

  if (gridStep > 0) {
    const gridX = Math.round(movingRect.x / gridStep) * gridStep;
    const dist = Math.abs(movingRect.x - gridX);
    if (dist <= threshold && dist < bestDx) {
      bestDx = dist;
      bestX = gridX;
      snapGuideX = gridX;
    }
  }

  let bestY = movingRect.y;
  let bestDy = threshold + 1;
  let snapGuideY: number | null = null;

  const movingAnchorsY = [
    { offset: 0, val: movingRect.y },
    { offset: movingRect.height / 2, val: movingRect.y + movingRect.height / 2 },
    { offset: movingRect.height, val: movingRect.y + movingRect.height },
  ];

  for (const anchor of movingAnchorsY) {
    for (const target of candidateYs) {
      const dist = Math.abs(anchor.val - target);
      if (dist <= threshold && dist < bestDy) {
        bestDy = dist;
        bestY = target - anchor.offset;
        snapGuideY = target;
      }
    }
  }

  if (gridStep > 0) {
    const gridY = Math.round(movingRect.y / gridStep) * gridStep;
    const dist = Math.abs(movingRect.y - gridY);
    if (dist <= threshold && dist < bestDy) {
      bestDy = dist;
      bestY = gridY;
      snapGuideY = gridY;
    }
  }

  const guides: SnapGuide[] = [];
  if (snapGuideX !== null) guides.push({ axis: 'x', position: snapGuideX });
  if (snapGuideY !== null) guides.push({ axis: 'y', position: snapGuideY });

  return { x: Math.round(bestX), y: Math.round(bestY), guides };
}

export function computeSlideBounds(slideWidth: number, slideHeight: number, slideIndex: number) {
  return {
    x: slideIndex * slideWidth,
    y: 0,
    width: slideWidth,
    height: slideHeight,
  };
}

export function computeAspectCrop(
  naturalWidth: number,
  naturalHeight: number,
  aspectRatioStr: string,
): { x: number; y: number; w: number; h: number } {
  if (aspectRatioStr === 'Free' || !aspectRatioStr.includes(':')) {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const [rw, rh] = aspectRatioStr.split(':').map(Number);
  if (!rw || !rh) return { x: 0, y: 0, w: 1, h: 1 };

  const targetRatio = rw / rh;
  const imgRatio = naturalWidth / Math.max(1, naturalHeight);

  if (imgRatio > targetRatio) {
    const newW = targetRatio / imgRatio;
    return { x: (1 - newW) / 2, y: 0, w: newW, h: 1 };
  } else {
    const newH = imgRatio / targetRatio;
    return { x: 0, y: (1 - newH) / 2, w: 1, h: newH };
  }
}

export function applyArabicKashida(text: string, level: number): string {
  if (!level || level <= 0) return text;
  const tatweel = '\u0640'.repeat(Math.min(3, level));
  // Insert tatweel gently between Arabic connecting letters where appropriate
  const nonConnecting = new Set(['ا', 'أ', 'إ', 'آ', 'د', 'ذ', 'ر', 'ز', 'و', 'ؤ', 'ة', 'ى', 'ء']);
  const arabicLetterRe = /[\u0621-\u064A]/;
  const chars = Array.from(text);
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    out += c;
    const next = chars[i + 1];
    if (
      next &&
      arabicLetterRe.test(c) &&
      arabicLetterRe.test(next) &&
      !nonConnecting.has(c) &&
      i % 2 === 1
    ) {
      out += tatweel;
    }
  }
  return out;
}

export function computeArcCharacterPositions(
  text: string,
  curveAngle: number,
  radiusBase: number,
): Array<{ char: string; angleRad: number; xOffset: number; yOffset: number }> {
  const chars = Array.from(text);
  if (chars.length === 0 || Math.abs(curveAngle) < 1) {
    return chars.map((char, idx) => ({
      char,
      angleRad: 0,
      xOffset: (idx - (chars.length - 1) / 2) * 18,
      yOffset: 0,
    }));
  }
  const totalRad = (curveAngle * Math.PI) / 180;
  const radius = Math.max(80, radiusBase * (180 / Math.max(15, Math.abs(curveAngle))));
  const sign = curveAngle >= 0 ? 1 : -1;

  return chars.map((char, idx) => {
    const tNorm = chars.length === 1 ? 0 : idx / (chars.length - 1) - 0.5;
    const theta = tNorm * totalRad;
    return {
      char,
      angleRad: theta,
      xOffset: Math.sin(theta) * radius * sign,
      yOffset: (radius - Math.cos(theta) * radius) * sign,
    };
  });
}

export function clampViewportScale(scale: number, isCanvasLocked: boolean): number {
  const maxScale = isCanvasLocked ? 1 : 3.5;
  return Math.max(0.08, Math.min(maxScale, scale));
}

export function computeScreenFloatingBarPosition(
  layer: { x: number; y: number; width: number; height: number; rotation: number },
  view: { x: number; y: number; scale: number; rotation: number },
  fullCanvasW: number,
  fullCanvasH: number,
  viewportW: number,
  viewportH: number,
  options: { barWidth?: number; barHeight?: number; gap?: number; margin?: number } = {},
): { centerX: number; top: number } {
  const barWidth = options.barWidth ?? 172;
  const barHeight = options.barHeight ?? 42;
  const gap = options.gap ?? 12;
  const margin = options.margin ?? 10;

  const lx = layer.x + layer.width / 2;
  const ly = layer.y + layer.height / 2;
  const hw = layer.width / 2;
  const hh = layer.height / 2;
  const lRad = (layer.rotation * Math.PI) / 180;
  const lCos = Math.cos(lRad);
  const lSin = Math.sin(lRad);

  const vRad = (view.rotation * Math.PI) / 180;
  const vCos = Math.cos(vRad);
  const vSin = Math.sin(vRad);

  const localCorners = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;

  for (const [cx, cy] of localCorners) {
    const px = lx + cx * lCos - cy * lSin;
    const py = ly + cx * lSin + cy * lCos;
    const dx = px - fullCanvasW / 2;
    const dy = py - fullCanvasH / 2;
    const rx = dx * vCos - dy * vSin;
    const ry = dx * vSin + dy * vCos;
    const sx = viewportW / 2 + view.x + rx * view.scale;
    const sy = viewportH / 2 + view.y + ry * view.scale;
    if (sx < minX) minX = sx;
    if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy;
  }

  const rawCenterX = (minX + maxX) / 2;
  const minCenter = barWidth / 2 + margin;
  const maxCenter = Math.max(minCenter, viewportW - barWidth / 2 - margin);
  const centerX = Math.round(Math.max(minCenter, Math.min(maxCenter, rawCenterX)));

  const rawTop = minY - gap - barHeight;
  const maxTop = Math.max(margin, viewportH - barHeight - margin);
  const top = Math.round(Math.max(margin, Math.min(maxTop, rawTop)));

  return { centerX, top };
}

export interface RotationSnapResult {
  angle: number;
  displayAngle: number;
  snappedCardinal: number | null;
}

export function computeNormalizedSnapRotation(rawDeg: number, threshold = 3.5): RotationSnapResult {
  const norm = ((rawDeg % 360) + 360) % 360;
  if (360 - norm <= threshold) {
    return { angle: 0, displayAngle: 360, snappedCardinal: 360 };
  }
  const cardinals = [0, 90, 180, 270] as const;
  for (const target of cardinals) {
    if (Math.abs(norm - target) <= threshold) {
      return { angle: target, displayAngle: target, snappedCardinal: target };
    }
  }
  const rounded = Math.round(norm);
  return {
    angle: rounded === 360 ? 0 : rounded,
    displayAngle: rounded === 360 ? 360 : rounded,
    snappedCardinal: null,
  };
}

