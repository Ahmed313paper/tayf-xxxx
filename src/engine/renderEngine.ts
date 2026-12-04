import { getSmartObject } from '../db/tayfDb';
import { BlendMode, Layer, TayfProject } from '../types/tayf';
import { applyArabicKashida, computeArcCharacterPositions } from '../utils/geometry';
import { buildGlobalArtboardCssFilter } from '../utils/studioDock';
import { applyPixelAdjustmentsAndSelectiveColor } from './imageEffects';
import { generateParametricPath } from './vector/shapes';

const imageCache = new Map<string, HTMLImageElement>();

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) return cached;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function mapBlendMode(mode: BlendMode): GlobalCompositeOperation {
  return mode === 'normal' ? 'source-over' : mode;
}

function createCanvasGradient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stops: Array<{ offset: number; color: string }>,
  angleDeg: number,
): CanvasGradient {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.hypot(w, h) / 2;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * r,
    cy - Math.sin(rad) * r,
    cx + Math.cos(rad) * r,
    cy + Math.sin(rad) * r,
  );
  const safeStops = stops.length >= 2 ? stops : [{ offset: 0, color: '#FFB800' }, { offset: 100, color: '#FFFFFF' }];
  safeStops.forEach((s) => {
    grad.addColorStop(Math.max(0, Math.min(1, s.offset / 100)), s.color);
  });
  return grad;
}

