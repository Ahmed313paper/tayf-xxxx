import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Palette, Plus, Shapes, Trash2, Upload } from 'lucide-react';
import {
  AssetItemRecord,
  CustomFontRecord,
  Language,
  SavedPaletteRecord,
} from '../../types/tayf';
import { sanitizeAndParseSvg } from '../../engine/vector/shapes';
import { BUILTIN_FONT_FAMILIES } from '../../utils/fontStorage';
import { t } from '../../utils/i18n';
import { ColorSwatchButton } from '../studio/ColorPickerPopover';

interface AssetsTabProps {
  lang: Language;
  fonts: CustomFontRecord[];
  palettes: SavedPaletteRecord[];
  assets: AssetItemRecord[];
  onOpenFontsManager: () => void;
  onAddPalette: (palette: SavedPaletteRecord) => void;
  onDeletePalette: (id: string) => void;
  onAddAsset: (asset: AssetItemRecord) => void;
  onDeleteAsset: (id: string) => void;
  onStartProjectWithAsset: (asset: AssetItemRecord) => void;
}

export const AssetsTab: React.FC<AssetsTabProps> = ({
  lang,
  fonts,
  palettes,
  assets,
  onOpenFontsManager,
  onAddPalette,
  onDeletePalette,
  onAddAsset,
  onDeleteAsset,
  onStartProjectWithAsset,
}) => {
  const svgInputRef = useRef<HTMLInputElement>(null);
  const [newPaletteName, setNewPaletteName] = useState('');
  const [newColors, setNewColors] = useState(['#FFB800', '#09090B', '#FFFFFF', '#E59400', '#3F3F46']);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const totalInstalledFonts = BUILTIN_FONT_FAMILIES.length + fonts.length;
  const EntryChevron = lang === 'ar' ? ChevronLeft : ChevronRight;


  const handleSvgOrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.svg') || file.type === 'image/svg+xml') {
      const text = await file.text();
      const { svgMarkup, viewBox } = sanitizeAndParseSvg(text);
      onAddAsset({
        id: `ast_${Date.now()}`,
        name: file.name.replace(/\.svg$/i, ''),
        kind: 'svg',
        svgMarkup,
        dataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(svgMarkup)}`,
        width: viewBox.w,
        height: viewBox.h,
        createdAt: Date.now(),
      });
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const img = new Image();
        img.onload = () => {
          onAddAsset({
            id: `ast_${Date.now()}`,
            name: file.name,
            kind: 'image',
            dataUrl,
            width: img.naturalWidth || 400,
            height: img.naturalHeight || 400,
            createdAt: Date.now(),
          });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleCreatePalette = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPaletteName.trim()) return;
    onAddPalette({
      id: `pal_${Date.now()}`,
      name: newPaletteName.trim(),
      colors: newColors,
      createdAt: Date.now(),
    });
    setNewPaletteName('');
  };

  return (
    <div className="space-y-8 pb-28">
      <h2 className="text-lg font-bold text-zinc-900 dark:text-white">{t(lang, 'assetsTitle')}</h2>

      {/* Unified Text Fonts Entry Card -> Opens Full-Page FontsManagerPage */}
      <button
        type="button"
        onClick={onOpenFontsManager}
        data-testid="assets-fonts-entry-card"
        className="w-full rounded-3xl bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/10 hover:border-[#FFB800]/60 p-5 flex items-center justify-between gap-4 text-start transition active:scale-[0.99]"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="w-12 h-12 rounded-2xl bg-[#FFB800]/15 border border-[#FFB800]/30 text-[#FFB800] font-extrabold text-xl flex items-center justify-center shrink-0">
            T
          </span>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-zinc-900 dark:text-white truncate">
              {lang === 'ar' ? 'خطوط النصوص' : 'Text Fonts'}
            </h3>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              {lang === 'ar'
                ? `${totalInstalledFonts} خط مثبّت${fonts.length > 0 ? ` · ${fonts.length} مخصص` : ''}`
                : `${totalInstalledFonts} installed fonts${fonts.length > 0 ? ` · ${fonts.length} custom` : ''}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#C68600] dark:text-[#FFB800] shrink-0 whitespace-nowrap">
          <span>{lang === 'ar' ? 'إدارة' : 'Manage'}</span>
          <EntryChevron className="w-4 h-4 shrink-0" />
        </div>
      </button>

      {/* Saved Color Palettes */}
      <section className="rounded-3xl bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/10 p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Palette className="w-5 h-5 text-[#FFB800]" />
          <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
            {t(lang, 'palettesSection')}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {palettes.map((pal) => (
            <div
              key={pal.id}
              className="rounded-2xl border border-zinc-200 dark:border-white/10 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-900 dark:text-white">{pal.name}</span>
                <button
                  type="button"
                  aria-label={`Delete palette ${pal.name}`}
                  onClick={() => onDeletePalette(pal.id)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {pal.colors.map((hex, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(hex);
                      setCopiedHex(hex);
                      window.setTimeout(() => setCopiedHex(null), 1500);
                    }}
                    style={{ backgroundColor: hex }}
                    title={hex}
                    className="h-9 rounded-xl border border-black/10 dark:border-white/15 flex items-end justify-center pb-1"
                  >
                    <span className="text-[9px] font-mono bg-black/60 text-white px-1 rounded">
                      {copiedHex === hex ? '✓' : hex}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleCreatePalette} className="pt-2 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newPaletteName}
            onChange={(e) => setNewPaletteName(e.target.value)}
            placeholder={lang === 'ar' ? 'اسم لوحة الألوان الجديدة...' : 'New palette name...'}
            className="flex-1 min-w-[140px] min-h-[42px] rounded-xl border border-zinc-200 dark:border-white/15 bg-transparent px-3 text-xs text-zinc-900 dark:text-white focus:border-[#FFB800] focus:outline-none"
          />
          <div className="flex items-center gap-1.5">
            {newColors.map((c, idx) => (
              <ColorSwatchButton
                key={idx}
                ariaLabel={`Palette color ${idx + 1}`}
                value={c}
                palettes={palettes}
                lang={lang}
                sizeClass="w-8 h-8"
                onChange={(nextColor) => {
                  const next = [...newColors];
                  next[idx] = nextColor;
                  setNewColors(next);
                }}
              />
            ))}
          </div>
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-xl bg-[#FFB800] text-[#09090B] text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            {t(lang, 'addPalette')}
          </button>
        </form>
      </section>

      {/* Stickers / SVG Vector Library */}
      <section className="rounded-3xl bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/10 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shapes className="w-5 h-5 text-[#FFB800]" />
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              {t(lang, 'stickersSection')}
            </h3>
          </div>
          <input
            ref={svgInputRef}
            type="file"
            accept=".svg,image/svg+xml,image/*"
            onChange={handleSvgOrImageUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => svgInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-white/15 text-xs font-bold text-zinc-800 dark:text-zinc-100 hover:border-[#FFB800] flex items-center gap-2 transition"
          >
            <Upload className="w-4 h-4 text-[#FFB800]" />
            {t(lang, 'importSvgAsset')}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {assets.map((ast) => (
            <div
              key={ast.id}
              className="rounded-2xl border border-zinc-200 dark:border-white/10 p-3 flex flex-col justify-between gap-2"
            >
              <div className="h-24 rounded-xl bg-zinc-100 dark:bg-[#08080A] flex items-center justify-center p-2">
                <img src={ast.dataUrl} alt={ast.name} className="max-h-full w-auto object-contain" />
              </div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                  {ast.name}
                </span>
                <button
                  type="button"
                  aria-label={`Delete asset ${ast.name}`}
                  onClick={() => onDeleteAsset(ast.id)}
                  className="p-1 text-zinc-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => onStartProjectWithAsset(ast)}
                className="w-full min-h-[38px] rounded-xl bg-zinc-900 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-white text-xs font-semibold transition"
              >
                {t(lang, 'useInNewProject')}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
