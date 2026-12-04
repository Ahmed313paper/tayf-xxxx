import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Combine,
  Copy,
  Eye,
  EyeOff,
  FolderPlus,
  Layers,
  Lock,
  Scissors,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { BlendMode, Language, Layer } from '../../types/tayf';
import { t } from '../../utils/i18n';

const BLEND_MODES: Array<{ value: BlendMode; labelAr: string; labelEn: string }> = [
  { value: 'normal', labelAr: 'عادي (Normal)', labelEn: 'Normal' },
  { value: 'multiply', labelAr: 'ضرب (Multiply)', labelEn: 'Multiply' },
  { value: 'screen', labelAr: 'شاشة (Screen)', labelEn: 'Screen' },
  { value: 'overlay', labelAr: 'تراكب (Overlay)', labelEn: 'Overlay' },
  { value: 'soft-light', labelAr: 'ضوء ناعم (Soft Light)', labelEn: 'Soft Light' },
  { value: 'hard-light', labelAr: 'ضوء ساطع (Hard Light)', labelEn: 'Hard Light' },
  { value: 'darken', labelAr: 'تعتيم (Darken)', labelEn: 'Darken' },
  { value: 'lighten', labelAr: 'تفتيح (Lighten)', labelEn: 'Lighten' },
  { value: 'color-dodge', labelAr: 'توهج لوني (Color Dodge)', labelEn: 'Color Dodge' },
  { value: 'difference', labelAr: 'فرق (Difference)', labelEn: 'Difference' },
  { value: 'hue', labelAr: 'درجة اللون (Hue)', labelEn: 'Hue' },
  { value: 'color', labelAr: 'لون (Color)', labelEn: 'Color' },
];

interface LayersDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  layers: Layer[];
  selectedLayerId: string | null;
  onSelectLayer: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>, commit?: boolean) => void;
  onReorderLayer: (id: string, direction: 'up' | 'down') => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onMergeDown: (id: string) => void;
  onToggleGroup: (id: string) => void;
}

