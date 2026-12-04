import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Eye,
  Grid,
  Layers,
  Lock,
  MoreVertical,
  PenTool,
  Redo2,
  Undo2,
} from 'lucide-react';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_TEXT_STYLE,
  saveSmartObject,
} from '../../db/tayfDb';
import { CanvasViewport } from '../../engine/CanvasViewport';
import { generateProjectThumbnail } from '../../engine/renderEngine';
import {
  createDefaultVectorData,
  recomputeTightBezierBounds,
  sanitizeAndParseSvg,
} from '../../engine/vector/shapes';
import { useBackDismiss } from '../../hooks/useAndroidBackGuard';
import { useStudioShortcuts } from '../../hooks/useStudioShortcuts';
import {
  CustomFontRecord,
  GlobalAdjustments,
  Language,
  Layer,
  SavedPaletteRecord,
  StudioToolMode,
  TayfProject,
  VectorShapeKind,
} from '../../types/tayf';
import { t } from '../../utils/i18n';
import {
  computeCenteredLayerBox,
  resolveDockTabForLayer,
  resolveToolModeOnLayerSelect,
  resolveToolModeOnTabChange,
  StudioDockTab,
} from '../../utils/studioDock';
import {
  CropStudioConfirmResult,
  CropStudioInput,
  ImageCropStudioModal,
} from '../ImageCropStudioModal';
import { ExportModal } from './ExportModal';
import { LayersDrawer } from './LayersDrawer';
import { ShortcutsModal } from './ShortcutsModal';
import { StudioBottomDock } from './StudioBottomDock';

interface StudioWorkspaceProps {
  project: TayfProject;
  lang: Language;
  customFonts: CustomFontRecord[];
  palettes: SavedPaletteRecord[];
  showGrid: boolean;
  snapEnabled: boolean;
  palmRejection: boolean;
  onToggleGridSnap: () => void;
  onToggleSnap: () => void;
  onTogglePalmRejection: () => void;
  onAutoEngagePalmRejection: () => void;
  onSaveProject: (project: TayfProject) => void;
  onSavePalette: (pal: SavedPaletteRecord) => void;
  onExitStudio: (latestProject: TayfProject) => void;
  onRegisterBackExit?: (fn: (() => void) | null) => void;
  onOpenFontsManager?: () => void;
}

