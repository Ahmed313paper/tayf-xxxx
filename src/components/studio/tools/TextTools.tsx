import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Download,
  Sparkles,
  Type,
} from 'lucide-react';
import { renderSingleTextLayerPng } from '../../../engine/renderEngine';
import { CustomFontRecord, Language, Layer, SavedPaletteRecord, TextStyle } from '../../../types/tayf';
import { t } from '../../../utils/i18n';
import { ColorSwatchButton } from '../ColorPickerPopover';

const BUILTIN_FONTS = [
  'Cairo',
  'Tajawal',
  'IBM Plex Sans Arabic',
  'Amiri',
  'Reem Kufi',
  'Aref Ruqaa',
  'Plus Jakarta Sans',
  'JetBrains Mono',
];

const DIACRITICS = ['َ', 'ُ', 'ِ', 'ْ', 'ّ', 'ً', 'ٌ', 'ٍ', 'ـ'];

interface TextToolsProps {
  lang: Language;
  layer: Layer;
  customFonts: CustomFontRecord[];
  palettes?: SavedPaletteRecord[];
  onRequestEyedropper?: () => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>, commit?: boolean) => void;
}

export const TextTools: React.FC<TextToolsProps> = ({
  lang,
  layer,
  customFonts,
  palettes,
  onRequestEyedropper,
  onUpdateLayer,
}) => {
  const [subTab, setSubTab] = useState<'content' | 'style' | 'effects' | 'box'>('content');
  const texInputRef = useRef<HTMLInputElement>(null);
  const st = layer.textStyle!;

  const updateStyle = (patch: Partial<TextStyle>, commit = true) => {
    onUpdateLayer(layer.id, { textStyle: { ...st, ...patch } }, commit);
  };

  const handleTextureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateStyle({ fillType: 'image', textureDataUrl: reader.result as string }, true);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExportTransparentPng = async () => {
    const pngUrl = await renderSingleTextLayerPng(layer);
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${layer.name || 'tayf_text'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const allFontFamilies = [...BUILTIN_FONTS, ...customFonts.map((f) => f.family)];

  return (
    <div className="space-y-3">
      {/* Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'content', label: lang === 'ar' ? 'النص والخط' : 'Text & Font' },
            { id: 'style', label: t(lang, 'fillMode') },
            { id: 'effects', label: lang === 'ar' ? 'الحدود والظل والتقويس' : 'Stroke, Shadow & Arc' },
            { id: 'box', label: t(lang, 'pillBox') },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition ${
              subTab === tab.id
                ? 'bg-[#FFB800] text-[#09090B]'
                : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
            }`}
          >
            {tab.label}
          </button>
        ))}

        <button
          type="button"
          onClick={handleExportTransparentPng}
          className="ms-auto min-h-[36px] px-3 rounded-xl border border-[#FFB800]/50 text-[#E59400] dark:text-[#FFB800] text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          {t(lang, 'exportTextPng')}
        </button>
      </div>

      {subTab === 'content' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
          <div className="md:col-span-5 space-y-2">
            <textarea
              dir="auto"
              rows={2}
              aria-label={t(lang, 'textContent')}
              value={layer.text ?? ''}
              onChange={(e) => onUpdateLayer(layer.id, { text: e.target.value }, true)}
              className="w-full rounded-xl border border-zinc-300 dark:border-white/15 bg-transparent px-3 py-2 text-sm font-bold text-zinc-900 dark:text-white focus:border-[#FFB800] focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[10px] text-zinc-500 me-1">{t(lang, 'tashkeelKashida')}:</span>
              {DIACRITICS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onUpdateLayer(layer.id, { text: `${layer.text ?? ''}${d}` }, true)}
                  className="w-7 h-7 rounded-lg bg-zinc-200/70 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-sm font-bold"
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <label className="block">
              <span className="text-[11px] text-zinc-500">{t(lang, 'fontFamily')}</span>
              <select
                value={st.fontFamily}
                onChange={(e) => updateStyle({ fontFamily: e.target.value })}
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#16161b] px-2.5 text-xs font-bold text-zinc-900 dark:text-white"
              >
                {allFontFamilies.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <div className="flex justify-between text-[11px] text-zinc-500">
                <span>{t(lang, 'fontSize')}</span>
                <span className="font-mono tabular-nums">{st.fontSize}px</span>
              </div>
              <input
                type="range"
                min={16}
                max={220}
                value={st.fontSize}
                onChange={(e) => updateStyle({ fontSize: Number(e.target.value) }, false)}
                onMouseUp={() => updateStyle({}, true)}
                className="w-full tayf-slider mt-3"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-zinc-500">
                <span>{lang === 'ar' ? 'مدّ الكشيدة' : 'Kashida'}</span>
                <span className="font-mono tabular-nums">{st.kashidaLevel}</span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                value={st.kashidaLevel}
                onChange={(e) => updateStyle({ kashidaLevel: Number(e.target.value) })}
                className="w-full tayf-slider mt-3"
              />
            </div>

            <div className="flex items-center gap-1">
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
                    onClick={() => updateStyle({ align: a.id })}
                    className={`flex-1 min-h-[36px] rounded-xl flex items-center justify-center ${
                      st.align === a.id
                        ? 'bg-[#FFB800] text-[#09090B]'
                        : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-zinc-500">
                <span>{lang === 'ar' ? 'تباعد الأسطر' : 'Line Height'}</span>
                <span className="font-mono tabular-nums">{st.lineHeight}</span>
              </div>
              <input
                type="range"
                min={0.9}
                max={2.4}
                step={0.05}
                value={st.lineHeight}
                onChange={(e) => updateStyle({ lineHeight: Number(e.target.value) }, false)}
                onMouseUp={() => updateStyle({}, true)}
                className="w-full tayf-slider mt-2"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-zinc-500">
                <span>{lang === 'ar' ? 'تباعد الحروف' : 'Letter Space'}</span>
                <span className="font-mono tabular-nums">{st.letterSpacing}px</span>
              </div>
              <input
                type="range"
                min={-4}
                max={24}
                value={st.letterSpacing}
                onChange={(e) => updateStyle({ letterSpacing: Number(e.target.value) }, false)}
                onMouseUp={() => updateStyle({}, true)}
                className="w-full tayf-slider mt-2"
              />
            </div>
          </div>
        </div>
      )}

      {subTab === 'style' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <div className="flex items-center gap-1.5">
            {(['solid', 'gradient', 'image'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => updateStyle({ fillType: m })}
                className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold ${
                  st.fillType === m
                    ? 'bg-[#FFB800] text-[#09090B]'
                    : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
                }`}
              >
                {m === 'solid' ? t(lang, 'solid') : m === 'gradient' ? t(lang, 'gradient') : t(lang, 'texture')}
              </button>
            ))}
          </div>

          {st.fillType === 'solid' && (
            <div className="flex items-center gap-2 text-xs font-bold">
              <span>{lang === 'ar' ? 'لون النص' : 'Text Color'}</span>
              <ColorSwatchButton
                ariaLabel={lang === 'ar' ? 'لون النص' : 'Text Color'}
                value={st.color}
                palettes={palettes}
                lang={lang}
                onRequestEyedropper={onRequestEyedropper}
                onChange={(next) => updateStyle({ color: next })}
              />
            </div>
          )}

          {st.fillType === 'gradient' && (
            <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
              <ColorSwatchButton
                ariaLabel={lang === 'ar' ? 'بداية التدرج' : 'Gradient Start'}
                value={st.gradientStops[0]?.color || '#FFB800'}
                palettes={palettes}
                lang={lang}
                onRequestEyedropper={onRequestEyedropper}
                onChange={(next) =>
                  updateStyle({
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
                onRequestEyedropper={onRequestEyedropper}
                onChange={(next) =>
                  updateStyle({
                    gradientStops: [
                      st.gradientStops[0] || { offset: 0, color: '#FFB800' },
                      { offset: 100, color: next },
                    ],
                  })
                }
              />
              <div className="flex-1 min-w-[120px]">
                <span className="text-[10px] text-zinc-500">{st.gradientAngle}°</span>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={st.gradientAngle}
                  onChange={(e) => updateStyle({ gradientAngle: Number(e.target.value) })}
                  className="w-full tayf-slider"
                />
              </div>
            </div>
          )}

          {st.fillType === 'image' && (
            <div>
              <input
                ref={texInputRef}
                type="file"
                accept="image/*"
                onChange={handleTextureUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => texInputRef.current?.click()}
                className="min-h-[38px] px-4 rounded-xl bg-zinc-900 dark:bg-white/10 text-white text-xs font-bold flex items-center gap-2"
              >
                <Type className="w-3.5 h-3.5 text-[#FFB800]" />
                {lang === 'ar' ? 'اختيار خامة صورة للنص' : 'Pick Text Texture Image'}
              </button>
            </div>
          )}
        </div>
      )}

      {subTab === 'effects' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>{t(lang, 'stroke')}</span>
              <span className="font-mono tabular-nums">{st.strokeWidth}px</span>
            </div>
            <div className="flex items-center gap-2">
              <ColorSwatchButton
                ariaLabel={t(lang, 'stroke')}
                value={st.strokeColor}
                palettes={palettes}
                lang={lang}
                sizeClass="w-8 h-8"
                onRequestEyedropper={onRequestEyedropper}
                onChange={(next) => updateStyle({ strokeColor: next })}
              />
              <input
                type="range"
                min={0}
                max={20}
                value={st.strokeWidth}
                onChange={(e) => updateStyle({ strokeWidth: Number(e.target.value) })}
                className="w-full tayf-slider"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>{t(lang, 'shadow')}</span>
              <span className="font-mono tabular-nums">{st.shadowBlur}</span>
            </div>
            <input
              type="range"
              min={0}
              max={48}
              value={st.shadowBlur}
              onChange={(e) => updateStyle({ shadowBlur: Number(e.target.value) })}
              className="w-full tayf-slider mt-2"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>{t(lang, 'outerGlow')}</span>
              <span className="font-mono tabular-nums">{st.outerGlowBlur}</span>
            </div>
            <div className="flex items-center gap-2">
              <ColorSwatchButton
                ariaLabel={t(lang, 'outerGlow')}
                value={st.outerGlowColor}
                palettes={palettes}
                lang={lang}
                sizeClass="w-8 h-8"
                onRequestEyedropper={onRequestEyedropper}
                onChange={(next) => updateStyle({ outerGlowColor: next })}
              />
              <input
                type="range"
                min={0}
                max={48}
                value={st.outerGlowBlur}
                onChange={(e) => updateStyle({ outerGlowBlur: Number(e.target.value) })}
                className="w-full tayf-slider"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span className="flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#FFB800]" />
                {t(lang, 'curveText')}
              </span>
              <span className="font-mono tabular-nums">{st.curveAngle}°</span>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={st.curveAngle}
              onChange={(e) => updateStyle({ curveAngle: Number(e.target.value) }, false)}
              onMouseUp={() => updateStyle({}, true)}
              className="w-full tayf-slider mt-2"
            />
          </div>
        </div>
      )}

      {subTab === 'box' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-center">
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={st.pillBgEnabled}
              onChange={(e) => updateStyle({ pillBgEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#FFB800]"
            />
            <span>{t(lang, 'pillBox')}</span>
          </label>
          <div className="flex items-center gap-2 text-xs">
            <span>{lang === 'ar' ? 'لون الخلفية' : 'Box Color'}</span>
            <ColorSwatchButton
              ariaLabel={lang === 'ar' ? 'لون الصندوق' : 'Box Color'}
              value={st.pillBgColor}
              palettes={palettes}
              lang={lang}
              sizeClass="w-8 h-8"
              onRequestEyedropper={onRequestEyedropper}
              onChange={(next) => updateStyle({ pillBgColor: next })}
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>{lang === 'ar' ? 'استدارة الحواف' : 'Radius'}</span>
              <span className="font-mono tabular-nums">{st.pillBgRadius}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={80}
              value={st.pillBgRadius}
              onChange={(e) => updateStyle({ pillBgRadius: Number(e.target.value) })}
              className="w-full tayf-slider mt-1"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>{t(lang, 'innerShadow')}</span>
              <span className="font-mono tabular-nums">{st.innerShadowBlur}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              value={st.innerShadowBlur}
              onChange={(e) => updateStyle({ innerShadowBlur: Number(e.target.value) })}
              className="w-full tayf-slider mt-1"
            />
          </div>
        </div>
      )}
    </div>
  );
};
