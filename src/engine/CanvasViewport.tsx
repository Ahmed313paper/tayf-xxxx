import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, EyeOff, Lock, Trash2, Unlock, Check, X } from 'lucide-react';
import {
  BezierNode,
  Language,
  Layer,
  StudioToolMode,
  TayfProject,
} from '../types/tayf';
import {
  applyArabicKashida,
  clampViewportScale,
  computeArcCharacterPositions,
  computeNormalizedSnapRotation,
  computeScreenFloatingBarPosition,
  computeSmartSnap,
  SnapGuide,
  snapScalarToGrid,
} from '../utils/geometry';
import { t } from '../utils/i18n';
import { buildFreehandVectorStroke, buildGlobalArtboardCssFilter } from '../utils/studioDock';
import { applyMagicColorEraserToMask } from './imageEffects';
import { generateParametricPath, nodesToSvgPath, scaleVectorDataForSize } from './vector/shapes';

function isHexColorDark(colorStr: string | undefined): boolean {
  if (!colorStr) return typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const hex = colorStr.trim();
  if (hex.startsWith('#') && (hex.length === 7 || hex.length === 4)) {
    const full =
      hex.length === 4
        ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
        : hex;
    const r = parseInt(full.slice(1, 3), 16) || 0;
    const g = parseInt(full.slice(3, 5), 16) || 0;
    const b = parseInt(full.slice(5, 7), 16) || 0;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance < 0.5;
  }
  return true;
}

interface CanvasViewportProps {
  project: TayfProject;
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
  onUpdateLayer: (layerId: string, patch: Partial<Layer>, commitHistory?: boolean) => void;
  onAddLayer: (layer: Layer) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  toolMode: StudioToolMode;
  onSetToolMode: (mode: StudioToolMode) => void;
  brushSize: number;
  brushFeather: number;
  magicTolerance: number;
  drawSize?: number;
  drawColor?: string;
  drawSmoothing?: number;
  showGrid: boolean;
  snapEnabled: boolean;
  palmRejection: boolean;
  isCanvasLocked?: boolean;
  onToggleCanvasLock?: () => void;
  onAutoEngagePalmRejection?: () => void;
  onUndoGesture?: () => void;
  onRedoGesture?: () => void;
  zoomCommand?: { type: 'in' | 'out' | 'fit' | '100'; seq: number } | null;
  lang: Language;
  onEyedropperPick: (hex: string, hue: number) => void;
  focusSlideIndex: number;
}

interface ViewportTransform {
  x: number;
  y: number;
  scale: number;
  rotation: number;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  project,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayer,
  onAddLayer,
  onDuplicateLayer,
  onDeleteLayer,
  toolMode,
  onSetToolMode,
  brushSize,
  brushFeather,
  magicTolerance,
  drawSize = 10,
  drawColor = '#FFB800',
  drawSmoothing = 55,
  showGrid,
  snapEnabled,
  palmRejection,
  isCanvasLocked = false,
  onToggleCanvasLock,
  onAutoEngagePalmRejection,
  onUndoGesture,
  onRedoGesture,
  zoomCommand,
  lang,
  onEyedropperPick,
  focusSlideIndex,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const fullCanvasW = project.width * Math.max(1, project.slideCount);
  const fullCanvasH = project.height;

  const majorGridStep = Math.max(40, Math.round(project.width / 8));
  const minorGridStep = Math.max(10, Math.round(majorGridStep / 4));
  const activeGridSnapStep = showGrid && snapEnabled ? minorGridStep : 0;

  const [view, setView] = useState<ViewportTransform>({ x: 0, y: 0, scale: 0.4, rotation: 0 });
  const [viewportSize, setViewportSize] = useState({ width: 1000, height: 700 });
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [penNodes, setPenNodes] = useState<BezierNode[]>([]);
  const [freehandPoints, setFreehandPoints] = useState<Array<{ x: number; y: number }>>([]);
  const [spacePressed, setSpacePressed] = useState(false);
  const [loupe, setLoupe] = useState<{ x: number; y: number; color: string } | null>(null);
  const [penPressurePct, setPenPressurePct] = useState<number | null>(null);
  const [rotationFeedback, setRotationFeedback] = useState<{
    angle: number;
    snappedCardinal: number | null;
    screenX: number;
    screenY: number;
  } | null>(null);

  const isTransformingHandleRef = useRef(false);
  const lastSnappedAngleRef = useRef<number | null>(null);
  const hasUserManipulatedViewRef = useRef(false);
  const fitCanvasToViewportRef = useRef<(slideIdx?: number) => void>(() => {});

  // Active pointer gestures for pinch-zoom/pan/rotate + multi-finger tap detection
  const pointersRef = useRef<Map<number, { x: number; y: number; type: string }>>(new Map());
  const touchTapRef = useRef<{ maxCount: number; startTime: number; maxMove: number; startX: number; startY: number }>({
    maxCount: 0,
    startTime: 0,
    maxMove: 0,
    startX: 0,
    startY: 0,
  });
  const gestureRef = useRef<{
    type:
      | 'pan'
      | 'pinch'
      | 'drag-layer'
      | 'resize-layer'
      | 'rotate-layer'
      | 'drag-node'
      | 'paint-mask'
      | 'draw-freehand'
      | null;
    startPointerX: number;
    startPointerY: number;
    startView: ViewportTransform;
    startPinchDist: number;
    startPinchAngle: number;
    startLayer?: Layer;
    resizeHandle?: string;
    nodeIndex?: number;
    handleType?: 'anchor' | 'in' | 'out';
  }>({
    type: null,
    startPointerX: 0,
    startPointerY: 0,
    startView: { x: 0, y: 0, scale: 0.4, rotation: 0 },
    startPinchDist: 0,
    startPinchAngle: 0,
  });

