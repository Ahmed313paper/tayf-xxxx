import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Database,
  Download,
  Globe,
  Info,
  Moon,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import {
  Language,
  TayfProject,
  ThemeMode,
} from '../../types/tayf';
import { t } from '../../utils/i18n';

type AccordionKey = 'appearance' | 'canvas' | 'backup' | 'about';

interface SettingsTabProps {
  lang: Language;
  theme: ThemeMode;
  projects: TayfProject[];
  fontsCount: number;
  assetsCount: number;
  defaultExportScale: 1 | 2 | 3;
  defaultExportFormat: 'png' | 'jpg';
  showGrid: boolean;
  snapEnabled: boolean;
  palmRejection: boolean;
  onChangeLanguage: (lang: Language) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeExportScale: (scale: 1 | 2 | 3) => void;
  onChangeExportFormat: (format: 'png' | 'jpg') => void;
  onToggleShowGrid: () => void;
  onToggleSnap: () => void;
  onTogglePalmRejection: () => void;
  onOpenDownloadCenter: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  lang,
  theme,
  projects,
  fontsCount,
  assetsCount,
  defaultExportScale,
  defaultExportFormat,
  showGrid,
  snapEnabled,
  palmRejection,
  onChangeLanguage,
  onChangeTheme,
  onChangeExportScale,
  onChangeExportFormat,
  onToggleShowGrid,
  onToggleSnap,
  onTogglePalmRejection,
  onOpenDownloadCenter,
  onExportBackup,
  onImportBackup,
}) => {
  const [openSection, setOpenSection] = useState<AccordionKey | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const toggleSection = (key: AccordionKey) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  const themeSummary = theme === 'light' ? t(lang, 'themeLight') : t(lang, 'themeDark');
  const langSummary = lang === 'ar' ? 'العربية' : 'English';

  const canvasSummary =
    lang === 'ar'
      ? `${defaultExportFormat.toUpperCase()} (${defaultExportScale}x) • ${
          snapEnabled ? 'محاذاة ذكية مفعّلة' : 'محاذاة يدوية'
        }`
      : `${defaultExportFormat.toUpperCase()} (${defaultExportScale}x) • ${
          snapEnabled ? 'Smart snap on' : 'Manual snap'
        }`;

  const backupSummary =
    lang === 'ar'
      ? `تخزين محلي 100% • ${projects.length} مشاريع`
      : `100% local storage • ${projects.length} projects`;

  const cardSurface =
    'bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/[0.07] rounded-2xl';

  return (
    <div className="max-w-3xl mx-auto space-y-3.5 pb-24 md:pb-12">
      {/* 1. Compact Solar-Gold Top Hero Banner Card */}
      <div className="rounded-2xl bg-[#FFB800] text-[#09090B] px-4 py-4 sm:px-5 shadow-md">
        <div className="flex items-center gap-3.5">
          <div className="w-[52px] h-[52px] rounded-xl overflow-hidden shrink-0 shadow-sm">
            <img
              src="/tayf-icon.png"
              alt="طَيف"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight leading-tight">
              طَيف — Tayf
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm font-bold text-[#09090B]/80">
              {t(lang, 'versionLine')}
            </p>
          </div>
        </div>
      </div>

      {/* 2. 3-Column Compact Quick Studio Stats Bar */}
      <div
        className={`${cardSurface} grid grid-cols-3 divide-x rtl:divide-x-reverse divide-zinc-200 dark:divide-white/[0.07] py-3`}
      >
        <div className="px-2 sm:px-3 text-center">
          <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white">
            {projects.length}
          </div>
          <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 truncate">
            {lang === 'ar' ? 'المشاريع' : 'Projects'}
          </div>
        </div>
        <div className="px-2 sm:px-3 text-center">
          <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white">
            {fontsCount}
          </div>
          <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 truncate">
            {lang === 'ar' ? 'الخطوط المخصصة' : 'Custom Fonts'}
          </div>
        </div>
        <div className="px-2 sm:px-3 text-center">
          <div className="text-base sm:text-lg font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white">
            {assetsCount}
          </div>
          <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 truncate">
            {lang === 'ar' ? 'الأصول' : 'Saved Assets'}
          </div>
        </div>
      </div>

      {/* 3. 4 Collapsible Accordion Cards (All Collapsed by Default) */}
      <div className="space-y-2.5">
        {/* Card 1: Appearance & Language */}
        <div className={cardSurface}>
          <button
            type="button"
            aria-expanded={openSection === 'appearance'}
            onClick={() => toggleSection('appearance')}
            className="w-full min-h-[68px] px-4 py-3 flex items-center justify-between gap-3 text-start transition-transform duration-150 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#FFB800]/15 text-[#E59400] dark:text-[#FFB800] flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                  {lang === 'ar' ? 'المظهر واللغة' : 'Appearance & Language'}
                </div>
                <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {themeSummary} · {langSummary}
                </div>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                openSection === 'appearance' ? 'rotate-180 text-[#FFB800]' : ''
              }`}
            />
          </button>

          <div
            aria-hidden={openSection !== 'appearance'}
            inert={openSection !== 'appearance' ? true : undefined}
            className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              openSection === 'appearance'
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 pb-4 pt-2 border-t border-zinc-100 dark:border-white/[0.06] space-y-4">
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {t(lang, 'themeLabel')}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'dark', label: t(lang, 'themeDark'), icon: Moon },
                        { id: 'light', label: t(lang, 'themeLight'), icon: Sun },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeTheme(opt.id)}
                          className={`min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-bold border transition active:scale-[0.97] ${
                            active
                              ? 'bg-[#FFB800] text-[#09090B] border-[#FFB800]'
                              : 'border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200 hover:border-[#FFB800]/50'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {t(lang, 'languageLabel')}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeLanguage('ar')}
                      className={`min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-bold border transition active:scale-[0.97] ${
                        lang === 'ar'
                          ? 'bg-[#FFB800] text-[#09090B] border-[#FFB800]'
                          : 'border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      العربية (RTL)
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLanguage('en')}
                      className={`min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-2 text-xs font-bold border transition active:scale-[0.97] ${
                        lang === 'en'
                          ? 'bg-[#FFB800] text-[#09090B] border-[#FFB800]'
                          : 'border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200'
                      }`}
                    >
                      English (LTR)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Canvas & Export Preferences */}
        <div className={cardSurface}>
          <button
            type="button"
            aria-expanded={openSection === 'canvas'}
            onClick={() => toggleSection('canvas')}
            className="w-full min-h-[68px] px-4 py-3 flex items-center justify-between gap-3 text-start transition-transform duration-150 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#FFB800]/15 text-[#E59400] dark:text-[#FFB800] flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                  {lang === 'ar' ? 'إعدادات اللوحة والتصدير' : 'Canvas & Export Preferences'}
                </div>
                <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {canvasSummary}
                </div>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                openSection === 'canvas' ? 'rotate-180 text-[#FFB800]' : ''
              }`}
            />
          </button>

          <div
            aria-hidden={openSection !== 'canvas'}
            inert={openSection !== 'canvas' ? true : undefined}
            className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              openSection === 'canvas'
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 pb-4 pt-2 border-t border-zinc-100 dark:border-white/[0.06] space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      {lang === 'ar' ? 'دقة التصدير الافتراضية' : 'Default Scale'}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {([1, 2, 3] as const).map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => onChangeExportScale(sc)}
                          className={`min-h-[38px] rounded-xl font-mono text-xs font-bold border transition active:scale-[0.97] ${
                            defaultExportScale === sc
                              ? 'bg-[#FFB800] text-[#09090B] border-[#FFB800]'
                              : 'border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200'
                          }`}
                        >
                          {sc}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      {lang === 'ar' ? 'صيغة التصدير' : 'Default Format'}
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['png', 'jpg'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => onChangeExportFormat(fmt)}
                          className={`min-h-[38px] rounded-xl font-mono text-xs font-bold uppercase border transition active:scale-[0.97] ${
                            defaultExportFormat === fmt
                              ? 'bg-[#FFB800] text-[#09090B] border-[#FFB800]'
                              : 'border-zinc-200 dark:border-white/10 text-zinc-700 dark:text-zinc-200'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onToggleSnap}
                    className="min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-white/10 flex items-center justify-between text-xs font-bold text-zinc-800 dark:text-zinc-200 transition active:scale-[0.98]"
                  >
                    <span>{lang === 'ar' ? 'المحاذاة المغناطيسية الذكية' : 'Magnetic Smart Guides'}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                        snapEnabled
                          ? 'bg-[#FFB800] text-[#09090B]'
                          : 'bg-zinc-200 dark:bg-white/10 text-zinc-500'
                      }`}
                    >
                      {snapEnabled ? (lang === 'ar' ? 'مفعّل' : 'ON') : (lang === 'ar' ? 'معطّل' : 'OFF')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleShowGrid}
                    className="min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-white/10 flex items-center justify-between text-xs font-bold text-zinc-800 dark:text-zinc-200 transition active:scale-[0.98]"
                  >
                    <span>{lang === 'ar' ? 'إظهار شبكة اللوحة افتراضياً' : 'Show Canvas Grid'}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                        showGrid
                          ? 'bg-[#FFB800] text-[#09090B]'
                          : 'bg-zinc-200 dark:bg-white/10 text-zinc-500'
                      }`}
                    >
                      {showGrid ? (lang === 'ar' ? 'مفعّل' : 'ON') : (lang === 'ar' ? 'معطّل' : 'OFF')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onTogglePalmRejection}
                    className="sm:col-span-2 min-h-[44px] px-3.5 rounded-xl border border-zinc-200 dark:border-white/10 flex items-center justify-between text-xs font-bold text-zinc-800 dark:text-zinc-200 transition active:scale-[0.98]"
                  >
                    <span>{t(lang, 'palmRejection')}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                        palmRejection
                          ? 'bg-[#FFB800] text-[#09090B]'
                          : 'bg-zinc-200 dark:bg-white/10 text-zinc-500'
                      }`}
                    >
                      {palmRejection ? (lang === 'ar' ? 'مفعّل' : 'ON') : (lang === 'ar' ? 'معطّل' : 'OFF')}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 3: Backup & Project Storage */}
        <div className={cardSurface}>
          <button
            type="button"
            aria-expanded={openSection === 'backup'}
            onClick={() => toggleSection('backup')}
            className="w-full min-h-[68px] px-4 py-3 flex items-center justify-between gap-3 text-start transition-transform duration-150 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#FFB800]/15 text-[#E59400] dark:text-[#FFB800] flex items-center justify-center shrink-0">
                <Database className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                  {lang === 'ar' ? 'النسخ الاحتياطي وإدارة المشاريع' : 'Backup & Project Storage'}
                </div>
                <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {backupSummary}
                </div>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                openSection === 'backup' ? 'rotate-180 text-[#FFB800]' : ''
              }`}
            />
          </button>

          <div
            aria-hidden={openSection !== 'backup'}
            inert={openSection !== 'backup' ? true : undefined}
            className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              openSection === 'backup'
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 pb-4 pt-2 border-t border-zinc-100 dark:border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={projects.length === 0}
                  onClick={onExportBackup}
                  className="min-h-[44px] px-4 rounded-xl bg-zinc-900 dark:bg-white/10 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-40 transition active:scale-[0.97]"
                >
                  <Download className="w-4 h-4 text-[#FFB800]" />
                  {t(lang, 'exportBackup')}
                </button>

                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".json,.tayf.json"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportBackup(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="min-h-[44px] px-4 rounded-xl border border-zinc-300 dark:border-white/15 text-zinc-800 dark:text-zinc-100 text-xs font-bold flex items-center justify-center gap-2 hover:border-[#FFB800] transition active:scale-[0.97]"
                >
                  <Upload className="w-4 h-4 text-[#FFB800]" />
                  {t(lang, 'importBackup')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Card 4: Updates, Install Center & About */}
        <div className={cardSurface}>
          <button
            type="button"
            aria-expanded={openSection === 'about'}
            onClick={() => toggleSection('about')}
            className="w-full min-h-[68px] px-4 py-3 flex items-center justify-between gap-3 text-start transition-transform duration-150 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-[#FFB800]/15 text-[#E59400] dark:text-[#FFB800] flex items-center justify-center shrink-0">
                <Info className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                  {lang === 'ar'
                    ? 'التحديثات ومركز التحميل وحول طَيف'
                    : 'Updates, Install Center & About'}
                </div>
                <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {t(lang, 'versionLine')}
                </div>
              </div>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                openSection === 'about' ? 'rotate-180 text-[#FFB800]' : ''
              }`}
            />
          </button>

          <div
            aria-hidden={openSection !== 'about'}
            inert={openSection !== 'about' ? true : undefined}
            className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              openSection === 'about'
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 pb-4 pt-2 border-t border-zinc-100 dark:border-white/[0.06] space-y-3">
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {lang === 'ar'
                    ? 'الإصدار الأول المستقر V1.0 يجمع محرك الطبقات، الفيكتور الهجين، أدوات التشكيل والخطوط العربية، وتعديل الصور الاحترافي مع حفظ كامل بدون إنترنت.'
                    : 'V1.0 combines multi-layer compositing, hybrid vector editing, Arabic typography studio, and non-destructive photo retouching 100% offline.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenDownloadCenter}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] text-xs font-extrabold flex items-center justify-center gap-2 transition active:scale-[0.97]"
                >
                  <Smartphone className="w-4 h-4" />
                  {t(lang, 'installCenterTitle')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Exact Ahmed's Paper V3.2 Footer Card adapted to Tayf Solar-Gold */}
      <footer
        data-testid="settings-mivra-footer"
        className="bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/[0.07] rounded-2xl p-5"
      >
        <div className="flex items-start gap-4">
          {/* Borderless 56x56 Solar-Gold Tayf Icon on Right Side (RTL start) */}
          <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0">
            <img
              src="/tayf-icon.png"
              alt="طَيف"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1 text-start">
            <h4 className="flex items-center gap-2 text-lg font-bold leading-tight">
              <span className="text-zinc-900 dark:text-white">Tayf</span>
              <span className="text-[#E59400] dark:text-[#FFB800] font-bold">V1.0</span>
            </h4>
            <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {lang === 'ar'
                ? 'من تطوير MIVRA (ميرفا) — استوديو تصميم جرافيكي وتعديل صور محلي بالكامل بدون سحابة أو تتبع.'
                : 'Crafted by MIVRA — A 100% local-first graphic design & photo studio with zero cloud tracking.'}
            </p>
          </div>
        </div>

        {/* Centered MIVRA Split-Leaf + 5 Square Pixels Emblem */}
        <div className="mt-5 flex flex-col items-center gap-1.5">
          <svg
            width="48"
            height="34"
            viewBox="0 0 64 44"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            {/* Left Half Split-Leaf */}
            <path
              d="M30 4.5C20.2 9.2 14 18.2 14 28.4C14 34.4 18.2 38.8 25 39.5H30V4.5Z"
              className="fill-zinc-900 dark:fill-white"
            />
            {/* Right Half Split-Leaf in Solar-Gold */}
            <path
              d="M32.5 4.5C39.8 8.1 44.4 14 45.6 21.2H40.2V26.4H45.6C44.9 32.8 40.8 38 34.2 39.5H32.5V4.5Z"
              fill="#FFB800"
            />
            {/* 5 Staggered Square Pixel Blocks Trailing Right Edge */}
            <rect x="46.5" y="12.5" width="4" height="4" rx="0.6" fill="#FFB800" />
            <rect x="52.2" y="17" width="3.6" height="3.6" rx="0.5" fill="#FFB800" />
            <rect x="47.2" y="21.5" width="4.2" height="4.2" rx="0.6" fill="#FFB800" />
            <rect x="53.4" y="25.5" width="3.6" height="3.6" rx="0.5" fill="#FFB800" />
            <rect x="46.2" y="29.6" width="3.8" height="3.8" rx="0.6" fill="#FFB800" />
          </svg>
          <span className="text-xs font-extrabold tracking-[0.24em] text-zinc-900 dark:text-white uppercase">
            MIVRA
          </span>
        </div>
      </footer>
    </div>
  );
};
