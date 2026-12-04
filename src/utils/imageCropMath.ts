export type CropRotation = 0 | 90 | 180 | 270;

export type CropHandleId = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export type CropAspectId =
  | 'original'
  | 'free'
  | '1:1'
  | '4:5'
  | '16:9'
  | '9:16'
  | '4:3'
  | '3:4'
  | '3:2'
  | '2:3'
  | 'A4';

export interface NormalizedCropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface CropAspectPreset {
  id: CropAspectId;
  labelAr: string;
  labelEn: string;
  ratio: number | null; // null means dynamic (original or free)
}

export const CROP_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: 'original', labelAr: 'أصلي', labelEn: 'Original', ratio: null },
  { id: 'free', labelAr: 'حر', labelEn: 'Free', ratio: null },
  { id: '1:1', labelAr: '1:1', labelEn: '1:1', ratio: 1 },
  { id: '4:5', labelAr: '4:5', labelEn: '4:5', ratio: 4 / 5 },
  { id: '16:9', labelAr: '16:9', labelEn: '16:9', ratio: 16 / 9 },
  { id: '9:16', labelAr: '9:16', labelEn: '9:16', ratio: 9 / 16 },
  { id: '4:3', labelAr: '4:3', labelEn: '4:3', ratio: 4 / 3 },
  { id: '3:4', labelAr: '3:4', labelEn: '3:4', ratio: 3 / 4 },
  { id: '3:2', labelAr: '3:2', labelEn: '3:2', ratio: 3 / 2 },
  { id: '2:3', labelAr: '2:3', labelEn: '2:3', ratio: 2 / 3 },
  { id: 'A4', labelAr: 'A4', labelEn: 'A4', ratio: 1240 / 1754 },
];

export const MAX_OUTPUT_LONGEST_EDGE = 2048;

export function getOrientedDimensions(
  naturalWidth: number,
  naturalHeight: number,
  rotation: CropRotation,
): { width: number; height: number } {
  const nw = Math.max(1, Math.round(naturalWidth));
  const nh = Math.max(1, Math.round(naturalHeight));
  return rotation === 90 || rotation === 270
    ? { width: nh, height: nw }
    : { width: nw, height: nh };
}

export function capDimensionsToMaxEdge(
  width: number,
  height: number,
  maxEdge: number = MAX_OUTPUT_LONGEST_EDGE,
): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const longest = Math.max(w, h);
  if (longest <= maxEdge) {
    return { width: w, height: h };
  }
  if (w >= h) {
    return {
      width: maxEdge,
      height: Math.max(1, Math.round((h / w) * maxEdge)),
    };
  }
  return {
    width: Math.max(1, Math.round((w / h) * maxEdge)),
    height: maxEdge,
  };
}

export function computeCropOutputDimensions(
  rect: NormalizedCropRect,
  naturalWidth: number,
  naturalHeight: number,
  rotation: CropRotation,
  maxEdge: number = MAX_OUTPUT_LONGEST_EDGE,
): { rawWidth: number; rawHeight: number; width: number; height: number } {
  const oriented = getOrientedDimensions(naturalWidth, naturalHeight, rotation);
  const rawWidth = Math.max(1, Math.round(rect.w * oriented.width));
  const rawHeight = Math.max(1, Math.round(rect.h * oriented.height));
  const capped = capDimensionsToMaxEdge(rawWidth, rawHeight, maxEdge);
  return {
    rawWidth,
    rawHeight,
    width: capped.width,
    height: capped.height,
  };
}

export function computeCenteredCropForAspect(
  orientedWidth: number,
  orientedHeight: number,
  targetPixelAspect: number,
): NormalizedCropRect {
  const safeW = Math.max(1, orientedWidth);
  const safeH = Math.max(1, orientedHeight);
  const imageAspect = safeW / safeH;

  let normW = 1;
  let normH = 1;

  if (targetPixelAspect > imageAspect) {
    // Wider than image: fill full width, reduce height
    normW = 1;
    normH = Math.min(1, imageAspect / targetPixelAspect);
  } else {
    // Taller than image: fill full height, reduce width
    normH = 1;
    normW = Math.min(1, targetPixelAspect / imageAspect);
  }

  return {
    x: (1 - normW) / 2,
    y: (1 - normH) / 2,
    w: normW,
    h: normH,
  };
}

export function rotateCropRect(
  rect: NormalizedCropRect,
  delta: -90 | 90,
): NormalizedCropRect {
  if (delta === 90) {
    return {
      x: clamp01(1 - rect.y - rect.h),
      y: clamp01(rect.x),
      w: clamp01(rect.h),
      h: clamp01(rect.w),
    };
  }
  return {
    x: clamp01(rect.y),
    y: clamp01(1 - rect.x - rect.w),
    w: clamp01(rect.h),
    h: clamp01(rect.w),
  };
}

export function flipCropRect(
  rect: NormalizedCropRect,
  axis: 'h' | 'v',
): NormalizedCropRect {
  if (axis === 'h') {
    return { ...rect, x: clamp01(1 - rect.x - rect.w) };
  }
  return { ...rect, y: clamp01(1 - rect.y - rect.h) };
}

