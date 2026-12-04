import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FolderKanban,
  LayoutTemplate,
  Plus,
  RefreshCw,
  Settings,
  Shapes,
} from 'lucide-react';
import {
  AssetItemRecord,
  CustomFontRecord,
  HomeTab,
  Language,
  SavedPaletteRecord,
  TayfProject,
  ThemeMode,
} from '../../types/tayf';
import { t } from '../../utils/i18n';
import { AssetsTab } from './AssetsTab';
import { ProjectsTab } from './ProjectsTab';
import { SettingsTab } from './SettingsTab';
import { TemplatesTab } from './TemplatesTab';

interface HomeShellProps {
  activeTab: HomeTab;
  onChangeTab: (tab: HomeTab) => void;
  lang: Language;
  theme: ThemeMode;
  isStandalone: boolean;
  projects: TayfProject[];
  fonts: CustomFontRecord[];
  palettes: SavedPaletteRecord[];
  assets: AssetItemRecord[];
  onRefreshSync: () => Promise<void>;
  onOpenDownloadCenter: () => void;
  onOpenProject: (project: TayfProject) => void;
  onCreateProject: (opts?: {
    name?: string;
    width?: number;
    height?: number;
    slideCount?: number;
    unit?: 'px' | 'cm';
  }) => void;
  onDuplicateProject: (project: TayfProject) => void;
  onRenameProject: (projectId: string, newName: string) => void;
  onDeleteProjects: (ids: string[]) => void;
  onExportProjectFile: (project: TayfProject) => void;
  onImportFont: (font: CustomFontRecord) => void;
  onDeleteFont: (id: string) => void;
  onAddPalette: (pal: SavedPaletteRecord) => void;
  onDeletePalette: (id: string) => void;
  onAddAsset: (ast: AssetItemRecord) => void;
  onDeleteAsset: (id: string) => void;
  onStartProjectWithAsset: (ast: AssetItemRecord) => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeTheme: (theme: ThemeMode) => void;
  defaultExportScale: 1 | 2 | 3;
  defaultExportFormat: 'png' | 'jpg';
  showGrid: boolean;
  snapEnabled: boolean;
  palmRejection: boolean;
  onChangeExportScale: (scale: 1 | 2 | 3) => void;
  onChangeExportFormat: (format: 'png' | 'jpg') => void;
  onToggleShowGrid: () => void;
  onToggleSnap: () => void;
  onTogglePalmRejection: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const HomeShell: React.FC<HomeShellProps> = (props) => {
  const { activeTab, onChangeTab, lang, isStandalone } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fabCollapsed, setFabCollapsed] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // Bounded 68px Pull-to-Sync state
  const [pullY, setPullY] = useState(0);
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'done'>('idle');
  const pullStartYRef = useRef<number | null>(null);
  const scrollIdleTimerRef = useRef<number | null>(null);

  // Hide bottom tab bar when virtual keyboard opens on mobile (ignore orientation width flips)
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    let baseHeight = vv.height;
    let lastWidth = window.innerWidth;
    const onResize = () => {
      const currentWidth = window.innerWidth;
      if (Math.abs(currentWidth - lastWidth) > 20) {
        lastWidth = currentWidth;
        baseHeight = vv.height;
        setKeyboardOpen(false);
        return;
      }
      baseHeight = Math.max(baseHeight, vv.height);
      const ratio = vv.height / Math.max(1, baseHeight);
      setKeyboardOpen(ratio < 0.72 && currentWidth < 900);
    };
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  const handleScroll = () => {
    setFabCollapsed(true);
    if (scrollIdleTimerRef.current) window.clearTimeout(scrollIdleTimerRef.current);
    scrollIdleTimerRef.current = window.setTimeout(() => {
      setFabCollapsed(false);
    }, 400);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (scrollRef.current && scrollRef.current.scrollTop <= 2) {
      pullStartYRef.current = e.touches[0].clientY;
    } else {
      pullStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pullStartYRef.current === null || syncState === 'syncing') return;
    const delta = e.touches[0].clientY - pullStartYRef.current;
    if (delta > 0) {
      setPullY(Math.min(68, delta * 0.5));
    }
  };

  const handleTouchEnd = async () => {
    if (pullY >= 46 && syncState !== 'syncing') {
      setSyncState('syncing');
      setPullY(54);
      await props.onRefreshSync();
      setSyncState('done');
      window.setTimeout(() => {
        setPullY(0);
        setSyncState('idle');
      }, 650);
    } else {
      setPullY(0);
    }
    pullStartYRef.current = null;
  };

