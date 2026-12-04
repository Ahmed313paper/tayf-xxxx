import { ImageAdjustments, ImagePreset, SelectiveColorConfig } from '../types/tayf';

export function rgbToHue(r: number, g: number, b: number): number {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  if (delta === 0) return 0;
  let hue = 0;
  if (max === rn) hue = ((gn - bn) / delta) % 6;
  else if (max === gn) hue = (bn - rn) / delta + 2;
  else hue = (rn - gn) / delta + 4;
  hue *= 60;
  return hue < 0 ? hue + 360 : hue;
}

export function hueDistance(h1: number, h2: number): number {
  const d = Math.abs(h1 - h2) % 360;
  return d > 180 ? 360 - d : d;
}

export function getPresetModifiers(preset: ImagePreset): Partial<ImageAdjustments> {
  switch (preset) {
    case 'solar':
      return { contrast: 18, warmth: 24, saturation: 18, highlights: 12 };
    case 'cinema':
      return { contrast: 22, saturation: -14, shadows: -12, warmth: -10, vignette: 35 };
    case 'mono':
      return { saturation: -100, contrast: 20, clarity: 25 };
    case 'vivid':
      return { saturation: 38, contrast: 14, clarity: 20 };
    case 'warm':
      return { warmth: 35, brightness: 6, shadows: 14 };
    case 'matte':
      return { contrast: -14, shadows: 24, saturation: -12, grain: 22 };
    default:
      return {};
  }
}

export function applyPixelAdjustmentsAndSelectiveColor(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  adj: ImageAdjustments,
  selective: SelectiveColorConfig,
): void {
  const presetMod = getPresetModifiers(adj.preset);
  const brightness = (adj.brightness + (presetMod.brightness ?? 0)) * 1.4;
  const exposure = Math.pow(2, (adj.exposure + (presetMod.exposure ?? 0)) / 100);
  const contrastVal = adj.contrast + (presetMod.contrast ?? 0);
  const contrastFactor = (259 * (contrastVal + 255)) / (255 * (259 - contrastVal));
  const saturationFactor = 1 + (adj.saturation + (presetMod.saturation ?? 0)) / 100;
  const warmth = (adj.warmth + (presetMod.warmth ?? 0)) * 0.6;
  const shadowsAdj = (adj.shadows + (presetMod.shadows ?? 0)) * 0.5;
  const highlightsAdj = (adj.highlights + (presetMod.highlights ?? 0)) * 0.5;
  const grainAmount = (adj.grain + (presetMod.grain ?? 0)) * 0.55;
  const vignetteAmount = (adj.vignette + (presetMod.vignette ?? 0)) / 100;

  const cx = width / 2;
  const cy = height / 2;
  const maxDist = Math.hypot(cx, cy) || 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3];
      if (a === 0) continue;

      let r = data[idx] * exposure + brightness;
      let g = data[idx + 1] * exposure + brightness;
      let b = data[idx + 2] * exposure + brightness;

      // Warmth
      r += warmth;
      b -= warmth;

      // Highlights / Shadows
      const lum = (r + g + b) / 3;
      if (lum < 110 && shadowsAdj !== 0) {
        const w = (110 - lum) / 110;
        r += shadowsAdj * w;
        g += shadowsAdj * w;
        b += shadowsAdj * w;
      } else if (lum > 145 && highlightsAdj !== 0) {
        const w = (lum - 145) / 110;
        r += highlightsAdj * w;
        g += highlightsAdj * w;
        b += highlightsAdj * w;
      }

      // Contrast
      r = contrastFactor * (r - 128) + 128;
      g = contrastFactor * (g - 128) + 128;
      b = contrastFactor * (b - 128) + 128;

      // Saturation
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray + (r - gray) * Math.max(0, saturationFactor);
      g = gray + (g - gray) * Math.max(0, saturationFactor);
      b = gray + (b - gray) * Math.max(0, saturationFactor);

      // Selective Color Studio (keep targetHue colored, rest B&W)
      if (selective.enabled) {
        const cr = Math.max(0, Math.min(255, r));
        const cg = Math.max(0, Math.min(255, g));
        const cb = Math.max(0, Math.min(255, b));
        const pxHue = rgbToHue(cr, cg, cb);
        const maxC = Math.max(cr, cg, cb);
        const minC = Math.min(cr, cg, cb);
        const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
        const dist = hueDistance(pxHue, selective.targetHue);
        if (dist > selective.hueTolerance || sat < 0.14) {
          const bw = 0.299 * r + 0.587 * g + 0.114 * b;
          r = bw;
          g = bw;
          b = bw;
        }
      }

      // Film grain
      if (grainAmount > 0.5) {
        const noise = ((((x * 374761393 + y * 668265263) ^ 0x5bf03635) & 255) / 255 - 0.5) * grainAmount;
        r += noise;
        g += noise;
        b += noise;
      }

      // Vignette
      if (vignetteAmount > 0.01) {
        const distNorm = Math.hypot(x - cx, y - cy) / maxDist;
        const vig = 1 - Math.pow(distNorm, 2.1) * vignetteAmount * 0.85;
        r *= vig;
        g *= vig;
        b *= vig;
      }

      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
    }
  }
}

