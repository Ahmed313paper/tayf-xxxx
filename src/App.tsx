import { useCallback, useEffect, useRef, useState } from 'react';
import { DownloadCenterModal, usePWAInstallPrompt } from './components/DownloadCenterModal';
import { FontsManagerPage } from './components/FontsManagerPage';
import { HomeShell } from './components/home/HomeShell';
import { LaunchSplash } from './components/LaunchSplash';
import { ExportModal } from './components/studio/ExportModal';
import { StudioWorkspace } from './components/studio/StudioWorkspace';
import { useAndroidBackGuard, useBackDismiss } from './hooks/useAndroidBackGuard';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  deleteAsset,
  deletePalette,
  deleteProject,
  getSettings,
  listAssets,
  listPalettes,
  listProjects,
  saveAsset,
  savePalette,
  saveProject,
  saveSettings,
  seedInitialWorkspaceIfEmpty,
} from './db/tayfDb';
import { generateProjectThumbnail } from './engine/renderEngine';
import { createDefaultVectorData } from './engine/vector/shapes';
import {
  AppSettings,
  AssetItemRecord,
  CustomFontRecord,
  HomeTab,
  Language,
  Layer,
  SavedPaletteRecord,
  TayfProject,
  ThemeMode,
} from './types/tayf';
import {
  deleteStoredCustomFont,
  listStoredCustomFonts,
  registerAllStoredFontFaces,
} from './utils/fontStorage';
import { t } from './utils/i18n';
import { parseTayfProject, serializeTayfProject } from './utils/projectSerializer';