  const tabs: Array<{ id: HomeTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'projects', label: t(lang, 'tabProjects'), icon: FolderKanban },
    { id: 'templates', label: t(lang, 'tabTemplates'), icon: LayoutTemplate },
    { id: 'assets', label: t(lang, 'tabAssets'), icon: Shapes },
    { id: 'settings', label: t(lang, 'tabSettings'), icon: Settings },
  ];

  return (
    <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-[var(--tayf-bg)]">
      {/* Compact Header with iOS Safari Top Safe-Area Backing & Clearance */}
      <header className="tayf-app-header shrink-0 border-b border-[var(--tayf-border)] bg-[var(--tayf-surface)] flex items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl overflow-hidden shrink-0">
            <img
              src="/tayf-icon.png"
              alt="طَيف"
              className="w-full h-full object-cover"
            />
          </div>
          <span className="text-base font-extrabold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap shrink-0">
            {t(lang, 'appFull')}
          </span>
        </div>

        {/* Desktop & Wide Tablet Inline Navigation */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-2">
          {tabs.map((tb) => {
            const active = activeTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => onChangeTab(tb.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition ${
                  active
                    ? 'bg-[#FFB800] text-[#09090B]'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-white/10'
                }`}
              >
                {tb.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {!isStandalone && (
            <button
              type="button"
              onClick={props.onOpenDownloadCenter}
              aria-label={t(lang, 'installCenterTitle')}
              className="min-h-[40px] px-3 rounded-xl border border-zinc-200 dark:border-white/15 text-xs font-bold text-zinc-800 dark:text-zinc-100 hover:border-[#FFB800] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
            >
              <Download className="w-4 h-4 text-[#FFB800]" />
              <span className="hidden sm:inline">{lang === 'ar' ? 'تثبيت' : 'Install'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Bounded 68px Pull-to-Sync Pill */}
      {(pullY > 6 || syncState !== 'idle') && (
        <div
          style={{ height: `${Math.min(68, Math.max(36, pullY))}px` }}
          className="shrink-0 flex items-center justify-center transition-all duration-150 overflow-hidden"
        >
          <div className="px-4 py-1.5 rounded-full bg-[#FFB800] text-[#09090B] text-xs font-bold flex items-center gap-2 shadow">
            <RefreshCw className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
            <span>
              {syncState === 'syncing'
                ? t(lang, 'syncing')
                : syncState === 'done'
                  ? t(lang, 'synced')
                  : t(lang, 'pullToSync')}
            </span>
          </div>
        </div>
      )}

      {/* Main Scrollable Content */}
      <main
        ref={scrollRef}
        onScroll={handleScroll}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar safe-px pt-5"
      >
        <div key={activeTab} className="max-w-6xl mx-auto tayf-tab-enter">
          {activeTab === 'projects' && (
            <ProjectsTab
              projects={props.projects}
              lang={lang}
              onOpenProject={props.onOpenProject}
              onCreateBlank={() => props.onCreateProject()}
              onDuplicateProject={props.onDuplicateProject}
              onRenameProject={props.onRenameProject}
              onDeleteProjects={props.onDeleteProjects}
              onExportProjectFile={props.onExportProjectFile}
            />
          )}
          {activeTab === 'templates' && (
            <TemplatesTab
              lang={lang}
              onCreateProject={(opts) => props.onCreateProject(opts)}
            />
          )}
          {activeTab === 'assets' && (
            <AssetsTab
              lang={lang}
              fonts={props.fonts}
              palettes={props.palettes}
              assets={props.assets}
              onImportFont={props.onImportFont}
              onDeleteFont={props.onDeleteFont}
              onAddPalette={props.onAddPalette}
              onDeletePalette={props.onDeletePalette}
              onAddAsset={props.onAddAsset}
              onDeleteAsset={props.onDeleteAsset}
              onStartProjectWithAsset={props.onStartProjectWithAsset}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsTab
              lang={lang}
              theme={props.theme}
              projects={props.projects}
              fontsCount={props.fonts.length}
              assetsCount={props.assets.length}
              defaultExportScale={props.defaultExportScale}
              defaultExportFormat={props.defaultExportFormat}
              showGrid={props.showGrid}
              snapEnabled={props.snapEnabled}
              palmRejection={props.palmRejection}
              onChangeLanguage={props.onChangeLanguage}
              onChangeTheme={props.onChangeTheme}
              onChangeExportScale={props.onChangeExportScale}
              onChangeExportFormat={props.onChangeExportFormat}
              onToggleShowGrid={props.onToggleShowGrid}
              onToggleSnap={props.onToggleSnap}
              onTogglePalmRejection={props.onTogglePalmRejection}
              onOpenDownloadCenter={props.onOpenDownloadCenter}
              onExportBackup={props.onExportBackup}
              onImportBackup={props.onImportBackup}
            />
          )}
        </div>
      </main>

      {/* Solar-Yellow "+ تصميم جديد" FAB — Strictly visible ONLY on Projects tab */}
      {!keyboardOpen && activeTab === 'projects' && (
        <button
          type="button"
          onClick={() => props.onCreateProject()}
          aria-label={t(lang, 'newDesign')}
          className={`fixed z-40 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 end-[max(1.25rem,env(safe-area-inset-right))] h-12 rounded-full bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-extrabold text-sm shadow-[0_8px_28px_rgba(255,184,0,0.38)] flex items-center justify-center transition-all duration-150 active:scale-[0.97] ${
            fabCollapsed ? 'w-12 px-0' : 'px-5 gap-2'
          }`}
        >
          <Plus className="w-5 h-5 shrink-0" />
          {!fabCollapsed && <span className="whitespace-nowrap">{t(lang, 'newDesign')}</span>}
        </button>
      )}

      {/* Sleek 4-Tab Bottom Navigation Bar (Mobile / Tablet Portrait & Landscape, hides on keyboard) */}
      {!keyboardOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="tayf-bottom-nav md:hidden shrink-0 safe-pb bg-[var(--tayf-surface)]/95 backdrop-blur-md border-t border-[var(--tayf-border)] grid grid-cols-4 items-center z-30"
        >
          {tabs.map((tb) => {
            const Icon = tb.icon;
            const active = activeTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => onChangeTab(tb.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition ${
                  active ? 'text-[#E59400] dark:text-[#FFB800]' : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-bold tracking-tight whitespace-nowrap">
                  {tb.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
};
