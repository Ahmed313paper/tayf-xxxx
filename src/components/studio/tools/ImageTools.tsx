import React, { useState } from 'react';
import {
  Crop,
  Eraser,
  Paintbrush,
  Palette,
  Pipette,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { DEFAULT_IMAGE_ADJUSTMENTS } from '../../../db/tayfDb';
import { extractDominantPalette } from '../../../engine/imageEffects';
import { traceImageDataUrlToVector } from '../../../engine/vector/tracer';
import { computeAspectCrop } from '../../../utils/geometry';
import {
  ImageAdjustments,
  ImagePreset,
  Language,
  Layer,
  SavedPaletteRecord,
  StudioToolMode,
} from '../../../types/tayf';
import { t } from '../../../utils/i18n';

interface ImageToolsProps {
  lang: Language;
  layer: Layer;
  toolMode: StudioToolMode;
  onSetToolMode: (mode: StudioToolMode) => void;
  brushSize: number;
  onChangeBrushSize: (v: number) => void;
  brushFeather: number;
  onChangeBrushFeather: (v: number) => void;
  magicTolerance: number;
  onChangeMagicTolerance: (v: number) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>, commit?: boolean) => void;
  onSaveExtractedPalette: (palette: SavedPaletteRecord) => void;
  onConvertImageToVectorLayer: (sourceLayer: Layer, pathData: string, nodes: any[]) => void;
}

const PRESETS: Array<{ id: ImagePreset; labelAr: string; labelEn: string }> = [
  { id: 'none', labelAr: 'أصلي', labelEn: 'Original' },
  { id: 'solar', labelAr: 'شمسي', labelEn: 'Solar' },
  { id: 'cinema', labelAr: 'سينمائي', labelEn: 'Cinema' },
  { id: 'mono', labelAr: 'أحادي', labelEn: 'Mono' },
  { id: 'vivid', labelAr: 'حيوي', labelEn: 'Vivid' },
  { id: 'warm', labelAr: 'دافئ', labelEn: 'Warm' },
  { id: 'matte', labelAr: 'مات', labelEn: 'Matte' },
];

