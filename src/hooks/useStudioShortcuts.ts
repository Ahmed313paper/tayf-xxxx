import { useEffect } from 'react';
import { StudioToolMode } from '../types/tayf';

interface UseStudioShortcutsArgs {
  disabled?: boolean;
  hasSelectedLayer: boolean;
  toolMode: StudioToolMode;
  onSetToolMode: (mode: StudioToolMode) => void;
  onAddOrFocusText: () => void;
  onOpenShapesPanel: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopyLayer: () => void;
  onPasteLayer: () => void;
  onCutLayer: () => void;
  onDuplicateLayer: () => void;
  onDeleteLayer: () => void;
  onNudgeLayer: (dx: number, dy: number) => void;
  onToggleGroup: () => void;
  onUngroup: () => void;
  onMergeDown: () => void;
  onLayerOrder: (op: 'forward' | 'backward' | 'front' | 'back') => void;
  onAdjustBrushSize: (delta: number) => void;
  onSetLayerOpacity: (opacity: number) => void;
  onToggleGrid: () => void;
  onToggleSnap: () => void;
  onZoomCommand: (cmd: 'in' | 'out' | 'fit' | '100') => void;
  onToggleCleanPreview: () => void;
  onForceSave: () => void;
  onOpenExport: () => void;
  onOpenShortcutsModal: () => void;
  onEscapeModalOrTool: () => void;
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function useStudioShortcuts(args: UseStudioShortcutsArgs): void {
  useEffect(() => {
    if (args.disabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key;
      const lower = key.toLowerCase();
      const editing = isEditableTarget(e.target);

      // Inside inputs: allow ONLY Escape and Ctrl/Cmd+Enter
      if (editing) {
        if (key === 'Escape') {
          e.preventDefault();
          (e.target as HTMLElement)?.blur?.();
          args.onEscapeModalOrTool();
          return;
        }
        if (mod && key === 'Enter') {
          e.preventDefault();
          (e.target as HTMLElement)?.blur?.();
          return;
        }
        return;
      }

      if (key === 'Escape') {
        e.preventDefault();
        args.onEscapeModalOrTool();
        return;
      }

      // Shortcuts Reference (? or Ctrl/Cmd+/)
      if ((mod && key === '/') || (!mod && key === '?')) {
        e.preventDefault();
        args.onOpenShortcutsModal();
        return;
      }

      // Force Save (Ctrl/Cmd+S)
      if (mod && !e.shiftKey && !e.altKey && lower === 's') {
        e.preventDefault();
        args.onForceSave();
        return;
      }

      // Export Modal (Ctrl/Cmd+Shift+E or Ctrl/Cmd+Alt+Shift+S)
      if (mod && e.shiftKey && (lower === 'e' || (e.altKey && lower === 's'))) {
        e.preventDefault();
        args.onOpenExport();
        return;
      }

      // History: Undo / Redo
      if (mod && lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) args.onRedo();
        else args.onUndo();
        return;
      }
      if (mod && lower === 'y') {
        e.preventDefault();
        args.onRedo();
        return;
      }

      // Clipboard & Duplicate
      if (mod && !e.shiftKey && lower === 'c' && args.hasSelectedLayer) {
        e.preventDefault();
        args.onCopyLayer();
        return;
      }
      if (mod && !e.shiftKey && lower === 'v') {
        e.preventDefault();
        args.onPasteLayer();
        return;
      }
      if (mod && !e.shiftKey && lower === 'x' && args.hasSelectedLayer) {
        e.preventDefault();
        args.onCutLayer();
        return;
      }
      if (mod && !e.shiftKey && (lower === 'd' || lower === 'j') && args.hasSelectedLayer) {
        e.preventDefault();
        args.onDuplicateLayer();
        return;
      }

      // Layer Group / Merge / Order / Transform
      if (mod && lower === 'g' && args.hasSelectedLayer) {
        e.preventDefault();
        if (e.shiftKey) args.onUngroup();
        else args.onToggleGroup();
        return;
      }
      if (mod && !e.shiftKey && lower === 'e' && args.hasSelectedLayer) {
        e.preventDefault();
        args.onMergeDown();
        return;
      }
      if (mod && (key === ']' || e.code === 'BracketRight') && args.hasSelectedLayer) {
        e.preventDefault();
        args.onLayerOrder(e.shiftKey ? 'front' : 'forward');
        return;
      }
      if (mod && (key === '[' || e.code === 'BracketLeft') && args.hasSelectedLayer) {
        e.preventDefault();
        args.onLayerOrder(e.shiftKey ? 'back' : 'backward');
        return;
      }
      if (mod && lower === 't') {
        e.preventDefault();
        args.onSetToolMode('select');
        return;
      }

      // View / Grid / Snap / Zoom / Clean Preview
      if ((mod && key === "'") || (!mod && key === "'")) {
        e.preventDefault();
        args.onToggleGrid();
        return;
      }
      if (mod && key === ';') {
        e.preventDefault();
        args.onToggleSnap();
        return;
      }
      if (mod && (key === '+' || key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd')) {
        e.preventDefault();
        args.onZoomCommand('in');
        return;
      }
      if (mod && (key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract')) {
        e.preventDefault();
        args.onZoomCommand('out');
        return;
      }
      if (mod && key === '0') {
        e.preventDefault();
        args.onZoomCommand('fit');
        return;
      }
      if (mod && key === '1') {
        e.preventDefault();
        args.onZoomCommand('100');
        return;
      }
      if (key === 'Tab' && !mod) {
        e.preventDefault();
        args.onToggleCleanPreview();
        return;
      }

      // Delete Selected Layer
      if ((key === 'Delete' || key === 'Backspace') && args.hasSelectedLayer) {
        e.preventDefault();
        args.onDeleteLayer();
        return;
      }

      // Arrow Nudge (1px / Shift+Arrow 10px)
      if (!mod && args.hasSelectedLayer && key.startsWith('Arrow')) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        if (key === 'ArrowLeft') args.onNudgeLayer(-step, 0);
        if (key === 'ArrowRight') args.onNudgeLayer(step, 0);
        if (key === 'ArrowUp') args.onNudgeLayer(0, -step);
        if (key === 'ArrowDown') args.onNudgeLayer(0, step);
        return;
      }

      // Brush Size [ / ]
      if (!mod && (key === '[' || e.code === 'BracketLeft')) {
        if (args.toolMode === 'eraser' || args.toolMode === 'mask-brush') {
          e.preventDefault();
          args.onAdjustBrushSize(-6);
          return;
        }
      }
      if (!mod && (key === ']' || e.code === 'BracketRight')) {
        if (args.toolMode === 'eraser' || args.toolMode === 'mask-brush') {
          e.preventDefault();
          args.onAdjustBrushSize(6);
          return;
        }
      }

      // Opacity 1..9 / 0 when layer is selected
      if (!mod && !e.altKey && args.hasSelectedLayer && /^[0-9]$/.test(key)) {
        e.preventDefault();
        const pct = key === '0' ? 100 : Number(key) * 10;
        args.onSetLayerOpacity(pct);
        return;
      }

      // Single-key Tools
      if (!mod && !e.altKey) {
        if (lower === 'v') args.onSetToolMode('select');
        else if (lower === 't') args.onAddOrFocusText();
        else if (lower === 'p') args.onSetToolMode('pen');
        else if (lower === 'u') args.onOpenShapesPanel();
        else if (lower === 'b') args.onSetToolMode('mask-brush');
        else if (lower === 'e') args.onSetToolMode('eraser');
        else if (lower === 'c') args.onSetToolMode('crop');
        else if (lower === 'i') args.onSetToolMode('eyedropper');
        else if (lower === 'h') args.onSetToolMode('hand');
        else if (lower === 'z') args.onSetToolMode('zoom');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [args]);
}