export const LayersDrawer: React.FC<LayersDrawerProps> = ({
  open,
  onClose,
  lang,
  layers,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayer,
  onReorderLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMergeDown,
  onToggleGroup,
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  if (!open) return null;

  const selectedLayer = layers.find((l) => l.id === selectedLayerId) ?? null;
  // Display top-most layer first (stack order reversed for visual clarity)
  const displayLayers = [...layers].reverse();

  return (
    <aside
      aria-label={t(lang, 'layersBtn')}
      className="tayf-drawer-enter absolute top-0 bottom-0 end-0 z-40 w-[280px] sm:w-[330px] bg-white/88 dark:bg-[#0A0A0C]/88 backdrop-blur-xl border-s border-zinc-200 dark:border-white/10 shadow-2xl flex flex-col"
    >
      <div className="h-12 px-4 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#FFB800]" />
          <span className="text-sm font-bold text-zinc-900 dark:text-white">
            {t(lang, 'layersBtn')} ({layers.length})
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t(lang, 'close')}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-200/60 dark:hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Selected Layer Blend Mode & Opacity Controls */}
      {selectedLayer && (
        <div className="p-3.5 border-b border-zinc-200 dark:border-white/10 space-y-3 bg-zinc-50/70 dark:bg-white/[0.03]">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
              {t(lang, 'blendMode')}
            </label>
            <select
              aria-label={t(lang, 'blendMode')}
              value={selectedLayer.blendMode}
              onChange={(e) =>
                onUpdateLayer(selectedLayer.id, { blendMode: e.target.value as BlendMode }, true)
              }
              className="rounded-xl border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#141418] px-2.5 py-1.5 text-xs font-semibold text-zinc-900 dark:text-white focus:border-[#FFB800] focus:outline-none"
            >
              {BLEND_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {lang === 'ar' ? m.labelAr : m.labelEn}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-zinc-500 dark:text-zinc-400">{t(lang, 'opacity')}</span>
              <span className="font-mono font-bold tabular-nums text-zinc-900 dark:text-white">
                {selectedLayer.opacity}%
              </span>
            </div>
            <input
              type="range"
              aria-label={t(lang, 'opacity')}
              min={0}
              max={100}
              value={selectedLayer.opacity}
              onChange={(e) =>
                onUpdateLayer(selectedLayer.id, { opacity: Number(e.target.value) }, false)
              }
              onMouseUp={() => onUpdateLayer(selectedLayer.id, {}, true)}
              onTouchEnd={() => onUpdateLayer(selectedLayer.id, {}, true)}
              className="w-full tayf-slider"
            />
          </div>

          {/* Quick Stack Actions */}
          <div className="grid grid-cols-4 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onReorderLayer(selectedLayer.id, 'up')}
              title={lang === 'ar' ? 'رفع للأعلى' : 'Move Up'}
              aria-label={lang === 'ar' ? 'رفع للأعلى' : 'Move Up'}
              className="min-h-[36px] rounded-xl bg-zinc-200/70 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] flex items-center justify-center transition"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onReorderLayer(selectedLayer.id, 'down')}
              title={lang === 'ar' ? 'خفض للأسفل' : 'Move Down'}
              aria-label={lang === 'ar' ? 'خفض للأسفل' : 'Move Down'}
              className="min-h-[36px] rounded-xl bg-zinc-200/70 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] flex items-center justify-center transition"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMergeDown(selectedLayer.id)}
              title={t(lang, 'mergeDown')}
              aria-label={t(lang, 'mergeDown')}
              className="min-h-[36px] rounded-xl bg-zinc-200/70 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] flex items-center justify-center transition"
            >
              <Combine className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onToggleGroup(selectedLayer.id)}
              title={selectedLayer.groupId ? t(lang, 'ungroup') : t(lang, 'group')}
              aria-label={selectedLayer.groupId ? t(lang, 'ungroup') : t(lang, 'group')}
              className={`min-h-[36px] rounded-xl flex items-center justify-center transition ${
                selectedLayer.groupId
                  ? 'bg-[#FFB800] text-[#09090B]'
                  : 'bg-zinc-200/70 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B]'
              }`}
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Clipping Mask Toggle */}
          <button
            type="button"
            onClick={() =>
              onUpdateLayer(selectedLayer.id, { clipToBelow: !selectedLayer.clipToBelow }, true)
            }
            className={`w-full min-h-[36px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition ${
              selectedLayer.clipToBelow
                ? 'bg-[#FFB800] text-[#09090B]'
                : 'bg-zinc-200/60 dark:bg-white/10 text-zinc-700 dark:text-zinc-200'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            {t(lang, 'clippingMask')}
          </button>
        </div>
      )}

      {/* Layers Stack List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {displayLayers.length === 0 ? (
          <p className="text-center text-xs text-zinc-500 dark:text-zinc-400 py-10 px-4">
            {t(lang, 'noLayers')}
          </p>
        ) : (
          displayLayers.map((layer) => {
            const active = layer.id === selectedLayerId;
            return (
              <div
                key={layer.id}
                className={`rounded-2xl border p-2.5 flex items-center justify-between gap-2 transition ${
                  active
                    ? 'border-[#FFB800] bg-[#FFB800]/15'
                    : 'border-zinc-200/80 dark:border-white/10 bg-white/60 dark:bg-white/[0.03]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectLayer(layer.id)}
                  onDoubleClick={() => {
                    setRenamingId(layer.id);
                    setRenameText(layer.name);
                  }}
                  className="flex-1 min-w-0 text-start flex items-center gap-2.5"
                >
                  <span className="w-7 h-7 rounded-lg bg-zinc-200 dark:bg-white/10 flex items-center justify-center text-[10px] font-mono font-bold text-zinc-700 dark:text-zinc-200 shrink-0">
                    {layer.type === 'text' ? 'T' : layer.type === 'vector' ? 'V' : 'IMG'}
                  </span>
                  <div className="min-w-0 flex-1">
                    {renamingId === layer.id ? (
                      <input
                        autoFocus
                        value={renameText}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setRenameText(e.target.value)}
                        onBlur={() => {
                          if (renameText.trim()) onUpdateLayer(layer.id, { name: renameText.trim() }, true);
                          setRenamingId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (renameText.trim()) onUpdateLayer(layer.id, { name: renameText.trim() }, true);
                            setRenamingId(null);
                          }
                        }}
                        className="w-full rounded bg-black/20 px-1.5 py-0.5 text-xs font-bold text-zinc-900 dark:text-white focus:outline-none"
                      />
                    ) : (
                      <div className="text-xs font-bold text-zinc-900 dark:text-white truncate">
                        {layer.clipToBelow ? '↳ ' : ''}
                        {layer.name}
                      </div>
                    )}
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {layer.opacity}% · {layer.blendMode}
                      {layer.groupId ? ' · G' : ''}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    aria-label={layer.visible ? t(lang, 'hide') : t(lang, 'show')}
                    onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible }, true)}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-zinc-400" />}
                  </button>
                  <button
                    type="button"
                    aria-label={layer.locked ? t(lang, 'unlock') : t(lang, 'lock')}
                    onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked }, true)}
                    className={`p-1.5 rounded-lg ${
                      layer.locked ? 'text-[#FFB800]' : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {layer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    aria-label={`${t(lang, 'duplicate')} ${layer.name}`}
                    onClick={() => onDuplicateLayer(layer.id)}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`${t(lang, 'delete')} ${layer.name}`}
                    onClick={() => onDeleteLayer(layer.id)}
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
