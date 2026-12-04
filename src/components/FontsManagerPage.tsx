import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, FileArchive, Plus, Trash2 } from 'lucide-react';
import { CustomFontRecord, Language } from '../types/tayf';
import {
  BUILTIN_FONTS,
  FONT_SPECIMEN_AR,
  FONT_SPECIMEN_EN,
  formatFontImportToast,
  importFontFilesBatch,
} from '../utils/fontStorage';

interface FontsManagerPageProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  customFonts: CustomFontRecord[];
  onFontsAdded: (added: CustomFontRecord[]) => void;
  onDeleteFont: (id: string) => Promise<void> | void;
}

export const FontsManagerPage: React.FC<FontsManagerPageProps> = ({
  open,
  onClose,
  lang,
  customFonts,
  onFontsAdded,
  onDeleteFont,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [filterLang, setFilterLang] = useState<'ar' | 'en'>('ar');
  const [importing, setImporting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setImporting(true);
    try {
      const { imported } = await importFontFilesBatch(files, filterLang);
      if (imported.length > 0) {
        onFontsAdded(imported);
      }
      showToast(formatFontImportToast(imported.length, lang));
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const filteredFonts = useMemo(() => {
    const customItems = customFonts
      .filter((f) => (f.lang ?? 'ar') === filterLang)
      .map((f) => ({
        id: f.id,
        family: f.family,
        lang: (f.lang ?? 'ar') as 'ar' | 'en',
        isBuiltin: false,
        format: f.format,
      }));

    const builtinItems = BUILTIN_FONTS.filter((b) => b.lang === filterLang).map((b) => ({
      id: b.id,
      family: b.family,
      lang: b.lang,
      isBuiltin: true,
      format: '',
    }));

    return [...customItems, ...builtinItems];
  }, [customFonts, filterLang]);

  if (!open) return null;

  const BackArrow = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div
      data-testid="fonts-manager-page"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[120] flex flex-col bg-zinc-50 dark:bg-[#050507] text-zinc-900 dark:text-zinc-100"
    >
      {/* Hidden Multi-File + ZIP Input */}
      <input
        ref={fileInputRef}
        data-testid="fonts-file-input"
        type="file"
        accept=".ttf,.otf,.woff,.woff2,.zip"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />

      {/* 1. Top Navigation Bar */}
      <header className="tayf-app-header shrink-0 border-b border-zinc-200 dark:border-white/[0.08] bg-white/95 dark:bg-[#09090B]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto w-full min-h-[56px] grid grid-cols-[auto_1fr_auto] items-center gap-3">
          {/* Right (RTL Start): Primary Solar-Gold + إدراج button */}
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            data-testid="fonts-insert-btn"
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FFB800] hover:bg-[#E5A500] disabled:opacity-60 text-black font-bold text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 transition active:scale-[0.97]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{importing ? (lang === 'ar' ? 'جارٍ الاستيراد...' : 'Importing...') : lang === 'ar' ? 'إدراج' : 'Import'}</span>
          </button>

          {/* Center: Page Title */}
          <h1 className="font-bold text-lg text-zinc-900 dark:text-white text-center truncate">
            {lang === 'ar' ? 'خطوط النصوص' : 'Text Fonts'}
          </h1>

          {/* Left (RTL End): Back button رجوع ← */}
          <button
            type="button"
            onClick={onClose}
            data-testid="fonts-back-btn"
            className="min-h-[42px] px-3 py-2 rounded-xl text-sm font-bold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-white/[0.08] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition active:scale-[0.97]"
          >
            <span>{lang === 'ar' ? 'رجوع' : 'Back'}</span>
            <BackArrow className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </header>

      {/* Scrollable Body */}
      <main className="flex-1 overflow-y-auto overscroll-y-contain px-4 sm:px-6 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="max-w-5xl mx-auto space-y-4">
          {/* 2. Font Bundle Info Card (.ZIP) */}
          <section className="rounded-2xl bg-white dark:bg-[#141418] border border-zinc-200 dark:border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#FFB800]/15 border border-[#FFB800]/30 text-[#FFB800] flex items-center justify-center shrink-0">
                <FileArchive className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                  {lang === 'ar' ? (
                    <>
                      حزمة خطوط جاهزة <span dir="ltr" className="inline-block">(.ZIP)</span>
                    </>
                  ) : (
                    'Font Bundle Pack (.ZIP)'
                  )}
                </h2>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {lang === 'ar'
                    ? 'يمكنك استيراد عشرات الخطوط العربية والإنكليزية دفعة واحدة عبر تحديد عدة ملفات أو ملف ZIP من زر (+ إدراج).'
                    : 'Import dozens of Arabic & English fonts at once by selecting multiple files or a .zip archive from (+ Import).'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              data-testid="fonts-batch-btn"
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#FFB800]/50 text-[#C68600] dark:text-[#FFB800] hover:bg-[#FFB800]/10 disabled:opacity-60 text-xs font-bold whitespace-nowrap shrink-0 self-end sm:self-center transition active:scale-[0.97]"
            >
              {lang === 'ar' ? 'استيراد متعدد' : 'Batch Import'}
            </button>
          </section>

          {/* 3. Language Filter Segmented Tabs */}
          <div
            role="tablist"
            aria-label={lang === 'ar' ? 'تصفية لغة الخطوط' : 'Font Language Filter'}
            className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-zinc-200/70 dark:bg-[#0D0D11] border border-zinc-200 dark:border-white/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filterLang === 'ar'}
              data-testid="fonts-tab-ar"
              onClick={() => setFilterLang('ar')}
              className={`min-h-[44px] rounded-xl text-sm transition whitespace-nowrap ${
                filterLang === 'ar'
                  ? 'bg-[#FFB800] text-black font-bold shadow-sm'
                  : 'bg-white/70 dark:bg-[#141418] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 font-semibold'
              }`}
            >
              {lang === 'ar' ? 'خطوط عربية' : 'Arabic Fonts'}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filterLang === 'en'}
              data-testid="fonts-tab-en"
              onClick={() => setFilterLang('en')}
              className={`min-h-[44px] rounded-xl text-sm transition whitespace-nowrap ${
                filterLang === 'en'
                  ? 'bg-[#FFB800] text-black font-bold shadow-sm'
                  : 'bg-white/70 dark:bg-[#141418] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 font-semibold'
              }`}
            >
              {lang === 'ar' ? 'خطوط إنكليزية' : 'English Fonts'}
            </button>
          </div>

          {/* 4. Supported Formats Hint Banner */}
          <div className="rounded-xl bg-zinc-200/60 dark:bg-[#141418]/80 border border-zinc-200 dark:border-white/[0.07] px-4 py-2.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {lang === 'ar' ? (
              <>
                يمكنك إدراج خطوطك المفضلة{' '}
                <span dir="ltr" className="inline-block">(.ttf / .otf / .woff2 / .zip)</span>{' '}
                وتحديد أكثر من خط دفعة واحدة من زر «+ إدراج» في الأعلى.
              </>
            ) : (
              'Import custom fonts (.ttf / .otf / .woff2 / .zip) or select multiple font files at once via (+ Import) above.'
            )}
          </div>

          {/* 5. Unified Font Preview Cards List */}
          <div
            data-testid="fonts-cards-list"
            className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
          >
            {filteredFonts.map((font) => {
              const specimen = font.lang === 'ar' ? FONT_SPECIMEN_AR : FONT_SPECIMEN_EN;
              return (
                <article
                  key={font.id}
                  data-testid={`font-card-${font.family}`}
                  className="bg-white dark:bg-[#141418] rounded-2xl p-4 border border-zinc-200 dark:border-white/10"
                >
                  {/* Card Top Row */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-[#FFB800]/15 border border-[#FFB800]/25 text-[#FFB800] font-extrabold text-base flex items-center justify-center shrink-0">
                        T
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                          {font.family}
                        </h3>
                        {!font.isBuiltin && font.format && (
                          <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {font.format.toUpperCase()}
                          </span>
                        )}
                      </div>
                    </div>

                    {font.isBuiltin ? (
                      <span className="px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10 text-[11px] font-bold text-zinc-600 dark:text-zinc-400 shrink-0 whitespace-nowrap">
                        {lang === 'ar' ? 'افتراضي' : 'Default'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onDeleteFont(font.id)}
                        aria-label={lang === 'ar' ? `حذف ${font.family}` : `Delete ${font.family}`}
                        className="min-h-[38px] px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 dark:text-rose-400 text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition active:scale-[0.97]"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'ar' ? 'حذف' : 'Delete'}</span>
                      </button>
                    )}
                  </div>

                  {/* Live Preview Specimen Box */}
                  <div className="bg-zinc-100 dark:bg-[#0B0B0E] rounded-xl p-3.5 mt-3 border border-zinc-200 dark:border-white/5">
                    <p
                      dir={font.lang === 'ar' ? 'rtl' : 'ltr'}
                      style={{ fontFamily: `"${font.family}", sans-serif` }}
                      className="text-base sm:text-lg text-zinc-900 dark:text-zinc-100 leading-relaxed break-words"
                    >
                      {specimen}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </main>

      {/* Completion Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="fonts-import-toast"
          className="fixed bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[140] rounded-full bg-[#141418] text-white border border-[#FFB800]/40 px-5 py-2.5 shadow-2xl text-xs font-bold whitespace-nowrap pointer-events-none tayf-pop-enter"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};
