import React from 'react';
import { Combine, GitCompare, Minus, PenTool, Spline } from 'lucide-react';
import { BooleanOpType, executeVectorBooleanOp } from '../../../engine/vector/booleanOps';
import { generateParametricPath, shapeToBezierNodes } from '../../../engine/vector/shapes';
import { Language, Layer, SavedPaletteRecord, StudioToolMode, VectorData } from '../../../types/tayf';
import { t } from '../../../utils/i18n';
import { ColorSwatchButton } from '../ColorPickerPopover';

interface VectorToolsProps {
  lang: Language;
  layer: Layer;
  allLayers: Layer[];
  palettes?: SavedPaletteRecord[];
  onRequestEyedropper?: () => void;
  toolMode: StudioToolMode;
  onSetToolMode: (mode: StudioToolMode) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>, commit?: boolean) => void;
  onApplyBooleanOp: (topId: string, bottomId: string, resultLayer: Layer) => void;
}

export const VectorTools: React.FC<VectorToolsProps> = ({
  lang,
  layer,
  allLayers,
  palettes,
  onRequestEyedropper,
  toolMode,
  onSetToolMode,
  onUpdateLayer,
  onApplyBooleanOp,
}) => {
  const v = layer.vector!;
  const layerIndex = allLayers.findIndex((l) => l.id === layer.id);
  const layerBelow = layerIndex > 0 ? allLayers[layerIndex - 1] : null;
  const canBoolean = !!layerBelow && layerBelow.type === 'vector';

  const updateVector = (patch: Partial<VectorData>, commit = true) => {
    const nextVec: VectorData = { ...v, ...patch };
    if (
      nextVec.shapeKind !== 'path' &&
      nextVec.shapeKind !== 'svg' &&
      ('cornerRadius' in patch || 'sides' in patch || 'innerRadiusRatio' in patch)
    ) {
      nextVec.pathData = generateParametricPath(nextVec.shapeKind, layer.width, layer.height, {
        cornerRadius: nextVec.cornerRadius,
        sides: nextVec.sides,
        innerRadiusRatio: nextVec.innerRadiusRatio,
      });
    }
    onUpdateLayer(layer.id, { vector: nextVec }, commit);
  };

  const handleToggleNodeEdit = () => {
    if (toolMode === 'node-edit') {
      onSetToolMode('select');
      return;
    }
    if (!v.nodes || v.nodes.length === 0) {
      const nodes = shapeToBezierNodes(v.shapeKind, layer.width, layer.height, {
        sides: v.sides,
        innerRadiusRatio: v.innerRadiusRatio,
      });
      updateVector({ nodes }, true);
    }
    onSetToolMode('node-edit');
  };

  const runBoolean = (op: BooleanOpType) => {
    if (!layerBelow) return;
    const res = executeVectorBooleanOp(layer, layerBelow, op);
    if (!res) return;
    const mergedLayer: Layer = {
      ...layer,
      id: `lyr_bool_${Date.now()}`,
      name: `${layer.name} (${op})`,
      x: res.x,
      y: res.y,
      width: res.width,
      height: res.height,
      rotation: 0,
      vector: {
        ...v,
        shapeKind: 'path',
        pathData: res.pathData,
        nodes: res.nodes,
        closed: true,
      },
    };
    onApplyBooleanOp(layer.id, layerBelow.id, mergedLayer);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleToggleNodeEdit}
          className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
            toolMode === 'node-edit'
              ? 'bg-[#FFB800] text-[#09090B]'
              : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-100'
          }`}
        >
          <Spline className="w-3.5 h-3.5" />
          {t(lang, 'editNodes')}
        </button>

        <button
          type="button"
          onClick={() => onSetToolMode('pen')}
          className="min-h-[38px] px-3.5 rounded-xl bg-zinc-200/70 dark:bg-white/10 text-zinc-800 dark:text-zinc-100 text-xs font-bold flex items-center gap-1.5"
        >
          <PenTool className="w-3.5 h-3.5 text-[#FFB800]" />
          {t(lang, 'penTool')}
        </button>

        {canBoolean && (
          <div className="flex items-center gap-1.5 ms-auto">
            <span className="text-[11px] font-bold text-zinc-500">{t(lang, 'booleanOps')}:</span>
            <button
              type="button"
              onClick={() => runBoolean('union')}
              className="min-h-[34px] px-2.5 rounded-xl bg-zinc-900 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Combine className="w-3 h-3" />
              {t(lang, 'union')}
            </button>
            <button
              type="button"
              onClick={() => runBoolean('subtract')}
              className="min-h-[34px] px-2.5 rounded-xl bg-zinc-900 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Minus className="w-3 h-3" />
              {t(lang, 'subtract')}
            </button>
            <button
              type="button"
              onClick={() => runBoolean('intersect')}
              className="min-h-[34px] px-2.5 rounded-xl bg-zinc-900 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-white text-[11px] font-bold flex items-center gap-1"
            >
              <GitCompare className="w-3 h-3" />
              {t(lang, 'intersect')}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-center">
        {/* Fill Mode */}
        <div className="flex items-center gap-1">
          {(['solid', 'gradient', 'none'] as const).map((fm) => (
            <button
              key={fm}
              type="button"
              onClick={() => updateVector({ fillType: fm })}
              className={`flex-1 min-h-[34px] rounded-xl text-[11px] font-bold ${
                v.fillType === fm
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
              }`}
            >
              {fm === 'solid' ? t(lang, 'solid') : fm === 'gradient' ? t(lang, 'gradient') : '∅'}
            </button>
          ))}
        </div>

        {/* Fill Color(s) */}
        {v.fillType === 'solid' && (
          <div className="flex items-center gap-2 text-xs font-bold">
            <span>{lang === 'ar' ? 'التعبئة' : 'Fill'}</span>
            <ColorSwatchButton
              ariaLabel={lang === 'ar' ? 'لون التعبئة' : 'Fill Color'}
              value={v.fillColor}
              palettes={palettes}
              lang={lang}
              sizeClass="w-8 h-8"
              onRequestEyedropper={onRequestEyedropper}
              onChange={(next) => updateVector({ fillColor: next })}
            />
          </div>
        )}

        {v.fillType === 'gradient' && (
          <div className="flex items-center gap-2">
            <ColorSwatchButton
              ariaLabel={lang === 'ar' ? 'بداية التدرج' : 'Gradient Start'}
              value={v.gradientStops[0]?.color || '#FFB800'}
              palettes={palettes}
              lang={lang}
              sizeClass="w-8 h-8"
              onRequestEyedropper={onRequestEyedropper}
              onChange={(next) =>
                updateVector({
                  gradientStops: [
                    { offset: 0, color: next },
                    v.gradientStops[1] || { offset: 100, color: '#FF6B00' },
                  ],
                })
              }
            />
            <ColorSwatchButton
              ariaLabel={lang === 'ar' ? 'نهاية التدرج' : 'Gradient End'}
              value={v.gradientStops[1]?.color || '#FF6B00'}
              palettes={palettes}
              lang={lang}
              sizeClass="w-8 h-8"
              onRequestEyedropper={onRequestEyedropper}
              onChange={(next) =>
                updateVector({
                  gradientStops: [
                    v.gradientStops[0] || { offset: 0, color: '#FFB800' },
                    { offset: 100, color: next },
                  ],
                })
              }
            />
          </div>
        )}

        {/* Stroke */}
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-zinc-500">
            <span>{t(lang, 'stroke')}</span>
            <span className="font-mono tabular-nums">{v.strokeWidth}px</span>
          </div>
          <div className="flex items-center gap-2">
            <ColorSwatchButton
              ariaLabel={t(lang, 'stroke')}
              value={v.strokeColor}
              palettes={palettes}
              lang={lang}
              sizeClass="w-8 h-8"
              onRequestEyedropper={onRequestEyedropper}
              onChange={(next) => updateVector({ strokeColor: next })}
            />
            <input
              type="range"
              min={0}
              max={24}
              value={v.strokeWidth}
              onChange={(e) => updateVector({ strokeWidth: Number(e.target.value) })}
              className="w-full tayf-slider"
            />
          </div>
        </div>

        {/* Shape-Specific Geometry */}
        {v.shapeKind === 'rect' && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>{lang === 'ar' ? 'استدارة الزوايا' : 'Corner Radius'}</span>
              <span className="font-mono tabular-nums">{v.cornerRadius}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={160}
              value={v.cornerRadius}
              onChange={(e) => updateVector({ cornerRadius: Number(e.target.value) })}
              className="w-full tayf-slider"
            />
          </div>
        )}

        {(v.shapeKind === 'polygon' || v.shapeKind === 'star') && (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>{lang === 'ar' ? 'عدد الأضلاع' : 'Sides / Points'}</span>
              <span className="font-mono tabular-nums">{v.sides}</span>
            </div>
            <input
              type="range"
              min={3}
              max={16}
              value={v.sides}
              onChange={(e) => updateVector({ sides: Number(e.target.value) })}
              className="w-full tayf-slider"
            />
          </div>
        )}
      </div>
    </div>
  );
};
