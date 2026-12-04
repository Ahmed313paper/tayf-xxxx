import React, { useRef, useState } from 'react';
import { Palette, Plus, Shapes, Trash2, Type, Upload } from 'lucide-react';
import {
  AssetItemRecord,
  CustomFontRecord,
  Language,
  SavedPaletteRecord,
} from '../../types/tayf';
import { sanitizeAndParseSvg } from '../../engine/vector/shapes';
import { t } from '../../utils/i18n';
import { ColorSwatchButton } from '../studio/ColorPickerPopover';

interface AssetsTabProps {
  lang: Language;
  fonts: CustomFontRecord[];
  palettes: SavedPaletteRecord[];
  assets: AssetItemRecord[];
  onImportFont: (font: CustomFontRecord) => void;
  onDeleteFont: (id: string) => void;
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
  onImportFont,
  onDeleteFont,
  onAddPalette,
  onDeletePalette,
  onAddAsset,
  onDeleteAsset,
  onStartProjectWithAsset,
}) => {
  const fontInputRef = useRef<HTMLInputElement>(null);
  const svgInputRef = useRef<HTMLInputElement>(null);
  const [newPaletteName, setNewPaletteName] = useState('');
  const [newColors, setNewColors] = useState(['#FFB800', '#09090B', '#FFFFFF', '#E59400', '#3F3F46']);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const cleanName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[^\w\u0600-\u06FF\s-]/g, '');
      const family = cleanName || `CustomFont_${Date.now()}`;
      try {
        const face = new FontFace(family, `url(${dataUrl})`);
        await face.load();
        document.fonts.add(face);
      } catch {
        // still persist
      }
      onImportFont({
        id: `font_${Date.now()}`,
        family,
        fileName: file.name,
        format: file.name.split('.').pop()?.toLowerCase() || 'ttf',
        dataUrl,
        createdAt: Date.now(),
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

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

      {/* Custom Font Manager */}
      <section className="rounded-3xl bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/10 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Type className="w-5 h-5 text-[#FFB800]" />
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              {t(lang, 'fontsSection')}
            </h3>
          </div>
          <input
            ref={fontInputRef}
            type="file"
            accept=".ttf,.otf,.woff,.woff2"
            onChange={handleFontUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fontInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] text-xs font-bold flex items-center gap-2 transition"
          >
            <Upload className="w-4 h-4" />
            {t(lang, 'uploadFont')}
          </button>
        </div>

        {fonts.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {lang === 'ar'
              ? 'الخطوط العربية المدمجة (Cairo, Tajawal, Amiri, Reem Kufi, Aref Ruqaa, IBM Plex) جاهزة، ويمكنك استيراد خطوطك الخاصة هنا.'
              : 'Built-in Arabic & Latin fonts are ready. Import custom .ttf/.otf/.woff2 files here.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {fonts.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 dark:border-white/10 p-3"
              >
                <div className="min-w-0">
                  <div
                    style={{ fontFamily: `"${f.family}", sans-serif` }}
                    className="text-base font-bold text-zinc-900 dark:text-white truncate"
                  >
                    {f.family} — طَيف
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500">{f.format.toUpperCase()}</div>
                </div>
                <button
                  type="button"
                  aria-label={`Delete font ${f.family}`}
                  onClick={() => onDeleteFont(f.id)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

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