export function resizeCropRectByHandle(
  startRect: NormalizedCropRect,
  handle: CropHandleId,
  dxNorm: number,
  dyNorm: number,
  orientedWidth: number,
  orientedHeight: number,
  lockedPixelAspect: number | null,
): NormalizedCropRect {
  const safeW = Math.max(1, orientedWidth);
  const safeH = Math.max(1, orientedHeight);
  const minW = Math.min(0.25, Math.max(0.04, 28 / safeW));
  const minH = Math.min(0.25, Math.max(0.04, 28 / safeH));

  if (handle === 'move') {
    return {
      x: clampRange(startRect.x + dxNorm, 0, 1 - startRect.w),
      y: clampRange(startRect.y + dyNorm, 0, 1 - startRect.h),
      w: startRect.w,
      h: startRect.h,
    };
  }

  // Normalized ratio factor k = (w / h) = lockedPixelAspect * (safeH / safeW)
  const normRatio =
    lockedPixelAspect && lockedPixelAspect > 0
      ? lockedPixelAspect * (safeH / safeW)
      : null;

  if (!normRatio) {
    let left = startRect.x;
    let top = startRect.y;
    let right = startRect.x + startRect.w;
    let bottom = startRect.y + startRect.h;

    if (handle.includes('w')) {
      left = clampRange(startRect.x + dxNorm, 0, right - minW);
    }
    if (handle.includes('e')) {
      right = clampRange(startRect.x + startRect.w + dxNorm, left + minW, 1);
    }
    if (handle.includes('n')) {
      top = clampRange(startRect.y + dyNorm, 0, bottom - minH);
    }
    if (handle.includes('s')) {
      bottom = clampRange(startRect.y + startRect.h + dyNorm, top + minH, 1);
    }

    return {
      x: left,
      y: top,
      w: right - left,
      h: bottom - top,
    };
  }

  // Aspect-locked resize
  const anchorRight = startRect.x + startRect.w;
  const anchorBottom = startRect.y + startRect.h;
  const anchorLeft = startRect.x;
  const anchorTop = startRect.y;
  const centerX = startRect.x + startRect.w / 2;
  const centerY = startRect.y + startRect.h / 2;

  const effMinW = Math.max(minW, minH * normRatio);
  const effMinH = effMinW / normRatio;

  if (handle === 'nw' || handle === 'ne' || handle === 'sw' || handle === 'se') {
    const fixedX = handle.includes('w') ? anchorRight : anchorLeft;
    const fixedY = handle.includes('n') ? anchorBottom : anchorTop;

    const maxAvailW = handle.includes('w') ? fixedX : 1 - fixedX;
    const maxAvailH = handle.includes('n') ? fixedY : 1 - fixedY;
    const maxWFromH = maxAvailH * normRatio;
    const maxW = Math.max(effMinW, Math.min(maxAvailW, maxWFromH));

    const candW = handle.includes('w') ? startRect.w - dxNorm : startRect.w + dxNorm;
    const candH = handle.includes('n') ? startRect.h - dyNorm : startRect.h + dyNorm;

    const useX = Math.abs(dxNorm) * safeW >= Math.abs(dyNorm) * safeH;
    let nextW = useX ? candW : candH * normRatio;
    nextW = clampRange(nextW, Math.min(effMinW, maxW), maxW);
    const nextH = nextW / normRatio;

    const nextX = handle.includes('w') ? fixedX - nextW : fixedX;
    const nextY = handle.includes('n') ? fixedY - nextH : fixedY;

    return {
      x: clamp01(nextX),
      y: clamp01(nextY),
      w: nextW,
      h: nextH,
    };
  }

  if (handle === 'e' || handle === 'w') {
    const fixedX = handle === 'w' ? anchorRight : anchorLeft;
    const maxAvailW = handle === 'w' ? fixedX : 1 - fixedX;
    const maxAvailH = 2 * Math.min(centerY, 1 - centerY);
    const maxW = Math.max(effMinW, Math.min(maxAvailW, maxAvailH * normRatio));

    const candW = handle === 'w' ? startRect.w - dxNorm : startRect.w + dxNorm;
    const nextW = clampRange(candW, Math.min(effMinW, maxW), maxW);
    const nextH = nextW / normRatio;
    const nextX = handle === 'w' ? fixedX - nextW : fixedX;
    const nextY = clampRange(centerY - nextH / 2, 0, 1 - nextH);

    return { x: clamp01(nextX), y: nextY, w: nextW, h: nextH };
  }

  // 'n' or 's'
  const fixedY = handle === 'n' ? anchorBottom : anchorTop;
  const maxAvailH = handle === 'n' ? fixedY : 1 - fixedY;
  const maxAvailW = 2 * Math.min(centerX, 1 - centerX);
  const maxH = Math.max(effMinH, Math.min(maxAvailH, maxAvailW / normRatio));

  const candH = handle === 'n' ? startRect.h - dyNorm : startRect.h + dyNorm;
  const nextH = clampRange(candH, Math.min(effMinH, maxH), maxH);
  const nextW = nextH * normRatio;
  const nextY = handle === 'n' ? fixedY - nextH : fixedY;
  const nextX = clampRange(centerX - nextW / 2, 0, 1 - nextW);

  return { x: nextX, y: clamp01(nextY), w: nextW, h: nextH };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clampRange(v: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, v));
}