export const ImageTools: React.FC<ImageToolsProps> = ({
  lang,
  layer,
  toolMode,
  onSetToolMode,
  brushSize,
  onChangeBrushSize,
  brushFeather,
  onChangeBrushFeather,
  magicTolerance,
  onChangeMagicTolerance,
  onUpdateLayer,
  onSaveExtractedPalette,
  onConvertImageToVectorLayer,
}) => {
  const [subTab, setSubTab] = useState<'adjust' | 'presets' | 'crop' | 'erase' | 'exclusive'>('adjust');
  const [tracingBusy, setTracingBusy] = useState(false);
  const imgData = layer.image!;
  const adj = imgData.adjustments;

  const updateAdj = (patch: Partial<ImageAdjustments>, commit = true) => {
    onUpdateLayer(
      layer.id,
      { image: { ...imgData, adjustments: { ...adj, ...patch } } },
      commit,
    );
  };

  const handleExtractPalette = () => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 96;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, 96, 96);
      const colors = extractDominantPalette(ctx.getImageData(0, 0, 96, 96).data, 5);
      onUpdateLayer(layer.id, { image: { ...imgData, extractedPalette: colors } }, true);
      onSaveExtractedPalette({
        id: `pal_${Date.now()}`,
        name: `${layer.name} Palette`,
        colors,
        createdAt: Date.now(),
      });
    };
    img.src = imgData.dataUrl;
  };

  const handleTraceToVector = async () => {
    setTracingBusy(true);
    try {
      const traced = await traceImageDataUrlToVector(imgData.dataUrl, layer.width, layer.height, {
        threshold: 145,
        simplify: 1.5,
      });
      if (traced.pathData) {
        onConvertImageToVectorLayer(layer, traced.pathData, traced.nodes);
      }
    } finally {
      setTracingBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'adjust', label: t(lang, 'adjustments'), icon: Sliders },
            { id: 'presets', label: t(lang, 'presets'), icon: Sparkles },
            { id: 'crop', label: t(lang, 'crop'), icon: Crop },
            { id: 'erase', label: t(lang, 'erasersAndMask'), icon: Eraser },
            { id: 'exclusive', label: lang === 'ar' ? 'أدوات MIVRA' : 'MIVRA Exclusives', icon: Palette },
          ] as const
        ).map((tb) => {
          const Icon = tb.icon;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setSubTab(tb.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition ${
                subTab === tb.id
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tb.label}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => onUpdateLayer(layer.id, { clipToBelow: !layer.clipToBelow }, true)}
          className={`ms-auto min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition ${
            layer.clipToBelow
              ? 'bg-[#FFB800] text-[#09090B]'
              : 'border border-zinc-300 dark:border-white/15 text-zinc-700 dark:text-zinc-200'
          }`}
        >
          <Scissors className="w-3.5 h-3.5" />
          {t(lang, 'clippingMask')}
        </button>
      </div>

      {subTab === 'adjust' && (
        <div className="space-y-2">
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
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
              <div key={s.key} className="min-w-[125px] shrink-0 space-y-1">
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span>{lang === 'ar' ? s.labelAr : s.labelEn}</span>
                  <span className="font-mono tabular-nums">{adj[s.key]}</span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={adj[s.key]}
                  onChange={(e) => updateAdj({ [s.key]: Number(e.target.value) }, false)}
                  onMouseUp={() => updateAdj({}, true)}
                  className="w-full tayf-slider"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() => updateAdj({ ...DEFAULT_IMAGE_ADJUSTMENTS }, true)}
              className="min-h-[36px] px-3 rounded-xl bg-zinc-200/70 dark:bg-white/10 text-xs font-bold shrink-0 flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t(lang, 'reset')}
            </button>
          </div>
        </div>
      )}

      {subTab === 'presets' && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => updateAdj({ preset: p.id })}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-bold shrink-0 transition ${
                adj.preset === p.id
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              {lang === 'ar' ? p.labelAr : p.labelEn}
            </button>
          ))}
        </div>
      )}

      {subTab === 'crop' && (
        <div className="flex flex-wrap items-center gap-2">
          {(['Free', '1:1', '4:5', '9:16', '16:9'] as const).map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => {
                const nextCrop = computeAspectCrop(imgData.naturalWidth, imgData.naturalHeight, ratio);
                onUpdateLayer(
                  layer.id,
                  { image: { ...imgData, crop: { ...nextCrop, aspect: ratio } } },
                  true,
                );
              }}
              className={`min-h-[38px] px-4 rounded-xl font-mono text-xs font-bold ${
                imgData.crop.aspect === ratio
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              {ratio}
            </button>
          ))}
        </div>
      )}

      {subTab === 'erase' && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
          <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSetToolMode(toolMode === 'eraser' ? 'select' : 'eraser')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                toolMode === 'eraser'
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              {t(lang, 'manualEraser')}
            </button>
            <button
              type="button"
              onClick={() => onSetToolMode(toolMode === 'mask-brush' ? 'select' : 'mask-brush')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                toolMode === 'mask-brush'
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              {t(lang, 'maskBrush')}
            </button>
            <button
              type="button"
              onClick={() => onSetToolMode(toolMode === 'magic-eraser' ? 'select' : 'magic-eraser')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                toolMode === 'magic-eraser'
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
              {t(lang, 'magicEraser')}
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>{toolMode === 'magic-eraser' ? (lang === 'ar' ? 'الحساسية' : 'Tolerance') : (lang === 'ar' ? 'حجم الفرشاة' : 'Brush Size')}</span>
              <span className="font-mono tabular-nums">
                {toolMode === 'magic-eraser' ? magicTolerance : brushSize}
              </span>
            </div>
            {toolMode === 'magic-eraser' ? (
              <input
                type="range"
                min={10}
                max={120}
                value={magicTolerance}
                onChange={(e) => onChangeMagicTolerance(Number(e.target.value))}
                className="w-full tayf-slider"
              />
            ) : (
              <input
                type="range"
                min={10}
                max={140}
                value={brushSize}
                onChange={(e) => onChangeBrushSize(Number(e.target.value))}
                className="w-full tayf-slider"
              />
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex-1 space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-500">
                <span>{lang === 'ar' ? 'التنعيم' : 'Feather'}</span>
                <span className="font-mono tabular-nums">{brushFeather}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={brushFeather}
                onChange={(e) => onChangeBrushFeather(Number(e.target.value))}
                className="w-full tayf-slider"
              />
            </div>
            {imgData.maskDataUrl && (
              <button
                type="button"
                onClick={() => onUpdateLayer(layer.id, { image: { ...imgData, maskDataUrl: undefined } }, true)}
                className="min-h-[36px] px-2.5 rounded-xl border border-rose-500/40 text-rose-500 text-[11px] font-bold"
              >
                {t(lang, 'reset')}
              </button>
            )}
          </div>
        </div>
      )}

      {subTab === 'exclusive' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          {/* Selective Color Studio */}
          <div className="md:col-span-5 rounded-2xl border border-zinc-200 dark:border-white/10 p-2.5 flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={imgData.selectiveColor.enabled}
                onChange={(e) =>
                  onUpdateLayer(
                    layer.id,
                    {
                      image: {
                        ...imgData,
                        selectiveColor: { ...imgData.selectiveColor, enabled: e.target.checked },
                      },
                    },
                    true,
                  )
                }
                className="w-4 h-4 accent-[#FFB800]"
              />
              <span>{t(lang, 'selectiveColor')}</span>
            </label>
            <div className="flex-1 min-w-[110px]">
              <div className="flex justify-between text-[10px] text-zinc-500">
                <span>Hue</span>
                <span className="font-mono">{imgData.selectiveColor.targetHue}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                value={imgData.selectiveColor.targetHue}
                onChange={(e) =>
                  onUpdateLayer(
                    layer.id,
                    {
                      image: {
                        ...imgData,
                        selectiveColor: {
                          ...imgData.selectiveColor,
                          enabled: true,
                          targetHue: Number(e.target.value),
                        },
                      },
                    },
                    true,
                  )
                }
                className="w-full tayf-slider"
              />
            </div>
          </div>

          {/* 5-Color Palette Extractor & Eyedropper & Image-to-Vector */}
          <div className="md:col-span-7 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSetToolMode(toolMode === 'eyedropper' ? 'select' : 'eyedropper')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                toolMode === 'eyedropper'
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              <Pipette className="w-3.5 h-3.5" />
              {t(lang, 'eyedropper')}
            </button>

            <button
              type="button"
              onClick={handleExtractPalette}
              className="min-h-[38px] px-3 rounded-xl bg-zinc-900 dark:bg-white/10 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Palette className="w-3.5 h-3.5 text-[#FFB800]" />
              {t(lang, 'extractPalette')}
            </button>

            <button
              type="button"
              disabled={tracingBusy}
              onClick={handleTraceToVector}
              className="min-h-[38px] px-3 rounded-xl bg-[#FFB800] text-[#09090B] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {tracingBusy ? '...' : t(lang, 'tracerRun')}
            </button>

            {imgData.extractedPalette && (
              <div className="flex items-center gap-1">
                {imgData.extractedPalette.map((hex, idx) => (
                  <span
                    key={idx}
                    style={{ backgroundColor: hex }}
                    title={hex}
                    className="w-6 h-6 rounded-lg border border-white/20 shadow"
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