export async function drawLayerContentToContext(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  useFullResSmartObject = false,
): Promise<void> {
  if (layer.type === 'vector' && layer.vector) {
    const v = layer.vector;
    if (v.shapeKind === 'svg' && v.svgMarkup) {
      let markup = v.svgMarkup;
      if (v.fillType === 'solid' && v.fillColor) {
        markup = markup.replace(/<svg([^>]*)>/i, `<svg$1 fill="${v.fillColor}">`);
      }
      const url = `data:image/svg+xml;utf8,${encodeURIComponent(markup)}`;
      try {
        const svgImg = await loadImageElement(url);
        ctx.drawImage(svgImg, 0, 0, layer.width, layer.height);
      } catch {
        // ignore broken svg
      }
      return;
    }

    const d =
      v.pathData ||
      generateParametricPath(v.shapeKind, layer.width, layer.height, {
        cornerRadius: v.cornerRadius,
        sides: v.sides,
        innerRadiusRatio: v.innerRadiusRatio,
      });
    const path = new Path2D(d);
    const fillRule = v.shapeKind === 'frame' ? 'evenodd' : 'nonzero';

    if (v.fillType !== 'none') {
      if (v.fillType === 'gradient') {
        ctx.fillStyle = createCanvasGradient(ctx, layer.width, layer.height, v.gradientStops, v.gradientAngle);
      } else {
        ctx.fillStyle = v.fillColor;
      }
      ctx.fill(path, fillRule);
    }

    if (v.strokeWidth > 0) {
      ctx.strokeStyle = v.strokeColor;
      ctx.lineWidth = v.strokeWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke(path);
    }
    return;
  }

  if (layer.type === 'text' && layer.textStyle) {
    const st = layer.textStyle;
    const rawText = layer.text ?? '';
    const shapedText = applyArabicKashida(rawText, st.kashidaLevel);
    const lines = shapedText.split('\n');

    if (st.pillBgEnabled) {
      ctx.save();
      ctx.fillStyle = st.pillBgColor;
      const r = Math.min(st.pillBgRadius, layer.width / 2, layer.height / 2);
      ctx.beginPath();
      ctx.roundRect(0, 0, layer.width, layer.height, r);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize}px "${st.fontFamily}", "Cairo", sans-serif`;
    ctx.textBaseline = 'middle';

    if (st.outerGlowBlur > 0) {
      ctx.shadowColor = st.outerGlowColor;
      ctx.shadowBlur = st.outerGlowBlur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    } else if (st.shadowBlur > 0 || st.shadowOffsetX !== 0 || st.shadowOffsetY !== 0) {
      ctx.shadowColor = st.shadowColor;
      ctx.shadowBlur = st.shadowBlur;
      ctx.shadowOffsetX = st.shadowOffsetX;
      ctx.shadowOffsetY = st.shadowOffsetY;
    }

    let fillStyle: string | CanvasGradient | CanvasPattern = st.color;
    if (st.fillType === 'gradient') {
      fillStyle = createCanvasGradient(ctx, layer.width, layer.height, st.gradientStops, st.gradientAngle);
    } else if (st.fillType === 'image' && st.textureDataUrl) {
      try {
        const tex = await loadImageElement(st.textureDataUrl);
        const pat = ctx.createPattern(tex, 'repeat');
        if (pat) fillStyle = pat;
      } catch {
        // fallback solid color
      }
    }

    if (Math.abs(st.curveAngle) >= 2 && lines.length === 1) {
      const arcChars = computeArcCharacterPositions(shapedText, st.curveAngle, Math.max(120, layer.width * 0.45));
      const isRtl = /[\u0600-\u06FF]/.test(shapedText);
      const ordered = isRtl ? [...arcChars].reverse() : arcChars;
      const cx = layer.width / 2;
      const cy = layer.height / 2;
      for (const item of ordered) {
        ctx.save();
        ctx.translate(cx + item.xOffset, cy + item.yOffset);
        ctx.rotate(item.angleRad * (st.curveAngle >= 0 ? 1 : -1));
        ctx.textAlign = 'center';
        if (st.strokeWidth > 0) {
          ctx.lineWidth = st.strokeWidth * 2;
          ctx.strokeStyle = st.strokeColor;
          ctx.lineJoin = 'round';
          ctx.strokeText(item.char, 0, 0);
        }
        ctx.fillStyle = fillStyle;
        ctx.fillText(item.char, 0, 0);
        ctx.restore();
      }
    } else {
      ctx.textAlign = st.align;
      const lineStep = st.fontSize * st.lineHeight;
      const startY = layer.height / 2 - ((lines.length - 1) * lineStep) / 2;
      const anchorX =
        st.align === 'left' ? 24 : st.align === 'right' ? layer.width - 24 : layer.width / 2;

      lines.forEach((line, idx) => {
        const y = startY + idx * lineStep;
        if (st.strokeWidth > 0) {
          ctx.lineWidth = st.strokeWidth * 2;
          ctx.strokeStyle = st.strokeColor;
          ctx.lineJoin = 'round';
          ctx.strokeText(line, anchorX, y);
        }
        ctx.fillStyle = fillStyle;
        ctx.fillText(line, anchorX, y);
      });
    }

    // Inner shadow subtle pass
    if (st.innerShadowBlur > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.shadowColor = st.innerShadowColor;
      ctx.shadowBlur = st.innerShadowBlur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2;
      ctx.strokeStyle = st.innerShadowColor;
      ctx.lineWidth = 2;
      ctx.textAlign = st.align;
      const anchorX =
        st.align === 'left' ? 24 : st.align === 'right' ? layer.width - 24 : layer.width / 2;
      const lineStep = st.fontSize * st.lineHeight;
      const startY = layer.height / 2 - ((lines.length - 1) * lineStep) / 2;
      lines.forEach((line, idx) => {
        ctx.strokeText(line, anchorX, startY + idx * lineStep);
      });
      ctx.restore();
    }

    ctx.restore();
    return;
  }

  if (layer.type === 'image' && layer.image) {
    let src = layer.image.dataUrl;
    if (useFullResSmartObject && layer.image.assetId) {
      try {
        const smart = await getSmartObject(layer.image.assetId);
        if (smart?.dataUrl) src = smart.dataUrl;
      } catch {
        // fallback to embedded preview
      }
    }

    try {
      const img = await loadImageElement(src);
      const iw = img.naturalWidth || layer.image.naturalWidth || 400;
      const ih = img.naturalHeight || layer.image.naturalHeight || 400;
      const crop = layer.image.crop || { x: 0, y: 0, w: 1, h: 1 };
      const sx = crop.x * iw;
      const sy = crop.y * ih;
      const sw = Math.max(1, crop.w * iw);
      const sh = Math.max(1, crop.h * ih);

      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.round(layer.width));
      off.height = Math.max(1, Math.round(layer.height));
      const octx = off.getContext('2d')!;

      if (layer.image.adjustments.blur > 0) {
        octx.filter = `blur(${layer.image.adjustments.blur}px)`;
      }
      octx.drawImage(img, sx, sy, sw, sh, 0, 0, off.width, off.height);
      octx.filter = 'none';

      const adj = layer.image.adjustments;
      const sel = layer.image.selectiveColor;
      const needsPixelPass =
        adj.preset !== 'none' ||
        adj.brightness !== 0 ||
        adj.contrast !== 0 ||
        adj.exposure !== 0 ||
        adj.highlights !== 0 ||
        adj.shadows !== 0 ||
        adj.saturation !== 0 ||
        adj.warmth !== 0 ||
        adj.grain > 0 ||
        adj.vignette > 0 ||
        sel.enabled;

      if (needsPixelPass) {
        const imgData = octx.getImageData(0, 0, off.width, off.height);
        applyPixelAdjustmentsAndSelectiveColor(imgData.data, off.width, off.height, adj, sel);
        octx.putImageData(imgData, 0, 0);
      }

      if (layer.image.maskDataUrl) {
        try {
          const maskImg = await loadImageElement(layer.image.maskDataUrl);
          octx.globalCompositeOperation = 'destination-in';
          octx.drawImage(maskImg, 0, 0, off.width, off.height);
          octx.globalCompositeOperation = 'source-over';
        } catch {
          // ignore invalid mask
        }
      }

      ctx.drawImage(off, 0, 0, layer.width, layer.height);
    } catch {
      // ignore missing image
    }
  }
}

export async function renderProjectToCanvas(
  project: TayfProject,
  options: {
    transparentBg?: boolean;
    scale?: number;
    slideIndex?: number; // if specified, renders only that slide
    useFullResSmartObject?: boolean;
  } = {},
): Promise<HTMLCanvasElement> {
  const scale = options.scale ?? 1;
  const slideW = project.width;
  const slideH = project.height;
  const totalW = options.slideIndex !== undefined ? slideW : slideW * Math.max(1, project.slideCount);
  const offsetX = options.slideIndex !== undefined ? -options.slideIndex * slideW : 0;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(totalW * scale));
  canvas.height = Math.max(1, Math.round(slideH * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(offsetX, 0);

  const globalCssFilter = buildGlobalArtboardCssFilter(project.globalAdjustments);
  if (globalCssFilter) {
    ctx.filter = globalCssFilter;
  }

  // Background
  if (!options.transparentBg && project.background.type !== 'transparent') {
    const fullW = slideW * Math.max(1, project.slideCount);
    if (project.background.type === 'image' && project.background.imageDataUrl) {
      try {
        const bgImg = await loadImageElement(project.background.imageDataUrl);
        const scaleBg = Math.max(fullW / Math.max(1, bgImg.naturalWidth), slideH / Math.max(1, bgImg.naturalHeight));
        const dw = bgImg.naturalWidth * scaleBg;
        const dh = bgImg.naturalHeight * scaleBg;
        ctx.drawImage(bgImg, (fullW - dw) / 2, (slideH - dh) / 2, dw, dh);
      } catch {
        ctx.fillStyle = project.background.color || '#09090B';
        ctx.fillRect(0, 0, fullW, slideH);
      }
    } else {
      if (project.background.type === 'gradient' && project.background.gradientTo) {
        ctx.fillStyle = createCanvasGradient(
          ctx,
          fullW,
          slideH,
          [
            { offset: 0, color: project.background.color },
            { offset: 100, color: project.background.gradientTo },
          ],
          project.background.gradientAngle ?? 135,
        );
      } else {
        ctx.fillStyle = project.background.color;
      }
      ctx.fillRect(0, 0, fullW, slideH);
    }
  }

  const visibleLayers = project.layers.filter((l) => l.visible && l.type !== 'group');

  for (let i = 0; i < visibleLayers.length; i++) {
    const layer = visibleLayers[i];
    // Handle clipping mask: if next layer clips to this base layer, composite together offscreen
    const clippedChildren: Layer[] = [];
    let j = i + 1;
    while (j < visibleLayers.length && visibleLayers[j].clipToBelow) {
      clippedChildren.push(visibleLayers[j]);
      j++;
    }

    if (clippedChildren.length > 0) {
      const fullW = slideW * Math.max(1, project.slideCount);
      const groupCanvas = document.createElement('canvas');
      groupCanvas.width = Math.max(1, Math.round(fullW));
      groupCanvas.height = Math.max(1, Math.round(slideH));
      const gctx = groupCanvas.getContext('2d')!;

      // Draw base layer
      gctx.save();
      gctx.globalAlpha = layer.opacity / 100;
      gctx.translate(layer.x + layer.width / 2, layer.y + layer.height / 2);
      gctx.rotate((layer.rotation * Math.PI) / 180);
      gctx.translate(-layer.width / 2, -layer.height / 2);
      await drawLayerContentToContext(gctx, layer, options.useFullResSmartObject);
      gctx.restore();

      // Draw clipped children using source-atop
      for (const child of clippedChildren) {
        gctx.save();
        gctx.globalCompositeOperation = 'source-atop';
        gctx.globalAlpha = child.opacity / 100;
        gctx.translate(child.x + child.width / 2, child.y + child.height / 2);
        gctx.rotate((child.rotation * Math.PI) / 180);
        gctx.translate(-child.width / 2, -child.height / 2);
        await drawLayerContentToContext(gctx, child, options.useFullResSmartObject);
        gctx.restore();
      }

      ctx.save();
      ctx.globalCompositeOperation = mapBlendMode(layer.blendMode);
      ctx.drawImage(groupCanvas, 0, 0);
      ctx.restore();

      i = j - 1;
    } else {
      ctx.save();
      ctx.globalAlpha = layer.opacity / 100;
      ctx.globalCompositeOperation = mapBlendMode(layer.blendMode);
      ctx.translate(layer.x + layer.width / 2, layer.y + layer.height / 2);
      ctx.rotate((layer.rotation * Math.PI) / 180);
      ctx.translate(-layer.width / 2, -layer.height / 2);
      await drawLayerContentToContext(ctx, layer, options.useFullResSmartObject);
      ctx.restore();
    }
  }

  return canvas;
}

export async function generateProjectThumbnail(project: TayfProject): Promise<string> {
  const targetW = 400;
  const fullW = project.width * Math.max(1, project.slideCount);
  const scale = Math.min(0.45, targetW / Math.max(1, fullW));
  const canvas = await renderProjectToCanvas(project, { scale, useFullResSmartObject: false });
  return canvas.toDataURL('image/png');
}

export async function renderSingleTextLayerPng(layer: Layer): Promise<string> {
  const pad = 40;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, Math.round(layer.width + pad * 2));
  canvas.height = Math.max(64, Math.round(layer.height + pad * 2));
  const ctx = canvas.getContext('2d')!;
  ctx.translate(pad, pad);
  await drawLayerContentToContext(ctx, layer, false);
  return canvas.toDataURL('image/png');
}