export function extractDominantPalette(data: Uint8ClampedArray, count = 5): string[] {
  const buckets = new Map<string, { r: number; g: number; b: number; weight: number }>();
  const step = Math.max(4, Math.floor(data.length / 4 / 1800) * 4);

  for (let i = 0; i < data.length; i += step) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    // Quantize into 24-level bins
    const qr = Math.round(r / 28) * 28;
    const qg = Math.round(g / 28) * 28;
    const qb = Math.round(b / 28) * 28;
    const key = `${qr},${qg},${qb}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.r += r;
      existing.g += g;
      existing.b += b;
      existing.weight += 1;
    } else {
      buckets.set(key, { r, g, b, weight: 1 });
    }
  }

  const sorted = Array.from(buckets.values())
    .sort((a, b) => b.weight - a.weight)
    .map((b) => ({
      r: Math.round(b.r / b.weight),
      g: Math.round(b.g / b.weight),
      b: Math.round(b.b / b.weight),
    }));

  // Pick distinct colors at least 42 Euclidean distance apart
  const picked: Array<{ r: number; g: number; b: number }> = [];
  for (const c of sorted) {
    const tooClose = picked.some(
      (p) => Math.hypot(p.r - c.r, p.g - c.g, p.b - c.b) < 44,
    );
    if (!tooClose) {
      picked.push(c);
      if (picked.length >= count) break;
    }
  }

  for (const c of sorted) {
    if (picked.length >= count) break;
    if (!picked.includes(c)) picked.push(c);
  }

  const toHex = (v: number) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0').toUpperCase();
  const hexes = picked.map((c) => `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`);
  while (hexes.length < count) {
    hexes.push('#FFB800');
  }
  return hexes.slice(0, count);
}

export async function applyMagicColorEraserToMask(
  sourceDataUrl: string,
  existingMaskDataUrl: string | undefined,
  normX: number,
  normY: number,
  tolerance = 42,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = Math.min(900, img.naturalWidth || 600);
      const h = Math.min(900, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w));

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = w;
      srcCanvas.height = h;
      const srcCtx = srcCanvas.getContext('2d')!;
      srcCtx.drawImage(img, 0, 0, w, h);
      const srcData = srcCtx.getImageData(0, 0, w, h).data;

      const px = Math.max(0, Math.min(w - 1, Math.round(normX * w)));
      const py = Math.max(0, Math.min(h - 1, Math.round(normY * h)));
      const sampleIdx = (py * w + px) * 4;
      const tr = srcData[sampleIdx];
      const tg = srcData[sampleIdx + 1];
      const tb = srcData[sampleIdx + 2];

      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = w;
      maskCanvas.height = h;
      const maskCtx = maskCanvas.getContext('2d')!;

      const finish = () => {
        const maskImgData = maskCtx.getImageData(0, 0, w, h);
        const mData = maskImgData.data;
        const maxTol = tolerance * 1.9;
        const softTol = tolerance * 1.25;

        for (let i = 0; i < w * h; i++) {
          const p = i * 4;
          const dist = Math.hypot(srcData[p] - tr, srcData[p + 1] - tg, srcData[p + 2] - tb);
          if (dist < softTol) {
            mData[p + 3] = 0;
          } else if (dist < maxTol) {
            const keepRatio = (dist - softTol) / Math.max(1, maxTol - softTol);
            mData[p + 3] = Math.round(mData[p + 3] * keepRatio);
          }
        }
        maskCtx.putImageData(maskImgData, 0, 0);
        resolve(maskCanvas.toDataURL('image/png'));
      };

      if (existingMaskDataUrl) {
        const maskImg = new Image();
        maskImg.onload = () => {
          maskCtx.drawImage(maskImg, 0, 0, w, h);
          finish();
        };
        maskImg.onerror = () => {
          maskCtx.fillStyle = '#ffffff';
          maskCtx.fillRect(0, 0, w, h);
          finish();
        };
        maskImg.src = existingMaskDataUrl;
      } else {
        maskCtx.fillStyle = '#ffffff';
        maskCtx.fillRect(0, 0, w, h);
        finish();
      }
    };
    img.onerror = () => reject(new Error('Failed to load image for magic eraser'));
    img.src = sourceDataUrl;
  });
}
