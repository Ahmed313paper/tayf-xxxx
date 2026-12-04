import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  Maximize,
  RotateCcw,
  RotateCw,
  Unlock,
  X,
} from 'lucide-react';
import { useBackDismiss } from '../hooks/useAndroidBackGuard';
import { Language } from '../types/tayf';
import {
  computeCenteredCropForAspect,
  computeCropOutputDimensions,
  CROP_ASPECT_PRESETS,
  CropAspectId,
  CropHandleId,
  CropRotation,
  flipCropRect,
  getOrientedDimensions,
  NormalizedCropRect,
  resizeCropRectByHandle,
  rotateCropRect,
} from '../utils/imageCropMath';

export interface CropStudioInput {
  mode: 'background' | 'layer';
  fileName: string;
  mimeType: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
}

export interface CropStudioConfirmResult {
  mode: 'background' | 'layer';
  fileName: string;
  mimeType: string;
  dataUrl: string;
  width: number;
  height: number;
}

interface ImageCropStudioModalProps {
  input: CropStudioInput | null;
  lang: Language;
  onCancel: () => void;
  onConfirm: (result: CropStudioConfirmResult) => void;
}

const FULL_CROP_RECT: NormalizedCropRect = { x: 0, y: 0, w: 1, h: 1 };

export const ImageCropStudioModal: React.FC<ImageCropStudioModalProps> = ({
  input,
  lang,
  onCancel,
  onConfirm,
}) => {
  const open = input !== null;
  useBackDismiss(open, onCancel, 105, 'image-crop-studio');

  const stageRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);

  const [stageBounds, setStageBounds] = useState<{ w: number; h: number }>({ w: 360, h: 360 });
  const [imageReady, setImageReady] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [cropRect, setCropRect] = useState<NormalizedCropRect>(FULL_CROP_RECT);
  const [aspectId, setAspectId] = useState<CropAspectId>('original');
  const [rotation, setRotation] = useState<CropRotation>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [aspectLocked, setAspectLocked] = useState(false);

  // Reset crop state to 100% Original whenever a new image is opened
  useEffect(() => {
    if (!input) {
      loadedImageRef.current = null;
      setImageReady(false);
      return;
    }
    setCropRect(FULL_CROP_RECT);
    setAspectId('original');
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setAspectLocked(false);
    setConfirming(false);
    setImageReady(false);

    const img = new Image();
    img.onload = () => {
      loadedImageRef.current = img;
      setImageReady(true);
    };
    img.src = input.dataUrl;
  }, [input]);

  // Measure available stage area for accurate box fitting
  useEffect(() => {
    if (!open || !stageRef.current) return;
    const el = stageRef.current;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBounds({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  const oriented = useMemo(() => {
    if (!input) return { width: 1, height: 1 };
    return getOrientedDimensions(input.naturalWidth, input.naturalHeight, rotation);
  }, [input, rotation]);

  const outputDims = useMemo(() => {
    if (!input) return { rawWidth: 1, rawHeight: 1, width: 1, height: 1 };
    return computeCropOutputDimensions(cropRect, input.naturalWidth, input.naturalHeight, rotation);
  }, [cropRect, input, rotation]);

  const displayBox = useMemo(() => {
    const pad = 28;
    const availW = Math.max(120, stageBounds.w - pad);
    const availH = Math.max(120, stageBounds.h - pad);
    const scale = Math.min(availW / Math.max(1, oriented.width), availH / Math.max(1, oriented.height));
    return {
      width: Math.max(80, Math.floor(oriented.width * scale)),
      height: Math.max(80, Math.floor(oriented.height * scale)),
    };
  }, [oriented.height, oriented.width, stageBounds.h, stageBounds.w]);

  // Draw oriented image into preview canvas whenever transforms or display box update
  useEffect(() => {
    if (!open || !imageReady || !input || !loadedImageRef.current || !previewCanvasRef.current) return;
    const canvas = previewCanvasRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(displayBox.width * dpr));
    const targetH = Math.max(1, Math.round(displayBox.height * dpr));
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const img = loadedImageRef.current;
    const nw = img.naturalWidth || input.naturalWidth;
    const nh = img.naturalHeight || input.naturalHeight;
    const scaleX = targetW / oriented.width;
    const scaleY = targetH / oriented.height;

    ctx.save();
    ctx.scale(scaleX, scaleY);
    ctx.translate(oriented.width / 2, oriented.height / 2);
    if (flipH) ctx.scale(-1, 1);
    if (flipV) ctx.scale(1, -1);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(img, -nw / 2, -nh / 2, nw, nh);
    ctx.restore();
  }, [displayBox.height, displayBox.width, flipH, flipV, imageReady, input, open, oriented.height, oriented.width, rotation]);

  // Locked pixel aspect ratio used during handle drags
  const activeLockedPixelAspect = useMemo(() => {
    if (!aspectLocked) return null;
    if (aspectId === 'original') {
      return oriented.width / Math.max(1, oriented.height);
    }
    const preset = CROP_ASPECT_PRESETS.find((p) => p.id === aspectId);
    if (preset?.ratio) return preset.ratio;
    return (cropRect.w * oriented.width) / Math.max(1, cropRect.h * oriented.height);
  }, [aspectId, aspectLocked, cropRect.h, cropRect.w, oriented.height, oriented.width]);

  // Dragging handles / crop box
  const dragStateRef = useRef<{
    handle: CropHandleId;
    startX: number;
    startY: number;
    startRect: NormalizedCropRect;
  } | null>(null);

  const handleDragStart = (handle: CropHandleId, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragStateRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startRect: cropRect,
    };

    const onMove = (ev: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const dxNorm = (ev.clientX - ds.startX) / Math.max(1, displayBox.width);
      const dyNorm = (ev.clientY - ds.startY) / Math.max(1, displayBox.height);
      const next = resizeCropRectByHandle(
        ds.startRect,
        ds.handle,
        dxNorm,
        dyNorm,
        oriented.width,
        oriented.height,
        activeLockedPixelAspect,
      );
      setCropRect(next);
    };

    const onUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleSelectAspect = (id: CropAspectId) => {
    setAspectId(id);
    if (id === 'original') {
      setCropRect(FULL_CROP_RECT);
      setAspectLocked(false);
      return;
    }
    if (id === 'free') {
      setAspectLocked(false);
      return;
    }
    const preset = CROP_ASPECT_PRESETS.find((p) => p.id === id);
    if (preset?.ratio) {
      setCropRect(computeCenteredCropForAspect(oriented.width, oriented.height, preset.ratio));
      setAspectLocked(true);
    }
  };

  const handleRotate = (delta: -90 | 90) => {
    const nextRot = (((rotation + delta + 360) % 360) as CropRotation);
    setRotation(nextRot);
    setCropRect((prev) => rotateCropRect(prev, delta));
  };

  const handleFlip = (axis: 'h' | 'v') => {
    if (axis === 'h') setFlipH((v) => !v);
    else setFlipV((v) => !v);
    setCropRect((prev) => flipCropRect(prev, axis));
  };

  const handleResetCrop = () => {
    setCropRect(FULL_CROP_RECT);
    setAspectId('original');
    setRotation(0);
    setFlipH(false);
    setFlipV(false);
    setAspectLocked(false);
  };

  const handleConfirm = () => {
    if (!input || confirming) return;
    const img = loadedImageRef.current;
    if (!img) return;

    setConfirming(true);
    try {
      const { width: outW, height: outH } = outputDims;
      const offscreen = document.createElement('canvas');
      offscreen.width = outW;
      offscreen.height = outH;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const nw = img.naturalWidth || input.naturalWidth;
      const nh = img.naturalHeight || input.naturalHeight;
      const sx = cropRect.x * oriented.width;
      const sy = cropRect.y * oriented.height;
      const sw = Math.max(1, cropRect.w * oriented.width);
      const sh = Math.max(1, cropRect.h * oriented.height);

      ctx.save();
      ctx.scale(outW / sw, outH / sh);
      ctx.translate(-sx, -sy);
      ctx.translate(oriented.width / 2, oriented.height / 2);
      if (flipH) ctx.scale(-1, 1);
      if (flipV) ctx.scale(1, -1);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -nw / 2, -nh / 2, nw, nh);
      ctx.restore();

      const useJpeg = input.mimeType === 'image/jpeg';
      const outMime = useJpeg ? 'image/jpeg' : 'image/png';
      const outDataUrl = useJpeg
        ? offscreen.toDataURL('image/jpeg', 0.92)
        : offscreen.toDataURL('image/png');

      onConfirm({
        mode: input.mode,
        fileName: input.fileName,
        mimeType: outMime,
        dataUrl: outDataUrl,
        width: outW,
        height: outH,
      });
    } finally {
      setConfirming(false);
    }
  };

  if (!input) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'استوديو القص والضبط' : 'Image Crop Studio'}
      data-testid="image-crop-studio-modal"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[130] bg-[#050507] text-zinc-100 flex flex-col select-none"
    >
      {/* A. Top Status Header */}
      <header className="tayf-app-header shrink-0 border-b border-white/[0.08] bg-[#09090B]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto w-full min-h-[52px] flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-zinc-400 truncate hidden sm:inline">
            {lang === 'ar' ? 'استوديو القص والضبط' : 'Crop & Adjust Studio'}
          </span>

          <div
            data-testid="crop-dimensions-pill"
            dir="ltr"
            className="mx-auto px-4 py-1.5 rounded-full bg-[#141418] border border-[#FFB800]/40 text-[#FFB800] font-mono tabular-nums text-xs sm:text-sm font-bold tracking-tight shadow-sm"
          >
            {outputDims.width} × {outputDims.height} px
          </div>

          <span className="text-[11px] font-semibold text-zinc-400 truncate hidden sm:inline">
            {input.mode === 'background'
              ? lang === 'ar'
                ? 'خلفية اللوحة'
                : 'Canvas Background'
              : lang === 'ar'
                ? 'طبقة صورة'
                : 'Image Layer'}
          </span>
        </div>
      </header>

      {/* B. Interactive Crop Stage */}
      <div
        ref={stageRef}
        className="flex-1 min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-hidden"
      >
        <div
          data-testid="crop-stage-box"
          style={{ width: displayBox.width, height: displayBox.height }}
          className="relative overflow-hidden rounded-sm bg-black/60 shadow-2xl touch-none"
        >
          <canvas
            ref={previewCanvasRef}
            className="w-full h-full block pointer-events-none"
          />

          {/* Active Crop Frame + Outer Scrim */}
          <div
            data-testid="crop-frame"
            onPointerDown={(e) => handleDragStart('move', e)}
            style={{
              left: `${cropRect.x * 100}%`,
              top: `${cropRect.y * 100}%`,
              width: `${cropRect.w * 100}%`,
              height: `${cropRect.h * 100}%`,
              boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.66)',
            }}
            className="absolute border-2 border-[#FFB800] cursor-move touch-none"
          >
            {/* Rule-of-Thirds 3x3 Grid */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/35" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/35" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/35" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/35" />
            </div>

            {/* 8 Touch-Friendly Drag Handles */}
            {/* Corners */}
            <div
              role="slider"
              aria-label="Resize top-left"
              aria-valuenow={Math.round(cropRect.w * 100)}
              onPointerDown={(e) => handleDragStart('nw', e)}
              className="absolute top-0 left-0 -translate-x-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center cursor-nwse-resize touch-none"
            >
              <span className="w-4 h-4 rounded-sm bg-[#FFB800] border-2 border-[#050507] shadow" />
            </div>
            <div
              role="slider"
              aria-label="Resize top-right"
              aria-valuenow={Math.round(cropRect.w * 100)}
              onPointerDown={(e) => handleDragStart('ne', e)}
              className="absolute top-0 right-0 translate-x-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center cursor-nesw-resize touch-none"
            >
              <span className="w-4 h-4 rounded-sm bg-[#FFB800] border-2 border-[#050507] shadow" />
            </div>
            <div
              role="slider"
              aria-label="Resize bottom-left"
              aria-valuenow={Math.round(cropRect.w * 100)}
              onPointerDown={(e) => handleDragStart('sw', e)}
              className="absolute bottom-0 left-0 -translate-x-1/2 translate-y-1/2 w-10 h-10 flex items-center justify-center cursor-nesw-resize touch-none"
            >
              <span className="w-4 h-4 rounded-sm bg-[#FFB800] border-2 border-[#050507] shadow" />
            </div>
            <div
              role="slider"
              aria-label="Resize bottom-right"
              aria-valuenow={Math.round(cropRect.w * 100)}
              onPointerDown={(e) => handleDragStart('se', e)}
              className="absolute bottom-0 right-0 translate-x-1/2 translate-y-1/2 w-10 h-10 flex items-center justify-center cursor-nwse-resize touch-none"
            >
              <span className="w-4 h-4 rounded-sm bg-[#FFB800] border-2 border-[#050507] shadow" />
            </div>

            {/* Side Midpoints */}
            <div
              role="slider"
              aria-label="Resize top edge"
              aria-valuenow={Math.round(cropRect.h * 100)}
              onPointerDown={(e) => handleDragStart('n', e)}
              className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-8 flex items-center justify-center cursor-ns-resize touch-none"
            >
              <span className="w-6 h-1.5 rounded-full bg-white border border-black/40 shadow" />
            </div>
            <div
              role="slider"
              aria-label="Resize bottom edge"
              aria-valuenow={Math.round(cropRect.h * 100)}
              onPointerDown={(e) => handleDragStart('s', e)}
              className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 w-10 h-8 flex items-center justify-center cursor-ns-resize touch-none"
            >
              <span className="w-6 h-1.5 rounded-full bg-white border border-black/40 shadow" />
            </div>
            <div
              role="slider"
              aria-label="Resize left edge"
              aria-valuenow={Math.round(cropRect.w * 100)}
              onPointerDown={(e) => handleDragStart('w', e)}
              className="absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-10 flex items-center justify-center cursor-ew-resize touch-none"
            >
              <span className="w-1.5 h-6 rounded-full bg-white border border-black/40 shadow" />
            </div>
            <div
              role="slider"
              aria-label="Resize right edge"
              aria-valuenow={Math.round(cropRect.w * 100)}
              onPointerDown={(e) => handleDragStart('e', e)}
              className="absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 w-8 h-10 flex items-center justify-center cursor-ew-resize touch-none"
            >
              <span className="w-1.5 h-6 rounded-full bg-white border border-black/40 shadow" />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Controls Dock */}
      <footer className="shrink-0 bg-[#09090B] border-t border-white/[0.08] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-4xl mx-auto w-full px-3 sm:px-5 pt-3 space-y-3">
          {/* C. Aspect Ratio Strip */}
          <div
            data-testid="crop-aspect-strip"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
          >
            {CROP_ASPECT_PRESETS.map((preset) => {
              const isActive = aspectId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`crop-ratio-${preset.id}`}
                  onClick={() => handleSelectAspect(preset.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs whitespace-nowrap shrink-0 transition active:scale-95 ${
                    isActive
                      ? 'bg-[#FFB800] text-black font-bold'
                      : 'bg-[#141418] text-zinc-300 border border-white/[0.08] hover:border-[#FFB800]/45 font-semibold'
                  }`}
                >
                  {lang === 'ar' ? preset.labelAr : preset.labelEn}
                </button>
              );
            })}
          </div>

          {/* D. Transform & Geometry Toolbar */}
          <div className="grid grid-cols-6 gap-2">
            <button
              type="button"
              onClick={() => handleRotate(-90)}
              aria-label={lang === 'ar' ? 'تدوير لليسار 90 درجة' : 'Rotate Left 90°'}
              title={lang === 'ar' ? 'تدوير -90°' : 'Rotate -90°'}
              data-testid="crop-rotate-left"
              className="min-h-[44px] rounded-xl bg-[#141418] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center text-zinc-200 transition active:scale-95"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleRotate(90)}
              aria-label={lang === 'ar' ? 'تدوير لليمين 90 درجة' : 'Rotate Right 90°'}
              title={lang === 'ar' ? 'تدوير +90°' : 'Rotate +90°'}
              data-testid="crop-rotate-right"
              className="min-h-[44px] rounded-xl bg-[#141418] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center text-zinc-200 transition active:scale-95"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleFlip('h')}
              aria-label={lang === 'ar' ? 'قلب أفقي' : 'Flip Horizontal'}
              title={lang === 'ar' ? 'قلب أفقي' : 'Flip Horizontal'}
              data-testid="crop-flip-h"
              className={`min-h-[44px] rounded-xl border flex items-center justify-center transition active:scale-95 ${
                flipH
                  ? 'bg-[#FFB800]/20 border-[#FFB800]/50 text-[#FFB800]'
                  : 'bg-[#141418] hover:bg-[#1E1E24] border-white/[0.08] text-zinc-200'
              }`}
            >
              <FlipHorizontal2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleFlip('v')}
              aria-label={lang === 'ar' ? 'قلب عمودي' : 'Flip Vertical'}
              title={lang === 'ar' ? 'قلب عمودي' : 'Flip Vertical'}
              data-testid="crop-flip-v"
              className={`min-h-[44px] rounded-xl border flex items-center justify-center transition active:scale-95 ${
                flipV
                  ? 'bg-[#FFB800]/20 border-[#FFB800]/50 text-[#FFB800]'
                  : 'bg-[#141418] hover:bg-[#1E1E24] border-white/[0.08] text-zinc-200'
              }`}
            >
              <FlipVertical2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAspectLocked((v) => !v)}
              aria-label={lang === 'ar' ? 'قفل أو فتح نسبة العرض للارتفاع' : 'Toggle Aspect Lock'}
              aria-pressed={aspectLocked}
              title={lang === 'ar' ? 'قفل النسبة' : 'Lock Aspect'}
              data-testid="crop-lock-aspect"
              className={`min-h-[44px] rounded-xl border flex items-center justify-center transition active:scale-95 ${
                aspectLocked
                  ? 'bg-[#FFB800]/20 border-[#FFB800]/50 text-[#FFB800]'
                  : 'bg-[#141418] hover:bg-[#1E1E24] border-white/[0.08] text-zinc-200'
              }`}
            >
              {aspectLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleResetCrop}
              aria-label={lang === 'ar' ? 'إعادة ضبط القص الكامل' : 'Reset Full Frame'}
              title={lang === 'ar' ? 'إعادة ضبط 100%' : 'Reset 100%'}
              data-testid="crop-reset-btn"
              className="min-h-[44px] rounded-xl bg-[#141418] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center text-zinc-200 transition active:scale-95"
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>

          {/* E. Bottom Confirmation Bar (Left: Cancel ✕, Right: Solar-Gold Confirm ✓) */}
          <div dir="ltr" className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onCancel}
              aria-label={lang === 'ar' ? 'إلغاء القص' : 'Cancel Crop'}
              data-testid="crop-cancel-btn"
              className="min-h-[46px] rounded-xl bg-[#141418] hover:bg-[#1D1D24] border border-white/10 text-zinc-300 font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98]"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              type="button"
              disabled={!imageReady || confirming}
              onClick={handleConfirm}
              aria-label={lang === 'ar' ? 'تأكيد القص' : 'Confirm Crop'}
              data-testid="crop-confirm-btn"
              className="min-h-[46px] rounded-xl bg-[#FFB800] hover:bg-[#E5A500] disabled:opacity-50 text-black font-bold text-sm flex items-center justify-center gap-2 transition active:scale-[0.98]"
            >
              <Check className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