  const maskPaintCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const syncSize = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setViewportSize({ width: r.width, height: r.height });
        if (!hasUserManipulatedViewRef.current) {
          fitCanvasToViewportRef.current();
        }
      }
    };
    syncSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Clamp zoom <= 100% immediately when canvas view lock is activated
  useEffect(() => {
    if (isCanvasLocked) {
      setView((prev) => (prev.scale > 1 ? { ...prev, scale: 1 } : prev));
    }
  }, [isCanvasLocked]);

  const fitCanvasToViewport = useCallback(
    (slideIdx = focusSlideIndex) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pad = 48;
      const targetW = project.width;
      const targetH = project.height;
      const fitScale = Math.min(
        (rect.width - pad) / Math.max(1, targetW),
        (rect.height - pad) / Math.max(1, targetH),
        1,
      );
      const clampedScale = clampViewportScale(fitScale, isCanvasLocked);
      const slideCenterX = slideIdx * project.width + project.width / 2;
      const canvasCenterX = fullCanvasW / 2;
      const offsetX = (canvasCenterX - slideCenterX) * clampedScale;
      hasUserManipulatedViewRef.current = false;
      setView({
        x: offsetX,
        y: 0,
        scale: clampedScale,
        rotation: 0,
      });
    },
    [focusSlideIndex, fullCanvasW, isCanvasLocked, project.height, project.width],
  );

  fitCanvasToViewportRef.current = fitCanvasToViewport;

  useEffect(() => {
    fitCanvasToViewport(focusSlideIndex);
  }, [project.id, project.width, project.height, project.slideCount, focusSlideIndex, fitCanvasToViewport]);

  // Execute external keyboard zoom commands (Ctrl/Cmd + +, -, 0, 1)
  useEffect(() => {
    if (!zoomCommand) return;
    if (zoomCommand.type === 'fit') {
      if (!isCanvasLocked) fitCanvasToViewport(focusSlideIndex);
    } else if (zoomCommand.type === '100') {
      hasUserManipulatedViewRef.current = true;
      setView((prev) => ({ ...prev, scale: clampViewportScale(1, isCanvasLocked) }));
    } else if (zoomCommand.type === 'in') {
      hasUserManipulatedViewRef.current = true;
      setView((prev) => ({
        ...prev,
        scale: clampViewportScale(Number((prev.scale * 1.2).toFixed(3)), isCanvasLocked),
      }));
    } else if (zoomCommand.type === 'out') {
      hasUserManipulatedViewRef.current = true;
      setView((prev) => ({
        ...prev,
        scale: clampViewportScale(Number((prev.scale / 1.2).toFixed(3)), isCanvasLocked),
      }));
    }
  }, [fitCanvasToViewport, focusSlideIndex, isCanvasLocked, zoomCommand]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const selectedLayer = useMemo(
    () => project.layers.find((l) => l.id === selectedLayerId) ?? null,
    [project.layers, selectedLayerId],
  );

  const clientToCanvasCoords = useCallback(
    (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2 + view.x;
      const cy = rect.top + rect.height / 2 + view.y;
      const dx = (clientX - cx) / view.scale;
      const dy = (clientY - cy) / view.scale;
      const rad = (-view.rotation * Math.PI) / 180;
      const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
      return {
        x: rx + fullCanvasW / 2,
        y: ry + fullCanvasH / 2,
      };
    },
    [fullCanvasH, fullCanvasW, view],
  );

  const canvasCoordsToScreen = useCallback(
    (canvasX: number, canvasY: number) => {
      const vRad = (view.rotation * Math.PI) / 180;
      const dx = canvasX - fullCanvasW / 2;
      const dy = canvasY - fullCanvasH / 2;
      const rx = dx * Math.cos(vRad) - dy * Math.sin(vRad);
      const ry = dx * Math.sin(vRad) + dy * Math.cos(vRad);
      return {
        x: viewportSize.width / 2 + view.x + rx * view.scale,
        y: viewportSize.height / 2 + view.y + ry * view.scale,
      };
    },
    [fullCanvasH, fullCanvasW, view.rotation, view.scale, view.x, view.y, viewportSize.height, viewportSize.width],
  );

  const sampleColorAtClientPos = useCallback(
    (clientX: number, clientY: number) => {
      const pt = clientToCanvasCoords(clientX, clientY);
      // Sample from background or matching layer colors cleanly
      let hex = project.background.color || '#FFB800';
      for (let i = project.layers.length - 1; i >= 0; i--) {
        const l = project.layers[i];
        if (!l.visible) continue;
        if (pt.x >= l.x && pt.x <= l.x + l.width && pt.y >= l.y && pt.y <= l.y + l.height) {
          if (l.type === 'text' && l.textStyle) {
            hex = l.textStyle.color;
            break;
          } else if (l.type === 'vector' && l.vector) {
            hex = l.vector.fillColor || '#FFB800';
            break;
          } else if (l.type === 'image' && l.image?.extractedPalette?.[0]) {
            hex = l.image.extractedPalette[0];
            break;
          }
        }
      }
      const cleanHex = hex.startsWith('#') && hex.length >= 7 ? hex.slice(0, 7) : '#FFB800';
      const r = parseInt(cleanHex.slice(1, 3), 16) || 255;
      const g = parseInt(cleanHex.slice(3, 5), 16) || 184;
      const b = parseInt(cleanHex.slice(5, 7), 16) || 0;
      const max = Math.max(r, g, b) / 255;
      const min = Math.min(r, g, b) / 255;
      let hue = 42;
      if (max !== min) {
        const d = max - min;
        const rn = r / 255;
        const gn = g / 255;
        const bn = b / 255;
        if (max === rn) hue = ((gn - bn) / d) % 6;
        else if (max === gn) hue = (bn - rn) / d + 2;
        else hue = (rn - gn) / d + 4;
        hue = Math.round((hue * 60 + 360) % 360);
      }
      return { hex: cleanHex, hue };
    },
    [clientToCanvasCoords, project.background.color, project.layers],
  );

  const commitPenPath = useCallback(() => {
    if (penNodes.length < 2) {
      setPenNodes([]);
      return;
    }
    const xs = penNodes.map((n) => n.x);
    const ys = penNodes.map((n) => n.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);
    const w = Math.max(40, maxX - minX);
    const h = Math.max(40, maxY - minY);

    const localNodes: BezierNode[] = penNodes.map((n) => ({
      ...n,
      x: n.x - minX,
      y: n.y - minY,
      inX: n.inX - minX,
      inY: n.inY - minY,
      outX: n.outX - minX,
      outY: n.outY - minY,
    }));

    const newLayer: Layer = {
      id: `lyr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: lang === 'ar' ? 'مسار قلم مخصص' : 'Custom Pen Path',
      type: 'vector',
      x: Math.round(minX),
      y: Math.round(minY),
      width: Math.round(w),
      height: Math.round(h),
      rotation: 0,
      opacity: 100,
      visible: true,
      locked: false,
      blendMode: 'normal',
      vector: {
        shapeKind: 'path',
        pathData: nodesToSvgPath(localNodes, true),
        nodes: localNodes,
        closed: true,
        fillType: 'solid',
        fillColor: drawColor,
        gradientStops: [
          { offset: 0, color: drawColor },
          { offset: 100, color: '#FF6B00' },
        ],
        gradientAngle: 135,
        strokeColor: '#FFFFFF',
        strokeWidth: Math.max(2, Math.min(12, Math.round(drawSize / 2))),
        cornerRadius: 0,
        sides: 4,
        innerRadiusRatio: 0.5,
      },
    };
    onAddLayer(newLayer);
    setPenNodes([]);
  }, [drawColor, drawSize, lang, onAddLayer, penNodes]);

  const initMaskPaintCanvas = useCallback(async (layer: Layer) => {
    const w = Math.max(64, Math.min(800, Math.round(layer.width)));
    const h = Math.max(64, Math.min(800, Math.round(layer.height)));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    if (layer.image?.maskDataUrl) {
      await new Promise<void>((res) => {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, w, h);
          res();
        };
        img.onerror = () => {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          res();
        };
        img.src = layer.image!.maskDataUrl!;
      });
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    maskPaintCanvasRef.current = c;
  }, []);

  const paintBrushOnMask = useCallback(
    (layer: Layer, clientX: number, clientY: number, pressure = 1, tiltMag = 0) => {
      const c = maskPaintCanvasRef.current;
      if (!c) return;
      const pt = clientToCanvasCoords(clientX, clientY);
      const normX = (pt.x - layer.x) / Math.max(1, layer.width);
      const normY = (pt.y - layer.y) / Math.max(1, layer.height);
      const mx = normX * c.width;
      const my = normY * c.height;
      const ctx = c.getContext('2d')!;
      const pMod = Math.max(0.35, Math.min(1.4, Math.pow(pressure, 0.85)));
      const r = Math.max(4, (brushSize / Math.max(1, layer.width)) * c.width * pMod * (1 + tiltMag * 0.25));
      const alphaCenter = Math.max(0.28, Math.min(1, 0.35 + 0.65 * pressure));

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      const grad = ctx.createRadialGradient(mx, my, r * (1 - brushFeather / 100) * 0.5, mx, my, r);
      grad.addColorStop(0, `rgba(0,0,0,${alphaCenter})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (layer.image) {
        onUpdateLayer(
          layer.id,
          {
            image: {
              ...layer.image,
              maskDataUrl: c.toDataURL('image/png'),
            },
          },
          false,
        );
      }
    },
    [brushFeather, brushSize, clientToCanvasCoords, onUpdateLayer],
  );

  const shouldRejectSinglePalmOrTouch = useCallback(
    (e: React.PointerEvent, forDrawingTool: boolean): boolean => {
      if (!palmRejection) return false;
      if (e.pointerType !== 'touch') return false;
      const isLargePalm = (e.width || 0) > 24 || (e.height || 0) > 24;
      if (isLargePalm) return true;
      if (forDrawingTool) return true;
      return false;
    },
    [palmRejection],
  );

  const handleBackgroundPointerDown = async (e: React.PointerEvent<HTMLDivElement>) => {
    if (isTransformingHandleRef.current) return;

    if (e.pointerType === 'pen') {
      onAutoEngagePalmRejection?.();
      setPenPressurePct(Math.round((e.pressure || 0.5) * 100));
    }

    if (pointersRef.current.size === 0) {
      touchTapRef.current = {
        maxCount: 1,
        startTime: performance.now(),
        maxMove: 0,
        startX: e.clientX,
        startY: e.clientY,
      };
    } else {
      touchTapRef.current.maxCount = Math.max(touchTapRef.current.maxCount, pointersRef.current.size + 1);
    }

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic pointer events
    }

    if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
      gestureRef.current = {
        type: 'pinch',
        startPointerX: (pts[0].x + pts[1].x) / 2,
        startPointerY: (pts[0].y + pts[1].y) / 2,
        startView: { ...view },
        startPinchDist: dist,
        startPinchAngle: angle,
      };
      return;
    }

    if (toolMode === 'zoom') {
      const factor = e.altKey ? 0.8 : 1.25;
      setView((prev) => ({
        ...prev,
        scale: clampViewportScale(prev.scale * factor, isCanvasLocked),
      }));
      return;
    }

    if (spacePressed || toolMode === 'hand' || e.button === 1) {
      if (isCanvasLocked) return;
      gestureRef.current = {
        type: 'pan',
        startPointerX: e.clientX,
        startPointerY: e.clientY,
        startView: { ...view },
        startPinchDist: 0,
        startPinchAngle: 0,
      };
      return;
    }

    if (toolMode === 'eyedropper') {
      const sampled = sampleColorAtClientPos(e.clientX, e.clientY);
      setLoupe({ x: e.clientX, y: e.clientY, color: sampled.hex });
      onEyedropperPick(sampled.hex, sampled.hue);
      return;
    }

    const isDrawTool =
      toolMode === 'pen' ||
      toolMode === 'freehand' ||
      toolMode === 'eraser' ||
      toolMode === 'mask-brush';
    if (shouldRejectSinglePalmOrTouch(e, isDrawTool)) {
      return;
    }

    if (toolMode === 'freehand') {
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      setFreehandPoints([{ x: pt.x, y: pt.y }]);
      gestureRef.current = {
        type: 'draw-freehand',
        startPointerX: e.clientX,
        startPointerY: e.clientY,
        startView: { ...view },
        startPinchDist: 0,
        startPinchAngle: 0,
      };
      return;
    }

    if (toolMode === 'pen') {
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      const gx = activeGridSnapStep ? snapScalarToGrid(pt.x, activeGridSnapStep, 12) : null;
      const gy = activeGridSnapStep ? snapScalarToGrid(pt.y, activeGridSnapStep, 12) : null;
      const nx = Math.round(gx ?? pt.x);
      const ny = Math.round(gy ?? pt.y);
      const newNode: BezierNode = {
        id: `pn_${Date.now()}_${penNodes.length}`,
        x: nx,
        y: ny,
        inX: nx,
        inY: ny,
        outX: nx,
        outY: ny,
        smooth: true,
      };
      setPenNodes((prev) => [...prev, newNode]);
      return;
    }

    if (
      (toolMode === 'eraser' || toolMode === 'mask-brush') &&
      selectedLayer &&
      selectedLayer.type === 'image' &&
      !selectedLayer.locked
    ) {
      await initMaskPaintCanvas(selectedLayer);
      gestureRef.current = {
        type: 'paint-mask',
        startPointerX: e.clientX,
        startPointerY: e.clientY,
        startView: { ...view },
        startPinchDist: 0,
        startPinchAngle: 0,
        startLayer: selectedLayer,
      };
      const pressure = e.pointerType === 'pen' ? Math.max(0.15, e.pressure || 0.65) : 1;
      const tiltMag = e.pointerType === 'pen' ? Math.min(1, Math.hypot(e.tiltX || 0, e.tiltY || 0) / 70) : 0;
      paintBrushOnMask(selectedLayer, e.clientX, e.clientY, pressure, tiltMag);
      return;
    }

    if (toolMode === 'magic-eraser' && selectedLayer && selectedLayer.type === 'image' && selectedLayer.image) {
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      const normX = Math.max(0, Math.min(1, (pt.x - selectedLayer.x) / Math.max(1, selectedLayer.width)));
      const normY = Math.max(0, Math.min(1, (pt.y - selectedLayer.y) / Math.max(1, selectedLayer.height)));
      try {
        const nextMask = await applyMagicColorEraserToMask(
          selectedLayer.image.dataUrl,
          selectedLayer.image.maskDataUrl,
          normX,
          normY,
          magicTolerance,
        );
        onUpdateLayer(
          selectedLayer.id,
          { image: { ...selectedLayer.image, maskDataUrl: nextMask } },
          true,
        );
      } catch {
        // ignore
      }
      return;
    }

    // Clicked empty canvas area -> deselect and pan (pan disabled when canvas locked)
    onSelectLayer(null);
    if (isCanvasLocked) return;
    gestureRef.current = {
      type: 'pan',
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      startView: { ...view },
      startPinchDist: 0,
      startPinchAngle: 0,
    };
  };

  const handleLayerPointerDown = async (e: React.PointerEvent, layer: Layer) => {
    if (isTransformingHandleRef.current) return;
    if (
      toolMode === 'hand' ||
      toolMode === 'zoom' ||
      spacePressed ||
      toolMode === 'pen' ||
      toolMode === 'freehand' ||
      toolMode === 'eyedropper' ||
      toolMode === 'magic-eraser' ||
      toolMode === 'eraser' ||
      toolMode === 'mask-brush'
    ) {
      return; // let viewport drawing / pan / eyedropper handle directly even over existing layers
    }
    e.stopPropagation();
    if (e.pointerType === 'pen') {
      onAutoEngagePalmRejection?.();
    }
    if (shouldRejectSinglePalmOrTouch(e, false)) {
      return;
    }
    onSelectLayer(layer.id);
    if (layer.locked) return;

    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    gestureRef.current = {
      type: 'drag-layer',
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      startView: { ...view },
      startPinchDist: 0,
      startPinchAngle: 0,
      startLayer: { ...layer },
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
      const mv = Math.hypot(e.clientX - touchTapRef.current.startX, e.clientY - touchTapRef.current.startY);
      touchTapRef.current.maxMove = Math.max(touchTapRef.current.maxMove, mv);
    }

    if (e.pointerType === 'pen' && e.buttons > 0) {
      setPenPressurePct(Math.round((e.pressure || 0.5) * 100));
    }

    if (toolMode === 'eyedropper' && pointersRef.current.size === 1) {
      const sampled = sampleColorAtClientPos(e.clientX, e.clientY);
      setLoupe({ x: e.clientX, y: e.clientY, color: sampled.hex });
      onEyedropperPick(sampled.hex, sampled.hue);
      return;
    }

    const g = gestureRef.current;
    if (!g.type) return;

    if (g.type === 'pinch' && pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      const scaleFactor = dist / Math.max(10, g.startPinchDist);
      const nextScale = clampViewportScale(g.startView.scale * scaleFactor, isCanvasLocked);
      const deltaAngle = angle - g.startPinchAngle;
      hasUserManipulatedViewRef.current = true;
      setView({
        x: isCanvasLocked ? g.startView.x : g.startView.x + (midX - g.startPointerX),
        y: isCanvasLocked ? g.startView.y : g.startView.y + (midY - g.startPointerY),
        scale: nextScale,
        rotation: isCanvasLocked
          ? g.startView.rotation
          : Math.abs(deltaAngle) > 8
            ? g.startView.rotation + deltaAngle
            : g.startView.rotation,
      });
      return;
    }

    if (g.type === 'pan') {
      if (isCanvasLocked) return;
      hasUserManipulatedViewRef.current = true;
      setView({
        ...g.startView,
        x: g.startView.x + (e.clientX - g.startPointerX),
        y: g.startView.y + (e.clientY - g.startPointerY),
      });
      return;
    }

    if (g.type === 'draw-freehand') {
      if (shouldRejectSinglePalmOrTouch(e, true)) return;
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      setFreehandPoints((prev) => {
        const last = prev[prev.length - 1];
        if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 2) return prev;
        return [...prev, { x: pt.x, y: pt.y }];
      });
      return;
    }

    if (g.type === 'paint-mask' && g.startLayer) {
      if (shouldRejectSinglePalmOrTouch(e, true)) return;
      const pressure = e.pointerType === 'pen' ? Math.max(0.15, e.pressure || 0.65) : 1;
      const tiltMag = e.pointerType === 'pen' ? Math.min(1, Math.hypot(e.tiltX || 0, e.tiltY || 0) / 70) : 0;
      paintBrushOnMask(g.startLayer, e.clientX, e.clientY, pressure, tiltMag);
      return;
    }

    if (g.type === 'drag-layer' && g.startLayer) {
      const dx = (e.clientX - g.startPointerX) / view.scale;
      const dy = (e.clientY - g.startPointerY) / view.scale;
      let nextX = Math.round(g.startLayer.x + dx);
      let nextY = Math.round(g.startLayer.y + dy);

      if (snapEnabled) {
        const snap = computeSmartSnap(
          { x: nextX, y: nextY, width: g.startLayer.width, height: g.startLayer.height },
          project.layers.filter((l) => l.id !== g.startLayer!.id),
          fullCanvasW,
          fullCanvasH,
          project.slideCount,
          12,
          activeGridSnapStep,
        );
        nextX = snap.x;
        nextY = snap.y;
        setSnapGuides(snap.guides);
      } else {
        setSnapGuides([]);
      }

      onUpdateLayer(g.startLayer.id, { x: nextX, y: nextY }, false);
      return;
    }

    if (g.type === 'resize-layer' && g.startLayer && g.resizeHandle) {
      const dx = (e.clientX - g.startPointerX) / view.scale;
      const dy = (e.clientY - g.startPointerY) / view.scale;
      const sl = g.startLayer;
      let nx = sl.x;
      let ny = sl.y;
      let nw = sl.width;
      let nh = sl.height;

      if (g.resizeHandle.includes('e')) {
        nw = Math.max(24, sl.width + dx);
        if (activeGridSnapStep > 0) {
          const snappedRight = snapScalarToGrid(sl.x + nw, activeGridSnapStep, 10);
          if (snappedRight !== null && snappedRight - sl.x >= 24) nw = snappedRight - sl.x;
        }
      }
      if (g.resizeHandle.includes('s')) {
        nh = Math.max(24, sl.height + dy);
        if (activeGridSnapStep > 0) {
          const snappedBottom = snapScalarToGrid(sl.y + nh, activeGridSnapStep, 10);
          if (snappedBottom !== null && snappedBottom - sl.y >= 24) nh = snappedBottom - sl.y;
        }
      }
      if (g.resizeHandle.includes('w')) {
        let nextLeft = sl.x + dx;
        if (activeGridSnapStep > 0) {
          const snappedLeft = snapScalarToGrid(nextLeft, activeGridSnapStep, 10);
          if (snappedLeft !== null) nextLeft = snappedLeft;
        }
        const maxLeft = sl.x + sl.width - 24;
        nx = Math.min(maxLeft, nextLeft);
        nw = Math.max(24, sl.x + sl.width - nx);
      }
      if (g.resizeHandle.includes('n')) {
        let nextTop = sl.y + dy;
        if (activeGridSnapStep > 0) {
          const snappedTop = snapScalarToGrid(nextTop, activeGridSnapStep, 10);
          if (snappedTop !== null) nextTop = snappedTop;
        }
        const maxTop = sl.y + sl.height - 24;
        ny = Math.min(maxTop, nextTop);
        nh = Math.max(24, sl.y + sl.height - ny);
      }

      const finalW = Math.round(nw);
      const finalH = Math.round(nh);
      const resizePatch: Partial<Layer> = {
        x: Math.round(nx),
        y: Math.round(ny),
        width: finalW,
        height: finalH,
      };
      if (sl.type === 'vector' && sl.vector) {
        resizePatch.vector = scaleVectorDataForSize(sl.vector, finalW, finalH, sl.width, sl.height);
      }

      onUpdateLayer(sl.id, resizePatch, false);
      return;
    }

    if (g.type === 'rotate-layer' && g.startLayer) {
      const el = containerRef.current;
      if (!el) return;
      const sl = g.startLayer;
      const pt = clientToCanvasCoords(e.clientX, e.clientY);
      const cx = sl.x + sl.width / 2;
      const cy = sl.y + sl.height / 2;
      const rawDeg = (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI + 90;
      const snapped = computeNormalizedSnapRotation(rawDeg, 3.5);

      if (snapped.snappedCardinal !== null) {
        if (lastSnappedAngleRef.current !== snapped.snappedCardinal) {
          lastSnappedAngleRef.current = snapped.snappedCardinal;
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try {
              navigator.vibrate(12);
            } catch {
              // ignore unsupported environments
            }
          }
        }
      } else {
        lastSnappedAngleRef.current = null;
      }

      onUpdateLayer(sl.id, { rotation: snapped.angle }, false);

      const rad = (snapped.angle * Math.PI) / 180;
      const handleLocalY = sl.height / 2 + 28 / view.scale;
      const outX = -Math.sin(rad);
      const outY = Math.cos(rad);
      const handleCanvasX = cx + handleLocalY * outX;
      const handleCanvasY = cy + handleLocalY * outY;
      const screenPt = canvasCoordsToScreen(handleCanvasX, handleCanvasY);
      setRotationFeedback({
        angle: snapped.displayAngle,
        snappedCardinal: snapped.snappedCardinal,
        screenX: Math.max(44, Math.min(viewportSize.width - 44, screenPt.x + outX * 34)),
        screenY: Math.max(24, Math.min(viewportSize.height - 24, screenPt.y + outY * 34)),
      });
      return;
    }

    if (g.type === 'drag-node' && g.startLayer && g.startLayer.vector?.nodes && g.nodeIndex !== undefined) {
      const dx = (e.clientX - g.startPointerX) / view.scale;
      const dy = (e.clientY - g.startPointerY) / view.scale;
      const nodes = g.startLayer.vector.nodes.map((n, idx) => {
        if (idx !== g.nodeIndex) return n;
        if (g.handleType === 'in') {
          return { ...n, inX: n.inX + dx, inY: n.inY + dy };
        }
        if (g.handleType === 'out') {
          return { ...n, outX: n.outX + dx, outY: n.outY + dy };
        }
        let targetX = n.x + dx;
        let targetY = n.y + dy;
        if (activeGridSnapStep > 0) {
          const sx = snapScalarToGrid(g.startLayer!.x + targetX, activeGridSnapStep, 10);
          const sy = snapScalarToGrid(g.startLayer!.y + targetY, activeGridSnapStep, 10);
          if (sx !== null) targetX = sx - g.startLayer!.x;
          if (sy !== null) targetY = sy - g.startLayer!.y;
        }
        const deltaX = targetX - n.x;
        const deltaY = targetY - n.y;
        return {
          ...n,
          x: targetX,
          y: targetY,
          inX: n.inX + deltaX,
          inY: n.inY + deltaY,
          outX: n.outX + deltaX,
          outY: n.outY + deltaY,
        };
      });

      onUpdateLayer(
        g.startLayer.id,
        {
          vector: {
            ...g.startLayer.vector,
            shapeKind: 'path',
            nodes,
            pathData: nodesToSvgPath(nodes, g.startLayer.vector.closed ?? true),
          },
        },
        false,
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    isTransformingHandleRef.current = false;
    setPenPressurePct(null);

    if (pointersRef.current.size === 0) {
      const elapsed = performance.now() - touchTapRef.current.startTime;
      if (elapsed < 280 && touchTapRef.current.maxMove < 14) {
        if (touchTapRef.current.maxCount === 2) {
          onUndoGesture?.();
        } else if (touchTapRef.current.maxCount === 3) {
          onRedoGesture?.();
        }
      }
      touchTapRef.current.maxCount = 0;
    }

    const g = gestureRef.current;
    if (g.type === 'draw-freehand') {
      const built = buildFreehandVectorStroke(freehandPoints, drawSmoothing);
      setFreehandPoints([]);
      gestureRef.current.type = null;
      if (built) {
        const newLayer: Layer = {
          id: `lyr_fh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: lang === 'ar' ? 'رسم حر' : 'Freehand Stroke',
          type: 'vector',
          x: Math.round(built.x),
          y: Math.round(built.y),
          width: Math.round(built.width),
          height: Math.round(built.height),
          rotation: 0,
          opacity: 100,
          visible: true,
          locked: false,
          blendMode: 'normal',
          vector: {
            shapeKind: 'path',
            pathData: built.pathData,
            nodes: built.nodes,
            closed: false,
            fillType: 'none',
            fillColor: drawColor,
            gradientStops: [
              { offset: 0, color: drawColor },
              { offset: 100, color: '#FFFFFF' },
            ],
            gradientAngle: 135,
            strokeColor: drawColor,
            strokeWidth: Math.max(2, drawSize),
            cornerRadius: 0,
            sides: 4,
            innerRadiusRatio: 0.5,
          },
        };
        onAddLayer(newLayer);
      }
      return;
    }
    if (
      g.type &&
      ['drag-layer', 'resize-layer', 'rotate-layer', 'drag-node', 'paint-mask'].includes(g.type) &&
      g.startLayer
    ) {
      const curr = project.layers.find((l) => l.id === g.startLayer!.id);
      if (curr) {
        onUpdateLayer(curr.id, {}, true);
      }
    }
    gestureRef.current.type = null;
    setSnapGuides([]);
    setRotationFeedback(null);
    lastSnappedAngleRef.current = null;
    if (toolMode !== 'eyedropper') {
      setLoupe(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    hasUserManipulatedViewRef.current = true;
    const factor = e.deltaY < 0 ? 1.09 : 0.91;
    setView((prev) => ({
      ...prev,
      scale: clampViewportScale(prev.scale * factor, isCanvasLocked),
    }));
  };

  const renderLayerDOM = (layer: Layer) => {
    const commonStyle: React.CSSProperties = {
      position: 'absolute',
      left: `${layer.x}px`,
      top: `${layer.y}px`,
      width: `${layer.width}px`,
      height: `${layer.height}px`,
      opacity: layer.opacity / 100,
      transform: `rotate(${layer.rotation}deg)`,
      mixBlendMode: layer.blendMode,
      pointerEvents: layer.locked || toolMode === 'freehand' || toolMode === 'pen' ? 'none' : 'auto',
      display: layer.visible ? undefined : 'none',
    };

    if (layer.type === 'vector' && layer.vector) {
      const v = layer.vector;
      if (v.shapeKind === 'svg' && v.svgMarkup) {
        const markup =
          v.fillType === 'solid' && v.fillColor
            ? v.svgMarkup.replace(/<svg([^>]*)>/i, `<svg$1 fill="${v.fillColor}">`)
            : v.svgMarkup;
        const svgUrl = `data:image/svg+xml;utf8,${encodeURIComponent(markup)}`;
        return (
          <div
            key={layer.id}
            style={commonStyle}
            onPointerDown={(e) => handleLayerPointerDown(e, layer)}
            className="select-none cursor-move"
          >
            <img
              src={svgUrl}
              alt={layer.name}
              draggable={false}
              className="w-full h-full object-fill pointer-events-none"
            />
          </div>
        );
      }

      const d =
        v.pathData ||
        generateParametricPath(v.shapeKind, layer.width, layer.height, {
          cornerRadius: v.cornerRadius,
          sides: v.sides,
          innerRadiusRatio: v.innerRadiusRatio,
        });
      const gradId = `vgrad_${layer.id}`;
      return (
        <div
          key={layer.id}
          style={commonStyle}
          onPointerDown={(e) => handleLayerPointerDown(e, layer)}
          className="select-none cursor-move"
        >
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${layer.width} ${layer.height}`}
            preserveAspectRatio="none"
            className="block overflow-visible pointer-events-none"
          >
            {v.fillType === 'gradient' && (
              <defs>
                <linearGradient
                  id={gradId}
                  gradientTransform={`rotate(${v.gradientAngle} 0.5 0.5)`}
                >
                  {v.gradientStops.map((s, idx) => (
                    <stop key={idx} offset={`${s.offset}%`} stopColor={s.color} />
                  ))}
                </linearGradient>
              </defs>
            )}
            <path
              d={d}
              fillRule={v.shapeKind === 'frame' ? 'evenodd' : 'nonzero'}
              fill={
                v.fillType === 'none'
                  ? 'transparent'
                  : v.fillType === 'gradient'
                    ? `url(#${gradId})`
                    : v.fillColor
              }
              stroke={v.strokeWidth > 0 ? v.strokeColor : 'none'}
              strokeWidth={v.strokeWidth}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        </div>
      );
    }

    if (layer.type === 'text' && layer.textStyle) {
      const st = layer.textStyle;
      const shaped = applyArabicKashida(layer.text ?? '', st.kashidaLevel);
      const isCurved = Math.abs(st.curveAngle) >= 2 && !shaped.includes('\n');
      const arcChars = isCurved
        ? computeArcCharacterPositions(shaped, st.curveAngle, Math.max(120, layer.width * 0.45))
        : [];
      const orderedArc = /[\u0600-\u06FF]/.test(shaped) ? [...arcChars].reverse() : arcChars;

      const textShadowParts: string[] = [];
      if (st.outerGlowBlur > 0) {
        textShadowParts.push(`0 0 ${st.outerGlowBlur}px ${st.outerGlowColor}`);
      }
      if (st.shadowBlur > 0 || st.shadowOffsetX !== 0 || st.shadowOffsetY !== 0) {
        textShadowParts.push(
          `${st.shadowOffsetX}px ${st.shadowOffsetY}px ${st.shadowBlur}px ${st.shadowColor}`,
        );
      }

      const gradBg =
        st.fillType === 'gradient'
          ? `linear-gradient(${st.gradientAngle}deg, ${st.gradientStops
              .map((s) => `${s.color} ${s.offset}%`)
              .join(', ')})`
          : undefined;

      return (
        <div
          key={layer.id}
          style={{
            ...commonStyle,
            backgroundColor: st.pillBgEnabled ? st.pillBgColor : 'transparent',
            borderRadius: st.pillBgEnabled ? `${st.pillBgRadius}px` : undefined,
            padding: st.pillBgEnabled ? `${st.pillBgPaddingY}px ${st.pillBgPaddingX}px` : undefined,
          }}
          onPointerDown={(e) => handleLayerPointerDown(e, layer)}
          className="flex items-center justify-center select-none cursor-move"
        >
          {isCurved ? (
            <div className="relative w-full h-full pointer-events-none">
              {orderedArc.map((item, idx) => (
                <span
                  key={idx}
                  style={{
                    position: 'absolute',
                    left: `${layer.width / 2 + item.xOffset}px`,
                    top: `${layer.height / 2 + item.yOffset}px`,
                    transform: `translate(-50%, -50%) rotate(${item.angleRad * (st.curveAngle >= 0 ? 1 : -1)}rad)`,
                    fontFamily: `"${st.fontFamily}", "Cairo", sans-serif`,
                    fontSize: `${st.fontSize}px`,
                    fontWeight: st.fontWeight,
                    fontStyle: st.fontStyle,
                    color: st.color,
                    WebkitTextStroke: st.strokeWidth > 0 ? `${st.strokeWidth}px ${st.strokeColor}` : undefined,
                    textShadow: textShadowParts.join(', ') || undefined,
                    whiteSpace: 'pre',
                  }}
                >
                  {item.char}
                </span>
              ))}
            </div>
          ) : (
            <div
              dir="auto"
              style={{
                width: '100%',
                fontFamily: `"${st.fontFamily}", "Cairo", sans-serif`,
                fontSize: `${st.fontSize}px`,
                fontWeight: st.fontWeight,
                fontStyle: st.fontStyle,
                lineHeight: st.lineHeight,
                letterSpacing: `${st.letterSpacing}px`,
                textAlign: st.align,
                color: st.fillType === 'gradient' ? 'transparent' : st.color,
                backgroundImage:
                  st.fillType === 'gradient'
                    ? gradBg
                    : st.fillType === 'image' && st.textureDataUrl
                      ? `url(${st.textureDataUrl})`
                      : undefined,
                WebkitBackgroundClip: st.fillType !== 'solid' ? 'text' : undefined,
                backgroundClip: st.fillType !== 'solid' ? 'text' : undefined,
                WebkitTextStroke: st.strokeWidth > 0 ? `${st.strokeWidth}px ${st.strokeColor}` : undefined,
                textShadow: textShadowParts.join(', ') || undefined,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
              className="pointer-events-none"
            >
              {shaped}
            </div>
          )}
        </div>
      );
    }

    if (layer.type === 'image' && layer.image) {
      const adj = layer.image.adjustments;
      const cssFilter = [
        `brightness(${100 + adj.brightness + adj.exposure * 0.6}%)`,
        `contrast(${100 + adj.contrast}%)`,
        adj.preset === 'mono' || layer.image.selectiveColor.enabled
          ? 'grayscale(100%)'
          : `saturate(${100 + adj.saturation}%)`,
        adj.warmth > 0 ? `sepia(${Math.min(60, adj.warmth * 0.6)}%)` : '',
        adj.blur > 0 ? `blur(${adj.blur}px)` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const crop = layer.image.crop || { x: 0, y: 0, w: 1, h: 1 };

      return (
        <div
          key={layer.id}
          style={{
            ...commonStyle,
            overflow: 'hidden',
            WebkitMaskImage: layer.image.maskDataUrl ? `url(${layer.image.maskDataUrl})` : undefined,
            maskImage: layer.image.maskDataUrl ? `url(${layer.image.maskDataUrl})` : undefined,
            WebkitMaskSize: '100% 100%',
            maskSize: '100% 100%',
          }}
          onPointerDown={(e) => handleLayerPointerDown(e, layer)}
          className="select-none cursor-move"
        >
          <img
            src={layer.image.dataUrl}
            alt={layer.name}
            draggable={false}
            style={{
              width: `${100 / Math.max(0.05, crop.w)}%`,
              height: `${100 / Math.max(0.05, crop.h)}%`,
              maxWidth: 'none',
              transform: `translate(${-crop.x * 100}%, ${-crop.y * 100}%)`,
              filter: cssFilter,
            }}
            className="object-cover pointer-events-none"
          />
          {adj.vignette > 0 && (
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(circle, transparent 42%, rgba(0,0,0,${adj.vignette / 115}) 100%)`,
              }}
            />
          )}
        </div>
      );
    }

    return null;
  };

  const bgStyle: React.CSSProperties =
    project.background.type === 'image' && project.background.imageDataUrl
      ? {
          backgroundImage: `url(${project.background.imageDataUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : project.background.type === 'gradient' && project.background.gradientTo
        ? {
            background: `linear-gradient(${project.background.gradientAngle ?? 135}deg, ${project.background.color}, ${project.background.gradientTo})`,
          }
        : project.background.type === 'solid'
          ? { backgroundColor: project.background.color }
          : {};

  const globalCssFilter = buildGlobalArtboardCssFilter(project.globalAdjustments);

  const darkBgGrid =
    project.background.type === 'transparent'
      ? typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
      : isHexColorDark(project.background.color);

  const minorGridColor = darkBgGrid ? 'rgba(255, 255, 255, 0.09)' : 'rgba(9, 9, 11, 0.08)';
  const majorGridColor = darkBgGrid ? 'rgba(255, 184, 0, 0.34)' : 'rgba(180, 110, 0, 0.34)';

  const floatingBarPos = useMemo(() => {
    if (!selectedLayer || !selectedLayer.visible) return null;
    return computeScreenFloatingBarPosition(
      selectedLayer,
      view,
      fullCanvasW,
      fullCanvasH,
      viewportSize.width,
      viewportSize.height,
    );
  }, [fullCanvasH, fullCanvasW, selectedLayer, view, viewportSize.height, viewportSize.width]);

  return (
    <div
      ref={containerRef}
      data-testid="studio-canvas-viewport"
      onPointerDown={handleBackgroundPointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      style={{
        touchAction: 'none',
        ['--canvas-zoom' as string]: String(view.scale),
      }}
      className={`relative flex-1 w-full h-full overflow-hidden touch-none select-none bg-zinc-200/70 dark:bg-[#050507] ${
        toolMode === 'hand' || spacePressed
          ? isCanvasLocked
            ? 'cursor-not-allowed'
            : 'cursor-grab active:cursor-grabbing'
          : toolMode === 'zoom'
            ? 'cursor-zoom-in'
            : toolMode === 'pen' || toolMode === 'freehand' || toolMode === 'eyedropper'
              ? 'cursor-crosshair'
              : ''
      }`}
    >
      {/* Transformed Artboard Stack */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: `${fullCanvasW}px`,
          height: `${fullCanvasH}px`,
          transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.scale}) rotate(${view.rotation}deg)`,
          transformOrigin: 'center center',
        }}
        className="shadow-2xl ring-1 ring-black/20 dark:ring-white/15 checkerboard-bg"
      >
        {/* Artboard Background & Layers (with optional global artboard adjustments) */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={globalCssFilter ? { filter: globalCssFilter } : undefined}
        >
          {/* Artboard Background Layer */}
          {project.background.type !== 'transparent' && (
            <div className="absolute inset-0 pointer-events-none" style={bgStyle} />
          )}

          {/* Layers */}
          {project.layers.map((layer) => renderLayerDOM(layer))}
        </div>

        {/* Multi-Artboard Carousel Slice Guides */}
        {project.slideCount > 1 &&
          Array.from({ length: project.slideCount }).map((_, idx) => (
            <div
              key={idx}
              style={{
                position: 'absolute',
                left: `${idx * project.width}px`,
                top: 0,
                width: `${project.width}px`,
                height: `${project.height}px`,
              }}
              className="pointer-events-none border-r border-dashed border-[#FFB800]/55"
            >
              <span
                style={{ transform: `scale(${1 / Math.max(0.2, view.scale)})`, transformOrigin: 'top left' }}
                className="inline-block m-2 px-2 py-0.5 rounded bg-[#09090B]/80 text-[#FFB800] text-xs font-mono tabular-nums"
              >
                {idx + 1}/{project.slideCount}
              </span>
            </div>
          ))}

        {/* Crisp Adaptive Major/Minor Grid Overlay (Synced to Artboard Zoom/Pan) */}
        {showGrid && (
          <div
            data-testid="studio-canvas-grid"
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none z-20"
            style={{
              backgroundImage: [
                `linear-gradient(to right, ${minorGridColor} 1px, transparent 1px)`,
                `linear-gradient(to bottom, ${minorGridColor} 1px, transparent 1px)`,
                `linear-gradient(to right, ${majorGridColor} 1.5px, transparent 1.5px)`,
                `linear-gradient(to bottom, ${majorGridColor} 1.5px, transparent 1.5px)`,
              ].join(', '),
              backgroundSize: [
                `${minorGridStep}px ${minorGridStep}px`,
                `${minorGridStep}px ${minorGridStep}px`,
                `${majorGridStep}px ${majorGridStep}px`,
                `${majorGridStep}px ${majorGridStep}px`,
              ].join(', '),
            }}
          />
        )}

        {/* Yellow Magnetic Smart Alignment Guides */}
        {snapGuides.map((g, idx) =>
          g.axis === 'x' ? (
            <div
              key={`gx_${idx}`}
              style={{ left: `${g.position}px`, top: 0, bottom: 0, width: `${Math.max(1.5, 2 / view.scale)}px` }}
              className="absolute bg-[#FFB800] pointer-events-none z-30 shadow-[0_0_8px_#FFB800]"
            />
          ) : (
            <div
              key={`gy_${idx}`}
              style={{ top: `${g.position}px`, left: 0, right: 0, height: `${Math.max(1.5, 2 / view.scale)}px` }}
              className="absolute bg-[#FFB800] pointer-events-none z-30 shadow-[0_0_8px_#FFB800]"
            />
          ),
        )}

        {/* Freehand Brush Live Stroke Preview */}
        {toolMode === 'freehand' && freehandPoints.length > 1 && (
          <svg
            width={fullCanvasW}
            height={fullCanvasH}
            className="absolute inset-0 pointer-events-none z-40 overflow-visible"
          >
            <polyline
              points={freehandPoints.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={drawColor}
              strokeWidth={Math.max(2, drawSize)}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}

        {/* Pen Tool Live Overlay */}
        {toolMode === 'pen' && penNodes.length > 0 && (
          <svg
            width={fullCanvasW}
            height={fullCanvasH}
            className="absolute inset-0 pointer-events-none z-40 overflow-visible"
          >
            <path
              d={nodesToSvgPath(penNodes, false)}
              fill="none"
              stroke="#FFB800"
              strokeWidth={Math.max(2, 3 / view.scale)}
            />
            {penNodes.map((n, i) => (
              <circle
                key={n.id}
                cx={n.x}
                cy={n.y}
                r={Math.max(5, 7 / view.scale)}
                fill={i === 0 ? '#FFB800' : '#FFFFFF'}
                stroke="#09090B"
                strokeWidth={Math.max(1.5, 2 / view.scale)}
              />
            ))}
          </svg>
        )}

        {/* Selected Layer Transform Box + Bezier Node Handles (suppressed during freehand/pen drawing) */}
        {selectedLayer && selectedLayer.visible && toolMode !== 'freehand' && toolMode !== 'pen' && (
          <div
            style={{
              position: 'absolute',
              left: `${selectedLayer.x}px`,
              top: `${selectedLayer.y}px`,
              width: `${selectedLayer.width}px`,
              height: `${selectedLayer.height}px`,
              transform: `rotate(${selectedLayer.rotation}deg)`,
            }}
            className="pointer-events-none z-30"
          >
            {/* Subtle Solar-Gold Center Alignment Crosshairs when magnetically snapped */}
            {rotationFeedback && rotationFeedback.snappedCardinal !== null && (
              <div
                data-testid="rotation-snap-crosshairs"
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none overflow-visible"
              >
                <div
                  style={{ height: `${Math.max(1, 1.5 / view.scale)}px` }}
                  className="absolute left-[-18%] right-[-18%] top-1/2 -translate-y-1/2 bg-[#FFB800]/80 shadow-[0_0_8px_rgba(255,184,0,0.65)]"
                />
                <div
                  style={{ width: `${Math.max(1, 1.5 / view.scale)}px` }}
                  className="absolute top-[-18%] bottom-[-18%] left-1/2 -translate-x-1/2 bg-[#FFB800]/80 shadow-[0_0_8px_rgba(255,184,0,0.65)]"
                />
              </div>
            )}

            {/* Outer Bounding Outline & Resize/Rotate Handles (hidden in Bezier point-edit mode) */}
            {toolMode !== 'node-edit' && (
              <>
                <div
                  data-testid="selected-layer-outline"
                  style={{ borderWidth: `${Math.max(1.5, 2 / view.scale)}px` }}
                  className="absolute inset-0 border-[#FFB800] border-solid"
                />

                {!selectedLayer.locked && toolMode === 'select' && (
                  <>
                    {(
                      [
                        { id: 'nw', left: '0%', top: '0%', cursor: 'cursor-nwse-resize' },
                        { id: 'n', left: '50%', top: '0%', cursor: 'cursor-ns-resize' },
                        { id: 'ne', left: '100%', top: '0%', cursor: 'cursor-nesw-resize' },
                        { id: 'e', left: '100%', top: '50%', cursor: 'cursor-ew-resize' },
                        { id: 'se', left: '100%', top: '100%', cursor: 'cursor-nwse-resize' },
                        { id: 's', left: '50%', top: '100%', cursor: 'cursor-ns-resize' },
                        { id: 'sw', left: '0%', top: '100%', cursor: 'cursor-nesw-resize' },
                        { id: 'w', left: '0%', top: '50%', cursor: 'cursor-ew-resize' },
                      ] as const
                    ).map((handle) => (
                      <div
                        key={handle.id}
                        data-testid={`resize-handle-${handle.id}`}
                        style={{
                          left: handle.left,
                          top: handle.top,
                          width: '38px',
                          height: '38px',
                          touchAction: 'none',
                          transform: 'translate(-50%, -50%) scale(calc(1 / var(--canvas-zoom, 1)))',
                          transformOrigin: 'center center',
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          isTransformingHandleRef.current = true;
                          try {
                            e.currentTarget.setPointerCapture(e.pointerId);
                          } catch {
                            // ignore synthetic events
                          }
                          gestureRef.current = {
                            type: 'resize-layer',
                            startPointerX: e.clientX,
                            startPointerY: e.clientY,
                            startView: { ...view },
                            startPinchDist: 0,
                            startPinchAngle: 0,
                            startLayer: JSON.parse(JSON.stringify(selectedLayer)),
                            resizeHandle: handle.id,
                          };
                        }}
                        onPointerUp={(e) => {
                          isTransformingHandleRef.current = false;
                          try {
                            e.currentTarget.releasePointerCapture(e.pointerId);
                          } catch {
                            // ignore
                          }
                        }}
                        className={`absolute pointer-events-auto flex items-center justify-center ${handle.cursor}`}
                      >
                        <span className="w-3.5 h-3.5 rounded-full bg-white border-2 border-[#FFB800] shadow-md pointer-events-none" />
                      </div>
                    ))}

                    {/* Bottom Rotate Knob (38x38 touch target + zoom compensation) */}
                    <div
                      data-testid="rotate-handle"
                      style={{
                        left: '50%',
                        top: `calc(100% + ${28 / view.scale}px)`,
                        width: '38px',
                        height: '38px',
                        touchAction: 'none',
                        transform: 'translate(-50%, -50%) scale(calc(1 / var(--canvas-zoom, 1)))',
                        transformOrigin: 'center center',
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        isTransformingHandleRef.current = true;
                        lastSnappedAngleRef.current = null;
                        const initSnapped = computeNormalizedSnapRotation(selectedLayer.rotation, 3.5);
                        const cx = selectedLayer.x + selectedLayer.width / 2;
                        const cy = selectedLayer.y + selectedLayer.height / 2;
                        const rad = (initSnapped.angle * Math.PI) / 180;
                        const handleLocalY = selectedLayer.height / 2 + 28 / view.scale;
                        const outX = -Math.sin(rad);
                        const outY = Math.cos(rad);
                        const screenPt = canvasCoordsToScreen(
                          cx + handleLocalY * outX,
                          cy + handleLocalY * outY,
                        );
                        setRotationFeedback({
                          angle: initSnapped.displayAngle,
                          snappedCardinal: initSnapped.snappedCardinal,
                          screenX: Math.max(44, Math.min(viewportSize.width - 44, screenPt.x + outX * 34)),
                          screenY: Math.max(24, Math.min(viewportSize.height - 24, screenPt.y + outY * 34)),
                        });
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                        gestureRef.current = {
                          type: 'rotate-layer',
                          startPointerX: e.clientX,
                          startPointerY: e.clientY,
                          startView: { ...view },
                          startPinchDist: 0,
                          startPinchAngle: 0,
                          startLayer: { ...selectedLayer },
                        };
                      }}
                      onPointerUp={(e) => {
                        isTransformingHandleRef.current = false;
                        setRotationFeedback(null);
                        lastSnappedAngleRef.current = null;
                        try {
                          e.currentTarget.releasePointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                      }}
                      className="absolute pointer-events-auto flex items-center justify-center cursor-grab"
                    >
                      <span className="w-4 h-4 rounded-full bg-[#FFB800] border-2 border-[#09090B] shadow-md pointer-events-none" />
                    </div>
                  </>
                )}
              </>
            )}

            {/* Bezier Node Editor Handles (38x38px zoom-compensated touch targets) */}
            {toolMode === 'node-edit' && selectedLayer.type === 'vector' && selectedLayer.vector?.nodes && (
              <svg
                width={selectedLayer.width}
                height={selectedLayer.height}
                className="absolute inset-0 overflow-visible pointer-events-auto"
              >
                {selectedLayer.vector.nodes.map((node, idx) => (
                  <g key={node.id}>
                    <line
                      x1={node.x}
                      y1={node.y}
                      x2={node.inX}
                      y2={node.inY}
                      stroke="#FFB800"
                      strokeWidth={Math.max(1, 1.5 / view.scale)}
                    />
                    <line
                      x1={node.x}
                      y1={node.y}
                      x2={node.outX}
                      y2={node.outY}
                      stroke="#FFB800"
                      strokeWidth={Math.max(1, 1.5 / view.scale)}
                    />
                    <g
                      transform={`translate(${node.inX}, ${node.inY}) scale(${1 / view.scale})`}
                      style={{ touchAction: 'none' }}
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        isTransformingHandleRef.current = true;
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                        gestureRef.current = {
                          type: 'drag-node',
                          startPointerX: e.clientX,
                          startPointerY: e.clientY,
                          startView: { ...view },
                          startPinchDist: 0,
                          startPinchAngle: 0,
                          startLayer: JSON.parse(JSON.stringify(selectedLayer)),
                          nodeIndex: idx,
                          handleType: 'in',
                        };
                      }}
                    >
                      <circle r={19} fill="transparent" />
                      <circle r={5} fill="#FFB800" stroke="#09090B" strokeWidth={1.5} />
                    </g>
                    <g
                      transform={`translate(${node.outX}, ${node.outY}) scale(${1 / view.scale})`}
                      style={{ touchAction: 'none' }}
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        isTransformingHandleRef.current = true;
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                        gestureRef.current = {
                          type: 'drag-node',
                          startPointerX: e.clientX,
                          startPointerY: e.clientY,
                          startView: { ...view },
                          startPinchDist: 0,
                          startPinchAngle: 0,
                          startLayer: JSON.parse(JSON.stringify(selectedLayer)),
                          nodeIndex: idx,
                          handleType: 'out',
                        };
                      }}
                    >
                      <circle r={19} fill="transparent" />
                      <circle r={5} fill="#FFB800" stroke="#09090B" strokeWidth={1.5} />
                    </g>
                    <g
                      transform={`translate(${node.x}, ${node.y}) scale(${1 / view.scale})`}
                      style={{ touchAction: 'none' }}
                      className="cursor-move"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.preventDefault();
                        isTransformingHandleRef.current = true;
                        try {
                          e.currentTarget.setPointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                        gestureRef.current = {
                          type: 'drag-node',
                          startPointerX: e.clientX,
                          startPointerY: e.clientY,
                          startView: { ...view },
                          startPinchDist: 0,
                          startPinchAngle: 0,
                          startLayer: JSON.parse(JSON.stringify(selectedLayer)),
                          nodeIndex: idx,
                          handleType: 'anchor',
                        };
                      }}
                    >
                      <circle r={19} fill="transparent" />
                      <rect x={-6} y={-6} width={12} height={12} fill="#FFFFFF" stroke="#09090B" strokeWidth={2} />
                    </g>
                  </g>
                ))}
              </svg>
            )}
          </div>
        )}
      </div>

      {/* True Screen-Space Floating Action Bar Above Selected Layer (Unscaled at any zoom) */}
      {selectedLayer &&
        selectedLayer.visible &&
        floatingBarPos &&
        toolMode !== 'node-edit' &&
        toolMode !== 'freehand' &&
        toolMode !== 'pen' &&
        !rotationFeedback && (
        <div
          data-testid="layer-floating-bar"
          style={{
            left: `${floatingBarPos.centerX}px`,
            top: `${floatingBarPos.top}px`,
            height: '42px',
            padding: '0 8px',
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="tayf-pop-enter absolute -translate-x-1/2 z-[60] flex items-center gap-1 rounded-xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/15 shadow-lg"
        >
          <button
            type="button"
            aria-label={t(lang, 'duplicate')}
            onClick={() => onDuplicateLayer(selectedLayer.id)}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-zinc-700 dark:text-zinc-200 hover:text-[#B87A00] dark:hover:text-[#FFB800] hover:bg-zinc-100 dark:hover:bg-white/10 transition"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={selectedLayer.locked ? t(lang, 'unlock') : t(lang, 'lock')}
            onClick={() => onUpdateLayer(selectedLayer.id, { locked: !selectedLayer.locked }, true)}
            className={`w-9 h-9 flex items-center justify-center rounded-lg transition ${
              selectedLayer.locked
                ? 'text-[#B87A00] dark:text-[#FFB800] bg-[#FFB800]/15'
                : 'text-zinc-700 dark:text-zinc-200 hover:text-[#B87A00] dark:hover:text-[#FFB800] hover:bg-zinc-100 dark:hover:bg-white/10'
            }`}
          >
            {selectedLayer.locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
          </button>
          <button
            type="button"
            aria-label={t(lang, 'hide')}
            onClick={() => onUpdateLayer(selectedLayer.id, { visible: false }, true)}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-zinc-700 dark:text-zinc-200 hover:text-[#B87A00] dark:hover:text-[#FFB800] hover:bg-zinc-100 dark:hover:bg-white/10 transition"
          >
            <EyeOff className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label={t(lang, 'delete')}
            onClick={() => onDeleteLayer(selectedLayer.id)}
            className="w-9 h-9 flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/15 transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Live Screen-Space Floating Rotation Degree Badge (0°–360°, highlights Solar-Gold when magnetically snapped) */}
      {rotationFeedback && (
        <div
          data-testid="rotation-degree-badge"
          style={{
            left: `${rotationFeedback.screenX}px`,
            top: `${rotationFeedback.screenY}px`,
          }}
          className={`absolute -translate-x-1/2 -translate-y-1/2 z-[70] pointer-events-none px-2.5 py-1 rounded-full text-xs font-mono font-bold tabular-nums shadow-xl transition-colors duration-100 ${
            rotationFeedback.snappedCardinal !== null
              ? 'bg-[#FFB800] text-[#09090B] ring-2 ring-[#FFB800]/45'
              : 'bg-[#09090B]/95 text-white border border-white/20'
          }`}
        >
          {rotationFeedback.angle}°
        </div>
      )}

      {/* Pen Tool Floating Finish Bar */}
      {toolMode === 'pen' && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-2xl bg-[#09090B]/90 border border-[#FFB800]/40 px-3 py-2 text-xs text-zinc-100 shadow-xl backdrop-blur-md"
        >
          <span>{lang === 'ar' ? `نقاط القلم: ${penNodes.length}` : `Pen Nodes: ${penNodes.length}`}</span>
          <button
            type="button"
            onClick={commitPenPath}
            className="flex items-center gap-1 rounded-lg bg-[#FFB800] px-3 py-1 font-semibold text-[#09090B]"
          >
            <Check className="w-3.5 h-3.5" />
            {lang === 'ar' ? 'إغلاق المسار' : 'Finish Path'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPenNodes([]);
              onSetToolMode('select');
            }}
            className="p-1 rounded-lg text-zinc-400 hover:text-white"
            aria-label={t(lang, 'close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Node Edit / Active Brush Floating Indicator */}
      {(toolMode === 'node-edit' ||
        toolMode === 'freehand' ||
        toolMode === 'eraser' ||
        toolMode === 'mask-brush' ||
        toolMode === 'magic-eraser' ||
        toolMode === 'eyedropper' ||
        toolMode === 'hand' ||
        toolMode === 'zoom') && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-2xl bg-[#09090B] border border-white/15 px-3 py-1.5 text-xs text-zinc-100 shadow-lg"
        >
          <span className="text-[#FFB800] font-semibold">
            {toolMode === 'node-edit'
              ? t(lang, 'editNodes')
              : toolMode === 'freehand'
                ? (lang === 'ar' ? 'رسم حر' : 'Freehand Draw')
                : toolMode === 'eraser'
                  ? t(lang, 'manualEraser')
                  : toolMode === 'mask-brush'
                    ? t(lang, 'maskBrush')
                    : toolMode === 'magic-eraser'
                      ? t(lang, 'magicEraser')
                      : toolMode === 'hand'
                        ? (lang === 'ar' ? 'أداة التحريك (اليد)' : 'Hand Tool')
                        : toolMode === 'zoom'
                          ? (lang === 'ar' ? 'أداة التكبير والتصغير' : 'Zoom Tool')
                          : t(lang, 'eyedropper')}
          </span>
          {penPressurePct !== null && (
            <span className="font-mono text-[11px] text-zinc-300 tabular-nums">
              P:{penPressurePct}%
            </span>
          )}
          <button
            type="button"
            onClick={() => onSetToolMode('select')}
            className="rounded-lg bg-[#FFB800] px-2.5 py-1 font-semibold text-[#09090B]"
          >
            {lang === 'ar' ? 'تم' : 'Done'}
          </button>
        </div>
      )}

      {/* Magnifier Eyedropper Loupe */}
      {loupe && (
        <div
          style={{ left: `${loupe.x}px`, top: `${loupe.y - 54}px` }}
          className="fixed -translate-x-1/2 -translate-y-1/2 z-50 pointer-events-none flex flex-col items-center gap-1"
        >
          <div
            style={{ backgroundColor: loupe.color }}
            className="w-12 h-12 rounded-full border-4 border-[#FFB800] shadow-2xl"
          />
          <span className="px-2 py-0.5 rounded bg-[#09090B] text-white text-[11px] font-mono tabular-nums border border-white/20">
            {loupe.color}
          </span>
        </div>
      )}

      {/* Zoom & View-Lock Indicator Badge in Bottom Corner */}
      <button
        type="button"
        data-testid="canvas-zoom-indicator"
        aria-label={
          isCanvasLocked
            ? lang === 'ar'
              ? 'الصفحة مثبتة — اضغط لإلغاء التثبيت'
              : 'Canvas view locked — tap to unlock'
            : lang === 'ar'
              ? 'نسبة التكبير — اضغط للملاءمة'
              : 'Canvas zoom — tap to fit'
        }
        onClick={(e) => {
          e.stopPropagation();
          if (isCanvasLocked) {
            onToggleCanvasLock?.();
          } else {
            fitCanvasToViewport(focusSlideIndex);
          }
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className={`absolute bottom-3 start-3 z-20 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums flex items-center gap-1.5 border transition ${
          isCanvasLocked
            ? 'bg-[#121216] border-[#FFB800]/70 text-[#FFB800] shadow-lg'
            : 'bg-black/75 hover:bg-black/90 text-white border-white/10'
        }`}
      >
        {isCanvasLocked && <Lock className="w-3 h-3 shrink-0" />}
        <span>{Math.round(view.scale * 100)}%</span>
      </button>
    </div>
  );
};