export default function App() {
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return false;
    try {
      if (sessionStorage.getItem('tayf_splash_shown') === '1') return false;
      sessionStorage.setItem('tayf_splash_shown', '1');
      return true;
    } catch {
      return false;
    }
  });

  const [settings, setSettings] = useState<AppSettings>({
    id: 'preferences',
    language: 'ar',
    theme: 'dark',
    showGrid: false,
    snapEnabled: true,
    palmRejection: true,
    defaultFontFamily: 'IBM Plex Sans Arabic',
    defaultExportScale: 2,
    defaultExportFormat: 'png',
  });

  const [activeTab, setActiveTab] = useState<HomeTab>('projects');
  const [projects, setProjects] = useState<TayfProject[]>([]);
  const [fonts, setFonts] = useState<CustomFontRecord[]>([]);
  const [palettes, setPalettes] = useState<SavedPaletteRecord[]>([]);
  const [assets, setAssets] = useState<AssetItemRecord[]>([]);
  const [activeProject, setActiveProject] = useState<TayfProject | null>(null);
  const [exportModalProject, setExportModalProject] = useState<TayfProject | null>(null);
  const [downloadCenterOpen, setDownloadCenterOpen] = useState(false);
  const [fontsManagerOpen, setFontsManagerOpen] = useState(false);
  const [deletedUndoStack, setDeletedUndoStack] = useState<TayfProject[] | null>(null);
  const studioExitRef = useRef<(() => void) | null>(null);

  useBackDismiss(fontsManagerOpen, () => setFontsManagerOpen(false), 96, 'fonts-manager');
  useBackDismiss(downloadCenterOpen, () => setDownloadCenterOpen(false), 95, 'download-center');
  useBackDismiss(!!exportModalProject, () => setExportModalProject(null), 90, 'home-export');

  const { showExitToast } = useAndroidBackGuard({
    isInCanvas: !!activeProject,
    onExitCanvas: () => {
      if (studioExitRef.current) {
        studioExitRef.current();
      } else {
        setActiveProject(null);
      }
    },
  });

  const { canPromptPWA, isStandalone, triggerInstall } = usePWAInstallPrompt();

  // Migrate any legacy 'oled'/'studio' cached theme string in localStorage
  useEffect(() => {
    try {
      const legacy = localStorage.getItem('tayf_theme');
      if (legacy === 'oled' || legacy === 'studio') {
        localStorage.setItem('tayf_theme', 'dark');
      }
    } catch {
      // ignore
    }
  }, []);

  // Dynamically sync <meta name="theme-color">, color-scheme, root background, dark/light class, and RTL/LTR
  useEffect(() => {
    const html = document.documentElement;
    html.lang = settings.language;
    html.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    html.classList.remove('dark', 'theme-oled', 'theme-studio');

    const isDark = settings.theme !== 'light';
    const themeColor = isDark ? '#000000' : '#F5F5F7';
    if (isDark) {
      html.classList.add('dark');
      html.style.colorScheme = 'dark';
    } else {
      html.style.colorScheme = 'light';
    }

    document.body.style.backgroundColor = themeColor;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', themeColor);

    if (isStandalone) {
      html.dataset.standalone = 'true';
    } else {
      delete html.dataset.standalone;
    }
  }, [isStandalone, settings.language, settings.theme]);

  const loadWorkspaceData = useCallback(async () => {
    await seedInitialWorkspaceIfEmpty();
    const [loadedSettings, loadedProjects, loadedFonts, loadedPalettes, loadedAssets] =
      await Promise.all([
        getSettings(),
        listProjects(),
        listStoredCustomFonts(),
        listPalettes(),
        listAssets(),
      ]);

    setSettings(loadedSettings);
    setPalettes(loadedPalettes);
    setAssets(loadedAssets);

    await registerAllStoredFontFaces(loadedFonts);
    setFonts(loadedFonts);

    // Ensure starter projects have live rendered thumbnails
    const hydratedProjects: TayfProject[] = [];
    for (const p of loadedProjects) {
      if (!p.thumbnailDataUrl) {
        try {
          const thumb = await generateProjectThumbnail(p);
          const withThumb = { ...p, thumbnailDataUrl: thumb };
          await saveProject(withThumb);
          hydratedProjects.push(withThumb);
        } catch {
          hydratedProjects.push(p);
        }
      } else {
        hydratedProjects.push(p);
      }
    }
    setProjects(hydratedProjects);
  }, []);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  const updateAppSettings = async (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    await saveSettings(next);
  };

  const handleCreateProject = async (opts?: {
    name?: string;
    width?: number;
    height?: number;
    slideCount?: number;
    unit?: 'px' | 'cm';
  }) => {
    const now = Date.now();
    const newProj: TayfProject = {
      id: `proj_${now}`,
      name:
        opts?.name ||
        (settings.language === 'ar'
          ? `تصميم جديد ${projects.length + 1}`
          : `New Design ${projects.length + 1}`),
      createdAt: now,
      updatedAt: now,
      width: opts?.width ?? 1080,
      height: opts?.height ?? 1080,
      slideCount: opts?.slideCount ?? 1,
      activeSlideIndex: 0,
      unit: opts?.unit ?? 'px',
      background: { type: 'solid', color: '#101014' },
      layers: [],
    };
    await saveProject(newProj);
    setProjects((prev) => [newProj, ...prev]);
    setActiveProject(newProj);
  };

  const handleDuplicateProject = async (proj: TayfProject) => {
    const now = Date.now();
    const copy: TayfProject = {
      ...JSON.parse(JSON.stringify(proj)),
      id: `proj_${now}`,
      name: `${proj.name} (${settings.language === 'ar' ? 'نسخة' : 'Copy'})`,
      createdAt: now,
      updatedAt: now,
    };
    await saveProject(copy);
    setProjects((prev) => [copy, ...prev]);
  };

  const handleRenameProject = async (id: string, newName: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target) return;
    const updated = { ...target, name: newName, updatedAt: Date.now() };
    await saveProject(updated);
    setProjects((prev) => prev.map((p) => (p.id === id ? updated : p)));
  };

  const handleDeleteProjects = async (ids: string[]) => {
    const idSet = new Set(ids);
    const removed = projects.filter((p) => idSet.has(p.id));
    for (const id of ids) {
      await deleteProject(id);
    }
    setProjects((prev) => prev.filter((p) => !idSet.has(p.id)));
    setDeletedUndoStack(removed);
    window.setTimeout(() => {
      setDeletedUndoStack((curr) => (curr === removed ? null : curr));
    }, 5000);
  };

  const handleUndoDelete = async () => {
    if (!deletedUndoStack) return;
    for (const proj of deletedUndoStack) {
      await saveProject(proj);
    }
    setProjects((prev) => [...deletedUndoStack, ...prev].sort((a, b) => b.updatedAt - a.updatedAt));
    setDeletedUndoStack(null);
  };

  const handleStartProjectWithAsset = async (asset: AssetItemRecord) => {
    const now = Date.now();
    const size = 420;
    const layer: Layer =
      asset.kind === 'svg' && asset.svgMarkup
        ? {
            id: `lyr_${now}`,
            name: asset.name,
            type: 'vector',
            x: 330,
            y: 330,
            width: size,
            height: size,
            rotation: 0,
            opacity: 100,
            visible: true,
            locked: false,
            blendMode: 'normal',
            vector: {
              ...createDefaultVectorData('svg', size, size),
              shapeKind: 'svg',
              svgMarkup: asset.svgMarkup,
              svgViewBox: { w: asset.width, h: asset.height },
            },
          }
        : {
            id: `lyr_${now}`,
            name: asset.name,
            type: 'image',
            x: 330,
            y: 330,
            width: size,
            height: size,
            rotation: 0,
            opacity: 100,
            visible: true,
            locked: false,
            blendMode: 'normal',
            image: {
              assetId: asset.id,
              dataUrl: asset.dataUrl,
              naturalWidth: asset.width,
              naturalHeight: asset.height,
              crop: { x: 0, y: 0, w: 1, h: 1, aspect: 'Free' },
              adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
              selectiveColor: { enabled: false, targetHue: 42, hueTolerance: 28, brushMode: false },
            },
          };

    const newProj: TayfProject = {
      id: `proj_${now}`,
      name: asset.name,
      createdAt: now,
      updatedAt: now,
      width: 1080,
      height: 1080,
      slideCount: 1,
      activeSlideIndex: 0,
      unit: 'px',
      background: { type: 'solid', color: '#101014' },
      layers: [layer],
    };
    await saveProject(newProj);
    setProjects((prev) => [newProj, ...prev]);
    setActiveProject(newProj);
  };

  const handleExportBackup = () => {
    const target = projects[0];
    if (!target) return;
    const json = serializeTayfProject(target);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${target.name || 'tayf_backup'}.tayf.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const imported = parseTayfProject(text);
      await saveProject(imported);
      setProjects((prev) => [imported, ...prev]);
      setActiveTab('projects');
    } catch {
      // ignore invalid file silently
    }
  };

  return (
    <>
      {showSplash && (
        <LaunchSplash lang={settings.language} onFinish={() => setShowSplash(false)} />
      )}

      {activeProject ? (
        <StudioWorkspace
          project={activeProject}
          lang={settings.language}
          customFonts={fonts}
          palettes={palettes}
          showGrid={settings.showGrid}
          snapEnabled={settings.snapEnabled}
          palmRejection={settings.palmRejection}
          onToggleGridSnap={() =>
            updateAppSettings({
              showGrid: !settings.showGrid,
              snapEnabled: !settings.showGrid ? true : settings.snapEnabled,
            })
          }
          onToggleSnap={() => updateAppSettings({ snapEnabled: !settings.snapEnabled })}
          onTogglePalmRejection={() => updateAppSettings({ palmRejection: !settings.palmRejection })}
          onAutoEngagePalmRejection={() => {
            if (!settings.palmRejection) updateAppSettings({ palmRejection: true });
          }}
          onSaveProject={async (proj) => {
            await saveProject(proj);
            setProjects((prev) => prev.map((p) => (p.id === proj.id ? proj : p)));
          }}
          onSavePalette={async (pal) => {
            await savePalette(pal);
            setPalettes((prev) => [pal, ...prev]);
          }}
          onOpenFontsManager={() => setFontsManagerOpen(true)}
          onRegisterBackExit={(fn) => {
            studioExitRef.current = fn;
          }}
          onExitStudio={async (latest) => {
            await saveProject(latest);
            setProjects((prev) =>
              prev.map((p) => (p.id === latest.id ? latest : p)).sort((a, b) => b.updatedAt - a.updatedAt),
            );
            setActiveProject(null);
          }}
        />
      ) : (
        <HomeShell
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          lang={settings.language}
          theme={settings.theme}
          isStandalone={isStandalone}
          projects={projects}
          fonts={fonts}
          palettes={palettes}
          assets={assets}
          onRefreshSync={loadWorkspaceData}
          onOpenDownloadCenter={() => setDownloadCenterOpen(true)}
          onOpenProject={(proj) => setActiveProject(proj)}
          onCreateProject={handleCreateProject}
          onDuplicateProject={handleDuplicateProject}
          onRenameProject={handleRenameProject}
          onDeleteProjects={handleDeleteProjects}
          onExportProjectFile={(proj) => setExportModalProject(proj)}
          onOpenFontsManager={() => setFontsManagerOpen(true)}
          onAddPalette={async (pal) => {
            await savePalette(pal);
            setPalettes((prev) => [pal, ...prev]);
          }}
          onDeletePalette={async (id) => {
            await deletePalette(id);
            setPalettes((prev) => prev.filter((p) => p.id !== id));
          }}
          onAddAsset={async (ast) => {
            await saveAsset(ast);
            setAssets((prev) => [ast, ...prev]);
          }}
          onDeleteAsset={async (id) => {
            await deleteAsset(id);
            setAssets((prev) => prev.filter((a) => a.id !== id));
          }}
          onStartProjectWithAsset={handleStartProjectWithAsset}
          onChangeLanguage={(language: Language) => updateAppSettings({ language })}
          onChangeTheme={(theme: ThemeMode) => updateAppSettings({ theme })}
          defaultExportScale={settings.defaultExportScale}
          defaultExportFormat={settings.defaultExportFormat}
          showGrid={settings.showGrid}
          snapEnabled={settings.snapEnabled}
          palmRejection={settings.palmRejection}
          onChangeExportScale={(defaultExportScale) => updateAppSettings({ defaultExportScale })}
          onChangeExportFormat={(defaultExportFormat) => updateAppSettings({ defaultExportFormat })}
          onToggleShowGrid={() => updateAppSettings({ showGrid: !settings.showGrid })}
          onToggleSnap={() => updateAppSettings({ snapEnabled: !settings.snapEnabled })}
          onTogglePalmRejection={() => updateAppSettings({ palmRejection: !settings.palmRejection })}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
        />
      )}

      {/* Undo Delete Toast */}
      {deletedUndoStack && (
        <div
          role="status"
          className="fixed bottom-20 start-1/2 -translate-x-1/2 z-50 rounded-2xl bg-[#09090B] text-white border border-white/15 px-4 py-2.5 shadow-2xl flex items-center gap-3 text-xs font-bold"
        >
          <span>{t(settings.language, 'deletedUndo')}</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="px-3 py-1 rounded-xl bg-[#FFB800] text-[#09090B] font-extrabold"
          >
            {t(settings.language, 'undo')}
          </button>
        </div>
      )}

      <DownloadCenterModal
        open={downloadCenterOpen}
        onClose={() => setDownloadCenterOpen(false)}
        lang={settings.language}
        canPromptPWA={canPromptPWA}
        isStandalone={isStandalone}
        onInstallPWA={triggerInstall}
      />

      {exportModalProject && (
        <ExportModal
          open={!!exportModalProject}
          onClose={() => setExportModalProject(null)}
          lang={settings.language}
          project={exportModalProject}
        />
      )}

      <FontsManagerPage
        open={fontsManagerOpen}
        onClose={() => setFontsManagerOpen(false)}
        lang={settings.language}
        customFonts={fonts}
        onFontsAdded={(added) => {
          setFonts((prev) => [...added, ...prev]);
        }}
        onDeleteFont={async (id) => {
          await deleteStoredCustomFont(id);
          setFonts((prev) => prev.filter((f) => f.id !== id));
        }}
      />

      {showExitToast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="android-exit-toast"
          className="fixed bottom-[calc(8.75rem+env(safe-area-inset-bottom,0px))] md:bottom-8 left-1/2 -translate-x-1/2 z-[150] rounded-full bg-[#09090B]/95 text-white border border-white/15 px-5 py-2.5 shadow-2xl text-xs font-bold whitespace-nowrap pointer-events-none tayf-pop-enter"
        >
          {settings.language === 'ar'
            ? 'اسحب للخلف مرة أخرى للخروج'
            : 'Swipe back again to exit'}
        </div>
      )}
    </>
  );
}
