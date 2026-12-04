import React, { useState } from 'react';
import { Columns, Plus } from 'lucide-react';
import { Language } from '../../types/tayf';
import { t } from '../../utils/i18n';
import { CANVAS_PRESETS, cmToPx, pxToCm } from '../../utils/platform';

interface TemplatesTabProps {
  lang: Language;
  onCreateProject: (opts: {
    name: string;
    width: number;
    height: number;
    slideCount: number;
    unit: 'px' | 'cm';
  }) => void;
}

export const TemplatesTab: React.FC<TemplatesTabProps> = ({ lang, onCreateProject }) => {
  const [slideCount, setSlideCount] = useState(1);
  const [unit, setUnit] = useState<'px' | 'cm'>('px');
  const [customW, setCustomW] = useState(1080);
  const [customH, setCustomH] = useState(1080);
  const [projectName, setProjectName] = useState('');

  const handleUnitChange = (nextUnit: 'px' | 'cm') => {
    if (nextUnit === unit) return;
    if (nextUnit === 'cm') {
      setCustomW(pxToCm(customW));
      setCustomH(pxToCm(customH));
    } else {
      setCustomW(cmToPx(customW));
      setCustomH(cmToPx(customH));
    }
    setUnit(nextUnit);
  };

  const handleCustomCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const pxW = unit === 'cm' ? cmToPx(customW) : Math.max(64, Math.min(4096, Math.round(customW)));
    const pxH = unit === 'cm' ? cmToPx(customH) : Math.max(64, Math.min(4096, Math.round(customH)));
    onCreateProject({
      name:
        projectName.trim() ||
        (slideCount > 1
          ? `${lang === 'ar' ? 'كاروسيل' : 'Carousel'} ${slideCount}×`
          : `${pxW}×${pxH}`),
      width: pxW,
      height: pxH,
      slideCount,
      unit,
    });
  };

  return (
    <div className="space-y-6 pb-28">
      <div>
        <h2 className="text-lg font-bold text-zinc-900 dark:text-white">{t(lang, 'templatesTitle')}</h2>
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{t(lang, 'templatesSub')}</p>
      </div>

      {/* Multi-Artboard Seamless Carousel Selector */}
      <div className="rounded-3xl bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/10 p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Columns className="w-5 h-5 text-[#FFB800]" />
            <span className="text-sm font-bold text-zinc-900 dark:text-white">
              {t(lang, 'carouselCount')}
            </span>
          </div>
          <span className="text-sm font-mono font-bold tabular-nums text-[#E59400] dark:text-[#FFB800]">
            {slideCount} {slideCount > 1 ? t(lang, 'slidesLabel') : t(lang, 'slide')}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-5 sm:grid-cols-10 gap-2">
          {Array.from({ length: 10 }).map((_, idx) => {
            const count = idx + 1;
            const active = slideCount === count;
            return (
              <button
                key={count}
                type="button"
                onClick={() => setSlideCount(count)}
                className={`min-h-[44px] rounded-xl font-mono text-sm font-bold tabular-nums transition ${
                  active
                    ? 'bg-[#FFB800] text-[#09090B] shadow'
                    : 'bg-zinc-100 dark:bg-white/5 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-white/10'
                }`}
              >
                {count}
              </button>
            );
          })}
        </div>
      </div>

      {/* One-Tap Canvas Presets */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {CANVAS_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() =>
              onCreateProject({
                name: `${lang === 'ar' ? preset.labelAr : preset.labelEn}${
                  slideCount > 1 ? ` (${slideCount})` : ''
                }`,
                width: preset.width,
                height: preset.height,
                slideCount,
                unit: 'px',
              })
            }
            className="group rounded-2xl bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/10 hover:border-[#FFB800] p-4 flex flex-col items-center justify-between gap-3 text-center transition"
          >
            <div className="h-16 flex items-center justify-center">
              <div
                style={{
                  aspectRatio: `${preset.width}/${preset.height}`,
                  height: preset.height >= preset.width ? '56px' : '38px',
                }}
                className="rounded-lg border-2 border-zinc-400 dark:border-zinc-500 group-hover:border-[#FFB800] bg-zinc-100 dark:bg-white/5 transition"
              />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-900 dark:text-white">
                {lang === 'ar' ? preset.labelAr : preset.labelEn}
              </div>
              <div className="mt-0.5 text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                {preset.ratioLabel} · {preset.width}×{preset.height}
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* Custom Pixel / CM Dimensions */}
      <form
        onSubmit={handleCustomCreate}
        className="rounded-3xl bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/10 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
            {t(lang, 'customDimensions')}
          </h3>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-white/5">
            <button
              type="button"
              onClick={() => handleUnitChange('px')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                unit === 'px'
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {t(lang, 'unitPx')}
            </button>
            <button
              type="button"
              onClick={() => handleUnitChange('cm')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                unit === 'cm'
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {t(lang, 'unitCm')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{t(lang, 'rename')}</span>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder={lang === 'ar' ? 'اسم المشروع (اختياري)' : 'Project name (optional)'}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-white/15 bg-transparent px-3 text-sm text-zinc-900 dark:text-white focus:border-[#FFB800] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {t(lang, 'width')} ({unit})
            </span>
            <input
              type="number"
              min={unit === 'cm' ? 2 : 64}
              max={unit === 'cm' ? 80 : 4096}
              step={unit === 'cm' ? 0.5 : 1}
              value={customW}
              onChange={(e) => setCustomW(Number(e.target.value))}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-white/15 bg-transparent px-3 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:border-[#FFB800] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {t(lang, 'height')} ({unit})
            </span>
            <input
              type="number"
              min={unit === 'cm' ? 2 : 64}
              max={unit === 'cm' ? 80 : 4096}
              step={unit === 'cm' ? 0.5 : 1}
              value={customH}
              onChange={(e) => setCustomH(Number(e.target.value))}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-zinc-200 dark:border-white/15 bg-transparent px-3 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:border-[#FFB800] focus:outline-none"
            />
          </label>
        </div>

        <button
          type="submit"
          className="w-full sm:w-auto min-h-[48px] px-6 rounded-2xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-bold text-sm flex items-center justify-center gap-2 transition"
        >
          <Plus className="w-4 h-4" />
          {t(lang, 'createCanvas')}
        </button>
      </form>
    </div>
  );
};