export const StudioWorkspace: React.FC<StudioWorkspaceProps> = ({
  project: initialProject,
  lang,
  customFonts,
  palettes,
  showGrid,
  snapEnabled,
  palmRejection,
  onToggleGridSnap,
  onToggleSnap,
  onTogglePalmRejection,
  onAutoEngagePalmRejection,
  onSaveProject,
  onSavePalette,
  onExitStudio,
  onRegisterBackExit,
  onOpenFontsManager,
}) => {
  const [project, setProject] = useState<TayfProject>(initialProject);
  const [history, setHistory] = useState<TayfProject[]>([initialProject]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const initialSelected = initialProject.layers[initialProject.layers.length - 1] ?? null;
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(initialSelected?.id ?? null);
  const [activeDockTab, setActiveDockTab] = useState<StudioDockTab>(
    () => resolveDockTabForLayer(initialSelected) ?? 'text',
  );
  const [layersOpen, setLayersOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [studioMenuOpen, setStudioMenuOpen] = useState(false);
  const [isCanvasLocked, setIsCanvasLocked] = useState(false);
  const [cleanPreview, setCleanPreview] = useState(false);
  const [saveToast, setSaveToast] = useState(false);
  const [zoomCommand, setZoomCommand] = useState<{ type: 'in' | 'out' | 'fit' | '100'; seq: number } | null>(null);
  const [cropStudioInput, setCropStudioInput] = useState<CropStudioInput | null>(null);
  const [openCanvasSizeSeq, setOpenCanvasSizeSeq] = useState(0);
  const clipboardLayerRef = useRef<Layer | null>(null);
  const studioMenuRef = useRef<HTMLDivElement>(null);
  const [toolMode, setToolMode] = useState<StudioToolMode>('select');
  const [brushSize, setBrushSize] = useState(36);
  const [brushFeather, setBrushFeather] = useState(40);
  const [magicTolerance, setMagicTolerance] = useState(42);
  const [drawSize, setDrawSize] = useState(10);
  const [drawColor, setDrawColor] = useState('#FFB800');
  const [drawSmoothing, setDrawSmoothing] = useState(55);
  const [focusSlideIndex, setFocusSlideIndex] = useState(initialProject.activeSlideIndex || 0);

  const selectedLayer = project.layers.find((l) => l.id === selectedLayerId) ?? null;

  // Smart Canvas-to-Dock Auto-Sync when active selection changes
  useEffect(() => {
    if (!selectedLayer) return;
    const targetTab = resolveDockTabForLayer(selectedLayer);
    if (targetTab) {
      setActiveDockTab(targetTab);
    }
  }, [selectedLayer?.id]);

  const handleSelectLayerFromCanvasOrDrawer = useCallback(
    (id: string | null) => {
      setSelectedLayerId(id);
      if (id) {
        const found = project.layers.find((l) => l.id === id);
        const tab = resolveDockTabForLayer(found);
        if (tab) {
          setActiveDockTab(tab);
        }
        const nextMode = resolveToolModeOnLayerSelect(toolMode, found);
        if (nextMode !== toolMode) {
          setToolMode(nextMode);
        }
      } else {
        setToolMode('select');
      }
    },
    [project.layers, toolMode],
  );

  useEffect(() => {
    if (!studioMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (studioMenuRef.current?.contains(e.target as Node)) return;
      setStudioMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStudioMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [studioMenuOpen]);

  // Commit history & persist to IndexedDB
  const commitProjectChange = useCallback(
    (nextProj: TayfProject, recordHistory = true) => {
      setProject(nextProj);
      if (recordHistory) {
        setHistory((prev) => {
          const sliced = prev.slice(0, historyIndex + 1);
          const nextHist = [...sliced, nextProj].slice(-30);
          setHistoryIndex(nextHist.length - 1);
          return nextHist;
        });
        onSaveProject(nextProj);
      }
    },
    [historyIndex, onSaveProject],
  );

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    const prevProj = history[historyIndex - 1];
    setHistoryIndex(historyIndex - 1);
    setProject(prevProj);
    onSaveProject(prevProj);
  }, [history, historyIndex, onSaveProject]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextProj = history[historyIndex + 1];
    setHistoryIndex(historyIndex + 1);
    setProject(nextProj);
    onSaveProject(nextProj);
  }, [history, historyIndex, onSaveProject]);

  const handleUpdateLayer = useCallback(
    (layerId: string, patch: Partial<Layer>, commit = true) => {
      const nextLayers = project.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l));
      commitProjectChange({ ...project, layers: nextLayers }, commit);
    },
    [commitProjectChange, project],
  );

  const handleSetToolMode = useCallback(
    (nextMode: StudioToolMode) => {
      if (toolMode === 'node-edit' && nextMode !== 'node-edit' && selectedLayer?.type === 'vector') {
        const tightPatch = recomputeTightBezierBounds(selectedLayer);
        if (tightPatch) {
          handleUpdateLayer(selectedLayer.id, tightPatch, true);
        }
      }
      if (nextMode === 'freehand' || nextMode === 'pen') {
        setSelectedLayerId(null);
      }
      setToolMode(nextMode);
    },
    [handleUpdateLayer, selectedLayer, toolMode],
  );

  const handleAddLayer = useCallback(
    (layer: Layer) => {
      const nextLayers = [...project.layers, layer];
      if (toolMode !== 'freehand' && toolMode !== 'pen') {
        setSelectedLayerId(layer.id);
      }
      commitProjectChange({ ...project, layers: nextLayers }, true);
    },
    [commitProjectChange, project, toolMode],
  );

  const handleDuplicateLayer = useCallback(
    (layerId: string) => {
      const target = project.layers.find((l) => l.id === layerId);
      if (!target) return;
      const clone: Layer = {
        ...JSON.parse(JSON.stringify(target)),
        id: `lyr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${target.name} +`,
        x: target.x + 28,
        y: target.y + 28,
      };
      const idx = project.layers.findIndex((l) => l.id === layerId);
      const nextLayers = [...project.layers];
      nextLayers.splice(idx + 1, 0, clone);
      setSelectedLayerId(clone.id);
      commitProjectChange({ ...project, layers: nextLayers }, true);
    },
    [commitProjectChange, project],
  );

  const handleDeleteLayer = useCallback(
    (layerId: string) => {
      const nextLayers = project.layers.filter((l) => l.id !== layerId);
      if (selectedLayerId === layerId) {
        setSelectedLayerId(nextLayers[nextLayers.length - 1]?.id ?? null);
      }
      commitProjectChange({ ...project, layers: nextLayers }, true);
    },
    [commitProjectChange, project, selectedLayerId],
  );

  const handleReorderLayer = useCallback(
    (layerId: string, direction: 'up' | 'down') => {
      const idx = project.layers.findIndex((l) => l.id === layerId);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= project.layers.length) return;
      const nextLayers = [...project.layers];
      const [item] = nextLayers.splice(idx, 1);
      nextLayers.splice(targetIdx, 0, item);
      commitProjectChange({ ...project, layers: nextLayers }, true);
    },
    [commitProjectChange, project],
  );

  const handleMergeDown = useCallback(
    (layerId: string) => {
      const idx = project.layers.findIndex((l) => l.id === layerId);
      if (idx <= 0) return;
      const top = project.layers[idx];
      const bottom = project.layers[idx - 1];
      const nextLayers = project.layers.filter((l) => l.id !== top.id).map((l) =>
        l.id === bottom.id ? { ...l, name: `${bottom.name} + ${top.name}` } : l,
      );
      setSelectedLayerId(bottom.id);
      commitProjectChange({ ...project, layers: nextLayers }, true);
    },
    [commitProjectChange, project],
  );

  const handleToggleGroup = useCallback(
    (layerId: string) => {
      const target = project.layers.find((l) => l.id === layerId);
      if (!target) return;
      const groupId = target.groupId ? null : `grp_${Date.now()}`;
      handleUpdateLayer(layerId, { groupId }, true);
    },
    [handleUpdateLayer, project.layers],
  );

  const addTextLayer = useCallback(() => {
    handleSetToolMode('select');
    const w = Math.min(720, Math.round(project.width * 0.75));
    const h = 160;
    const box = computeCenteredLayerBox(project.width, project.height, focusSlideIndex, w, h);
    const newLayer: Layer = {
      id: `lyr_${Date.now()}`,
      name: lang === 'ar' ? 'نص جديد' : 'New Text',
      type: 'text',
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      rotation: 0,
      opacity: 100,
      visible: true,
      locked: false,
      blendMode: 'normal',
      text: lang === 'ar' ? 'نص إبداعي من طَيف' : 'Tayf Creative Title',
      textStyle: { ...DEFAULT_TEXT_STYLE },
    };
    handleAddLayer(newLayer);
  }, [focusSlideIndex, handleAddLayer, handleSetToolMode, lang, project.height, project.width]);

  const addShapeLayer = useCallback(
    (kind: VectorShapeKind) => {
      handleSetToolMode('select');
      const size = Math.min(380, Math.round(project.width * 0.36));
      const box = computeCenteredLayerBox(project.width, project.height, focusSlideIndex, size, size);
      const newLayer: Layer = {
        id: `lyr_${Date.now()}`,
        name: kind,
        type: 'vector',
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        rotation: 0,
        opacity: 100,
        visible: true,
        locked: false,
        blendMode: 'normal',
        vector: createDefaultVectorData(kind, box.width, box.height),
      };
      handleAddLayer(newLayer);
    },
    [focusSlideIndex, handleAddLayer, handleSetToolMode, project.height, project.width],
  );

  const openCropStudioForFile = (file: File, mode: 'background' | 'layer') => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        setCropStudioInput({
          mode,
          fileName: file.name,
          mimeType: file.type || 'image/png',
          dataUrl,
          naturalWidth: img.naturalWidth || 1080,
          naturalHeight: img.naturalHeight || 1080,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleImageUpload = (file: File) => {
    openCropStudioForFile(file, 'layer');
  };

  const handleBackgroundImageUpload = (file: File) => {
    openCropStudioForFile(file, 'background');
  };

  const handleCropConfirm = async (result: CropStudioConfirmResult) => {
    setCropStudioInput(null);

    if (result.mode === 'background') {
      // Mode A: Resize canvas to exact cropped background dimensions, set background cover, and open أبعاد اللوحة
      commitProjectChange(
        {
          ...project,
          width: result.width,
          height: result.height,
          background: {
            ...project.background,
            type: 'image',
            imageDataUrl: result.dataUrl,
            imageWidth: result.width,
            imageHeight: result.height,
          },
        },
        true,
      );
      setActiveDockTab('canvas');
      setOpenCanvasSizeSeq((s) => s + 1);
      setZoomCommand((z) => ({ type: 'fit', seq: (z?.seq ?? 0) + 1 }));
      return;
    }

    // Mode B: Add cropped floating image layer WITHOUT altering existing canvas dimensions
    const assetId = `smart_${Date.now()}`;
    await saveSmartObject({
      id: assetId,
      mimeType: result.mimeType,
      dataUrl: result.dataUrl,
      width: result.width,
      height: result.height,
      createdAt: Date.now(),
    });

    const fitScale = Math.min(
      (project.width * 0.72) / Math.max(1, result.width),
      (project.height * 0.72) / Math.max(1, result.height),
      1,
    );
    const w = Math.max(48, Math.round(result.width * fitScale));
    const h = Math.max(48, Math.round(result.height * fitScale));
    const slideOffsetX = focusSlideIndex * project.width;
    handleSetToolMode('select');

    handleAddLayer({
      id: `lyr_${Date.now()}`,
      name: result.fileName.replace(/\.[^.]+$/, '') || 'Image',
      type: 'image',
      x: Math.round(slideOffsetX + (project.width - w) / 2),
      y: Math.round((project.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 100,
      visible: true,
      locked: false,
      blendMode: 'normal',
      image: {
        assetId,
        dataUrl: result.dataUrl,
        naturalWidth: result.width,
        naturalHeight: result.height,
        crop: { x: 0, y: 0, w: 1, h: 1, aspect: 'Free' },
        adjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
        selectiveColor: { enabled: false, targetHue: 42, hueTolerance: 28, brushMode: false },
      },
    });
  };

  const handleSvgUpload = async (file: File) => {
    const text = await file.text();
    const { svgMarkup, viewBox } = sanitizeAndParseSvg(text);
    const scale = Math.min(420 / viewBox.w, 420 / viewBox.h, 1.5);
    const w = Math.round(viewBox.w * scale);
    const h = Math.round(viewBox.h * scale);
    const slideOffsetX = focusSlideIndex * project.width;
    handleSetToolMode('select');
    handleAddLayer({
      id: `lyr_${Date.now()}`,
      name: file.name.replace(/\.svg$/i, '') || 'SVG Vector',
      type: 'vector',
      x: Math.round(slideOffsetX + (project.width - w) / 2),
      y: Math.round((project.height - h) / 2),
      width: w,
      height: h,
      rotation: 0,
      opacity: 100,
      visible: true,
      locked: false,
      blendMode: 'normal',
      vector: {
        ...createDefaultVectorData('svg', w, h),
        shapeKind: 'svg',
        svgMarkup,
        svgViewBox: viewBox,
      },
    });
  };

  const handleLayerOrderExtreme = useCallback(
    (layerId: string, op: 'forward' | 'backward' | 'front' | 'back') => {
      const idx = project.layers.findIndex((l) => l.id === layerId);
      if (idx === -1) return;
      const nextLayers = [...project.layers];
      const [item] = nextLayers.splice(idx, 1);
      if (op === 'forward') nextLayers.splice(Math.min(nextLayers.length, idx + 1), 0, item);
      else if (op === 'backward') nextLayers.splice(Math.max(0, idx - 1), 0, item);
      else if (op === 'front') nextLayers.push(item);
      else nextLayers.unshift(item);
      commitProjectChange({ ...project, layers: nextLayers }, true);
    },
    [commitProjectChange, project],
  );

  const handleCopySelectedLayer = useCallback(() => {
    if (!selectedLayer) return;
    clipboardLayerRef.current = JSON.parse(JSON.stringify(selectedLayer));
  }, [selectedLayer]);

  const handlePasteLayer = useCallback(() => {
    const src = clipboardLayerRef.current;
    if (!src) return;
    const pasted: Layer = {
      ...JSON.parse(JSON.stringify(src)),
      id: `lyr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${src.name} +`,
      x: src.x + 16,
      y: src.y + 16,
    };
    handleAddLayer(pasted);
  }, [handleAddLayer]);

  const handleCutSelectedLayer = useCallback(() => {
    if (!selectedLayer) return;
    clipboardLayerRef.current = JSON.parse(JSON.stringify(selectedLayer));
    handleDeleteLayer(selectedLayer.id);
  }, [handleDeleteLayer, selectedLayer]);

  const handleForceSave = useCallback(() => {
    onSaveProject(project);
    setSaveToast(true);
    window.setTimeout(() => setSaveToast(false), 1800);
  }, [onSaveProject, project]);

  // Comprehensive Cross-Platform Studio Keyboard Shortcuts
  useStudioShortcuts({
    disabled: exportOpen || shortcutsOpen,
    hasSelectedLayer: !!selectedLayerId,
    toolMode,
    onSetToolMode: handleSetToolMode,
    onAddOrFocusText: addTextLayer,
    onOpenShapesPanel: () => {
      setSelectedLayerId(null);
      setActiveDockTab('shapes');
    },
    onUndo: handleUndo,
    onRedo: handleRedo,
    onCopyLayer: handleCopySelectedLayer,
    onPasteLayer: handlePasteLayer,
    onCutLayer: handleCutSelectedLayer,
    onDuplicateLayer: () => selectedLayerId && handleDuplicateLayer(selectedLayerId),
    onDeleteLayer: () => selectedLayerId && handleDeleteLayer(selectedLayerId),
    onNudgeLayer: (dx, dy) => {
      if (!selectedLayer || selectedLayer.locked) return;
      handleUpdateLayer(selectedLayer.id, { x: selectedLayer.x + dx, y: selectedLayer.y + dy }, true);
    },
    onToggleGroup: () => selectedLayerId && handleToggleGroup(selectedLayerId),
    onUngroup: () => {
      if (selectedLayer?.groupId) handleUpdateLayer(selectedLayer.id, { groupId: null }, true);
    },
    onMergeDown: () => selectedLayerId && handleMergeDown(selectedLayerId),
    onLayerOrder: (op) => selectedLayerId && handleLayerOrderExtreme(selectedLayerId, op),
    onAdjustBrushSize: (delta) => setBrushSize((prev) => Math.max(4, Math.min(180, prev + delta))),
    onSetLayerOpacity: (opacity) => {
      if (selectedLayer) handleUpdateLayer(selectedLayer.id, { opacity }, true);
    },
    onToggleGrid: onToggleGridSnap,
    onToggleSnap,
    onZoomCommand: (type) => setZoomCommand({ type, seq: Date.now() + Math.random() }),
    onToggleCleanPreview: () => setCleanPreview((p) => !p),
    onForceSave: handleForceSave,
    onOpenExport: () => setExportOpen(true),
    onOpenShortcutsModal: () => setShortcutsOpen(true),
    onEscapeModalOrTool: () => {
      if (cropStudioInput) setCropStudioInput(null);
      else if (shortcutsOpen) setShortcutsOpen(false);
      else if (exportOpen) setExportOpen(false);
      else if (studioMenuOpen) setStudioMenuOpen(false);
      else if (layersOpen) setLayersOpen(false);
      else if (cleanPreview) setCleanPreview(false);
      else if (toolMode !== 'select') handleSetToolMode('select');
      else setSelectedLayerId(null);
    },
  });

  const handleBackExit = async () => {
    try {
      const thumb = await generateProjectThumbnail(project);
      const updated = { ...project, thumbnailDataUrl: thumb };
      onSaveProject(updated);
      onExitStudio(updated);
    } catch {
      onExitStudio(project);
    }
  };

  const handleBackExitRef = useRef(handleBackExit);
  handleBackExitRef.current = handleBackExit;

  useEffect(() => {
    if (!onRegisterBackExit) return;
    onRegisterBackExit(() => {
      handleBackExitRef.current();
    });
    return () => {
      onRegisterBackExit(null);
    };
  }, [onRegisterBackExit]);

  useBackDismiss(shortcutsOpen, () => setShortcutsOpen(false), 92, 'studio-shortcuts');
  useBackDismiss(exportOpen, () => setExportOpen(false), 88, 'studio-export');
  useBackDismiss(studioMenuOpen, () => setStudioMenuOpen(false), 80, 'studio-menu');
  useBackDismiss(layersOpen, () => setLayersOpen(false), 70, 'studio-layers');
  useBackDismiss(toolMode !== 'select', () => handleSetToolMode('select'), 55, 'studio-tool-mode');
  useBackDismiss(cleanPreview, () => setCleanPreview(false), 50, 'studio-clean-preview');

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  return (
    <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-[var(--tayf-bg)]">
      {/* Studio Top Bar (Strictly 5 Well-Spaced Items, hidden in Tab Clean Preview mode) */}
      {!cleanPreview && (
        <header className="tayf-studio-header shrink-0 border-b border-[var(--tayf-border)] bg-[var(--tayf-surface)] flex items-center justify-between gap-2 sm:gap-4 px-2.5 sm:px-4 z-40">
          {/* 1. Back */}
          <button
            type="button"
            onClick={handleBackExit}
            aria-label={lang === 'ar' ? 'العودة للمشاريع' : 'Back to Projects'}
            className="min-h-[42px] min-w-[42px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl hover:bg-zinc-200/70 dark:hover:bg-white/10 text-zinc-800 dark:text-zinc-100 shrink-0 transition"
          >
            <BackIcon className="w-5 h-5" />
          </button>

          {/* 2. Undo */}
          <button
            type="button"
            disabled={historyIndex <= 0}
            onClick={handleUndo}
            aria-label={t(lang, 'undo')}
            className="min-h-[42px] min-w-[42px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl disabled:opacity-30 hover:bg-zinc-200/70 dark:hover:bg-white/10 text-zinc-800 dark:text-zinc-100 shrink-0 transition"
          >
            <Undo2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </button>

          {/* 3. Redo */}
          <button
            type="button"
            disabled={historyIndex >= history.length - 1}
            onClick={handleRedo}
            aria-label={t(lang, 'redo')}
            className="min-h-[42px] min-w-[42px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl disabled:opacity-30 hover:bg-zinc-200/70 dark:hover:bg-white/10 text-zinc-800 dark:text-zinc-100 shrink-0 transition"
          >
            <Redo2 className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </button>

          {/* 4. Layers Toggle with Live Count Badge */}
          <button
            type="button"
            onClick={() => setLayersOpen((o) => !o)}
            className={`min-h-[42px] px-3.5 sm:px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
              layersOpen
                ? 'bg-[#FFB800] text-[#09090B]'
                : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>{t(lang, 'layersBtn')}</span>
            <span className="px-1.5 py-0.5 rounded-md bg-black/15 dark:bg-white/15 font-mono text-[11px] tabular-nums">
              {project.layers.length}
            </span>
          </button>

          {/* 5. More Options (⋮) + Opaque Studio Menu Popover */}
          <div ref={studioMenuRef} className="relative shrink-0">
            <button
              type="button"
              aria-label={lang === 'ar' ? 'المزيد من الخيارات' : 'More Options'}
              aria-expanded={studioMenuOpen}
              onClick={() => setStudioMenuOpen((o) => !o)}
              className={`min-h-[42px] min-w-[42px] sm:min-h-[44px] sm:min-w-[44px] flex items-center justify-center rounded-xl transition ${
                studioMenuOpen
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-white/15'
              }`}
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {studioMenuOpen && (
              <div
                role="dialog"
                aria-label={lang === 'ar' ? 'قائمة خيارات الاستوديو' : 'Studio Options Menu'}
                className="tayf-pop-enter absolute top-[calc(100%+8px)] end-0 z-[120] w-72 rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-3 shadow-2xl space-y-2.5"
              >
                {/* Top Solar-Yellow Primary Export Action */}
                <button
                  type="button"
                  onClick={() => {
                    setStudioMenuOpen(false);
                    setExportOpen(true);
                  }}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition active:scale-[0.97]"
                >
                  <Download className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تصدير التصميم' : 'Export Design'}</span>
                </button>

                <div className="border-t border-zinc-200 dark:border-white/10 pt-2 space-y-1.5">
                  {/* Toggle Row 1: Grid & Snap */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showGrid}
                    onClick={onToggleGridSnap}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-zinc-100/80 dark:bg-white/[0.04] hover:bg-zinc-100 dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 transition"
                  >
                    <span className="flex items-center gap-2 text-xs font-bold text-zinc-800 dark:text-zinc-100">
                      <Grid className="w-4 h-4 text-[#FFB800]" />
                      {t(lang, 'gridSnap')}
                    </span>
                    <span
                      className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                        showGrid ? 'bg-[#FFB800] justify-end' : 'bg-zinc-300 dark:bg-white/15 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                    </span>
                  </button>

                  {/* Toggle Row 2: Stylus & Palm Rejection */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={palmRejection}
                    onClick={onTogglePalmRejection}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-zinc-100/80 dark:bg-white/[0.04] hover:bg-zinc-100 dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 transition"
                  >
                    <span className="flex items-center gap-2 text-xs font-bold text-zinc-800 dark:text-zinc-100">
                      <PenTool className="w-4 h-4 text-[#FFB800]" />
                      {t(lang, 'palmRejection')}
                    </span>
                    <span
                      className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                        palmRejection ? 'bg-[#FFB800] justify-end' : 'bg-zinc-300 dark:bg-white/15 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                    </span>
                  </button>

                  {/* Toggle Row 3: Lock Canvas View */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isCanvasLocked}
                    onClick={() => setIsCanvasLocked((prev) => !prev)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-zinc-100/80 dark:bg-white/[0.04] hover:bg-zinc-100 dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 transition"
                  >
                    <span className="flex items-center gap-2 text-xs font-bold text-zinc-800 dark:text-zinc-100">
                      <Lock className="w-4 h-4 text-[#FFB800]" />
                      {lang === 'ar' ? 'تثبيت الصفحة' : 'Lock Canvas View'}
                    </span>
                    <span
                      className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                        isCanvasLocked ? 'bg-[#FFB800] justify-end' : 'bg-zinc-300 dark:bg-white/15 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>
      )}

      {cleanPreview && (
        <button
          type="button"
          onClick={() => setCleanPreview(false)}
          aria-label={lang === 'ar' ? 'إظهار الأدوات' : 'Show Studio Bars'}
          className="fixed top-4 end-4 z-50 min-h-[38px] px-3 rounded-xl bg-[#09090B]/90 border border-white/15 text-[#FFB800] text-xs font-bold flex items-center gap-1.5 shadow-xl"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{lang === 'ar' ? 'استعادة الأدوات (Tab)' : 'Restore Bars (Tab)'}</span>
        </button>
      )}

      {/* Multi-Artboard Carousel Slide Navigation Strip */}
      {project.slideCount > 1 && (
        <div className="shrink-0 h-10 px-4 border-b border-[var(--tayf-border)] bg-[var(--tayf-surface)]/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {Array.from({ length: project.slideCount }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setFocusSlideIndex(idx)}
              className={`px-3 py-1 rounded-lg text-xs font-bold font-mono tabular-nums whitespace-nowrap transition ${
                focusSlideIndex === idx
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {t(lang, 'slide')} {idx + 1}
            </button>
          ))}
        </div>
      )}

      {/* 60fps Interactive Canvas + Slide-Over Layers Drawer */}
      <div className="relative flex-1 min-h-0 w-full flex items-center justify-center p-2 sm:p-3 overflow-hidden bg-zinc-200/70 dark:bg-[#050507]">
        <CanvasViewport
          project={project}
          selectedLayerId={selectedLayerId}
          onSelectLayer={handleSelectLayerFromCanvasOrDrawer}
          onUpdateLayer={handleUpdateLayer}
          onAddLayer={handleAddLayer}
          onDuplicateLayer={handleDuplicateLayer}
          onDeleteLayer={handleDeleteLayer}
          toolMode={toolMode}
          onSetToolMode={handleSetToolMode}
          brushSize={brushSize}
          brushFeather={brushFeather}
          magicTolerance={magicTolerance}
          drawSize={drawSize}
          drawColor={drawColor}
          drawSmoothing={drawSmoothing}
          showGrid={showGrid}
          snapEnabled={snapEnabled}
          palmRejection={palmRejection}
          isCanvasLocked={isCanvasLocked}
          onToggleCanvasLock={() => setIsCanvasLocked((prev) => !prev)}
          onAutoEngagePalmRejection={onAutoEngagePalmRejection}
          onUndoGesture={handleUndo}
          onRedoGesture={handleRedo}
          zoomCommand={zoomCommand}
          lang={lang}
          focusSlideIndex={focusSlideIndex}
          onEyedropperPick={(_hex, hue) => {
            if (selectedLayer?.type === 'image' && selectedLayer.image) {
              handleUpdateLayer(
                selectedLayer.id,
                {
                  image: {
                    ...selectedLayer.image,
                    selectiveColor: {
                      ...selectedLayer.image.selectiveColor,
                      enabled: true,
                      targetHue: hue,
                    },
                  },
                },
                true,
              );
            }
          }}
        />

        <LayersDrawer
          open={layersOpen}
          onClose={() => setLayersOpen(false)}
          lang={lang}
          layers={project.layers}
          selectedLayerId={selectedLayerId}
          onSelectLayer={handleSelectLayerFromCanvasOrDrawer}
          onUpdateLayer={handleUpdateLayer}
          onReorderLayer={handleReorderLayer}
          onDuplicateLayer={handleDuplicateLayer}
          onDeleteLayer={handleDeleteLayer}
          onMergeDown={handleMergeDown}
          onToggleGroup={handleToggleGroup}
        />
      </div>

      {/* MIVRA Two-Tier Solar-Gold Contextual Bottom Dock */}
      {!cleanPreview && (
        <StudioBottomDock
          lang={lang}
          project={project}
          selectedLayer={selectedLayer}
          activeTab={activeDockTab}
          onChangeTab={(nextTab) => {
            setActiveDockTab(nextTab);
            const nextMode = resolveToolModeOnTabChange(toolMode, nextTab);
            if (nextMode !== toolMode) {
              handleSetToolMode(nextMode);
            }
          }}
          toolMode={toolMode}
          onSetToolMode={handleSetToolMode}
          canUndo={historyIndex > 0}
          onUndo={handleUndo}
          customFonts={customFonts}
          onOpenFontsManager={onOpenFontsManager}
          palettes={palettes}
          showGrid={showGrid}
          snapEnabled={snapEnabled}
          onToggleGridSnap={onToggleGridSnap}
          onToggleSnap={onToggleSnap}
          brushSize={brushSize}
          onChangeBrushSize={setBrushSize}
          brushFeather={brushFeather}
          onChangeBrushFeather={setBrushFeather}
          magicTolerance={magicTolerance}
          onChangeMagicTolerance={setMagicTolerance}
          drawSize={drawSize}
          onChangeDrawSize={setDrawSize}
          drawColor={drawColor}
          onChangeDrawColor={setDrawColor}
          drawSmoothing={drawSmoothing}
          onChangeDrawSmoothing={setDrawSmoothing}
          onAddText={addTextLayer}
          onAddShape={addShapeLayer}
          onUploadImage={handleImageUpload}
          onUploadBackgroundImage={handleBackgroundImageUpload}
          openCanvasSizeSeq={openCanvasSizeSeq}
          onUploadSvg={handleSvgUpload}
          onUpdateLayer={handleUpdateLayer}
          onLayerOrderExtreme={handleLayerOrderExtreme}
          onMergeDown={handleMergeDown}
          onToggleGroup={handleToggleGroup}
          onApplyBooleanOp={(topId, bottomId, resultLayer) => {
            const nextLayers = project.layers
              .filter((l) => l.id !== topId && l.id !== bottomId)
              .concat(resultLayer);
            setSelectedLayerId(resultLayer.id);
            commitProjectChange({ ...project, layers: nextLayers }, true);
          }}
          onSaveExtractedPalette={onSavePalette}
          onConvertImageToVectorLayer={(srcLayer, pathData, nodes) => {
            const vecLayer: Layer = {
              id: `lyr_vec_${Date.now()}`,
              name: `${srcLayer.name} (Vector)`,
              type: 'vector',
              x: srcLayer.x,
              y: srcLayer.y,
              width: srcLayer.width,
              height: srcLayer.height,
              rotation: srcLayer.rotation,
              opacity: 100,
              visible: true,
              locked: false,
              blendMode: 'normal',
              vector: {
                ...createDefaultVectorData('path', srcLayer.width, srcLayer.height),
                shapeKind: 'path',
                pathData,
                nodes,
                closed: true,
              },
            };
            handleAddLayer(vecLayer);
          }}
          onUpdateBackground={(bg) => commitProjectChange({ ...project, background: bg }, true)}
          onUpdateCanvasSize={(width, height) => {
            commitProjectChange({ ...project, width, height }, true);
            setZoomCommand((z) => ({ type: 'fit', seq: (z?.seq ?? 0) + 1 }));
          }}
          onUpdateGlobalAdjustments={(globalAdjustments: GlobalAdjustments, commit = true) =>
            commitProjectChange({ ...project, globalAdjustments }, commit)
          }
        />
      )}

      {/* Full-Screen PixelLab-Inspired Image Crop & Adjust Studio */}
      <ImageCropStudioModal
        input={cropStudioInput}
        lang={lang}
        onCancel={() => setCropStudioInput(null)}
        onConfirm={handleCropConfirm}
      />

      {/* Save Confirmation Toast on Ctrl/Cmd+S */}
      {saveToast && (
        <div
          role="status"
          className="fixed bottom-36 left-1/2 -translate-x-1/2 z-[120] rounded-xl bg-[#09090B] text-[#FFB800] border border-[#FFB800]/40 px-4 py-2 text-xs font-extrabold shadow-2xl"
        >
          {lang === 'ar' ? 'تم الحفظ محلياً ✓' : 'Saved locally ✓'}
        </div>
      )}

      {/* Shortcuts Reference Modal */}
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} lang={lang} />

      {/* Export Studio Modal */}
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        lang={lang}
        project={project}
      />
    </div>
  );
};
