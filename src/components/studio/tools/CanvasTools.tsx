import React, { useRef, useState } from 'react';
import {
  Circle,
  FileCode2,
  ImagePlus,
  PenTool,
  Shapes,
  Sparkles,
  Square,
  Star,
  Type,
} from 'lucide-react';
import { Language, ProjectBackground, SavedPaletteRecord, TayfProject, VectorShapeKind } from '../../../types/tayf';
import { t } from '../../../utils/i18n';
import { ColorSwatchButton } from '../ColorPickerPopover';

interface CanvasToolsProps {
  lang: Language;
  project: TayfProject;
  palettes?: SavedPaletteRecord[];
  panelOverride?: 'add' | 'shapes' | 'bg' | 'size' | null;
  onPanelHandled?: () => void;
  onAddText: () => void;
  onAddShape: (kind: VectorShapeKind) => void;
  onUploadImage: (file: File) => void;
  onUploadSvg: (file: File) => void;
  onTraceImageUpload: (file: File) => void;
  onStartPenTool: () => void;
  onUpdateBackground: (bg: ProjectBackground) => void;
  onUpdateCanvasSize: (w: number, h: number) => void;
}

export const CanvasTools: React.FC<CanvasToolsProps> = ({
  lang,
  project,
  palettes,
  panelOverride,
  onPanelHandled,
  onAddText,
  onAddShape,
  onUploadImage,
  onUploadSvg,
  onTraceImageUpload,
  onStartPenTool,
  onUpdateBackground,
  onUpdateCanvasSize,
}) => {
  const [panel, setPanel] = useState<'add' | 'shapes' | 'bg' | 'size'>('add');
  const imgInputRef = useRef<HTMLInputElement>(null);
  const svgInputRef = useRef<HTMLInputElement>(null);
  const traceInputRef = useRef<HTMLInputElement>(null);
  const [wInput, setWInput] = useState(project.width);
  const [hInput, setHInput] = useState(project.height);

  React.useEffect(() => {
    if (panelOverride) {
      setPanel(panelOverride);
      onPanelHandled?.();
    }
  }, [onPanelHandled, panelOverride]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setPanel('add')}
          className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
            panel === 'add' ? 'bg-[#FFB800] text-[#09090B]' : 'bg-zinc-200/70 dark:bg-white/10'
          }`}
        >
          {lang === 'ar' ? 'إضافة عناصر' : 'Add Elements'}
        </button>
        <button
          type="button"
          onClick={() => setPanel('shapes')}
          className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
            panel === 'shapes' ? 'bg-[#FFB800] text-[#09090B]' : 'bg-zinc-200/70 dark:bg-white/10'
          }`}
        >
          {t(lang, 'addShape')}
        </button>
        <button
          type="button"
          onClick={() => setPanel('bg')}
          className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
            panel === 'bg' ? 'bg-[#FFB800] text-[#09090B]' : 'bg-zinc-200/70 dark:bg-white/10'
          }`}
        >
          {t(lang, 'canvasBg')}
        </button>
        <button
          type="button"
          onClick={() => setPanel('size')}
          className={`min-h-[36px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
            panel === 'size' ? 'bg-[#FFB800] text-[#09090B]' : 'bg-zinc-200/70 dark:bg-white/10'
          }`}
        >
          {t(lang, 'canvasSize')}
        </button>
      </div>

      <input
        ref={imgInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadImage(f);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={svgInputRef}
        type="file"
        accept=".svg,image/svg+xml"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadSvg(f);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={traceInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onTraceImageUpload(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {panel === 'add' && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={onAddText}
            className="min-h-[42px] px-4 rounded-xl bg-[#FFB800] text-[#09090B] text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <Type className="w-4 h-4" />
            {t(lang, 'addText')}
          </button>
          <button
            type="button"
            onClick={() => imgInputRef.current?.click()}
            className="min-h-[42px] px-4 rounded-xl bg-zinc-200/70 dark:bg-white/10 hover:border-[#FFB800] text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <ImagePlus className="w-4 h-4 text-[#FFB800]" />
            {t(lang, 'addImage')}
          </button>
          <button
            type="button"
            onClick={() => setPanel('shapes')}
            className="min-h-[42px] px-4 rounded-xl bg-zinc-200/70 dark:bg-white/10 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <Shapes className="w-4 h-4 text-[#FFB800]" />
            {t(lang, 'addShape')}
          </button>
          <button
            type="button"
            onClick={() => svgInputRef.current?.click()}
            className="min-h-[42px] px-4 rounded-xl bg-zinc-200/70 dark:bg-white/10 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <FileCode2 className="w-4 h-4 text-[#FFB800]" />
            {t(lang, 'importSvg')}
          </button>
          <button
            type="button"
            onClick={onStartPenTool}
            className="min-h-[42px] px-4 rounded-xl bg-zinc-200/70 dark:bg-white/10 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <PenTool className="w-4 h-4 text-[#FFB800]" />
            {t(lang, 'penTool')}
          </button>
          <button
            type="button"
            onClick={() => traceInputRef.current?.click()}
            className="min-h-[42px] px-4 rounded-xl bg-zinc-200/70 dark:bg-white/10 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-[#FFB800]" />
            {t(lang, 'traceImage')}
          </button>
        </div>
      )}

      {panel === 'shapes' && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { kind: 'rect', labelAr: 'مستطيل', labelEn: 'Rectangle', icon: Square },
              { kind: 'circle', labelAr: 'دائرة', labelEn: 'Circle', icon: Circle },
              { kind: 'polygon', labelAr: 'مضلع', labelEn: 'Polygon', icon: Shapes },
              { kind: 'star', labelAr: 'نجمة', labelEn: 'Star', icon: Star },
              { kind: 'arrow', labelAr: 'سهم', labelEn: 'Arrow', icon: Shapes },
              { kind: 'callout', labelAr: 'فقاعة', labelEn: 'Callout', icon: Shapes },
              { kind: 'frame', labelAr: 'إطار', labelEn: 'Frame', icon: Square },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.kind}
                type="button"
                onClick={() => onAddShape(item.kind)}
                className="min-h-[40px] px-3.5 rounded-xl bg-zinc-200/70 dark:bg-white/10 hover:bg-[#FFB800] hover:text-[#09090B] text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition"
              >
                <Icon className="w-3.5 h-3.5" />
                {lang === 'ar' ? item.labelAr : item.labelEn}
              </button>
            );
          })}
        </div>
      )}

      {panel === 'bg' && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            {(['solid', 'gradient', 'transparent'] as const).map((bt) => (
              <button
                key={bt}
                type="button"
                onClick={() =>
                  onUpdateBackground({
                    ...project.background,
                    type: bt,
                    gradientTo: project.background.gradientTo || '#1F1F27',
                  })
                }
                className={`min-h-[36px] px-3 rounded-xl text-xs font-bold ${
                  project.background.type === bt
                    ? 'bg-[#FFB800] text-[#09090B]'
                    : 'bg-zinc-200/70 dark:bg-white/10'
                }`}
              >
                {bt === 'solid' ? t(lang, 'solid') : bt === 'gradient' ? t(lang, 'gradient') : (lang === 'ar' ? 'شفاف' : 'Transparent')}
              </button>
            ))}
          </div>

          {project.background.type !== 'transparent' && (
            <div className="flex items-center gap-2">
              <ColorSwatchButton
                ariaLabel={lang === 'ar' ? 'لون الخلفية الأساسي' : 'Background Primary Color'}
                value={project.background.color}
                palettes={palettes}
                lang={lang}
                onChange={(next) => onUpdateBackground({ ...project.background, color: next })}
              />
              {project.background.type === 'gradient' && (
                <ColorSwatchButton
                  ariaLabel={lang === 'ar' ? 'لون التدرج الثانوي' : 'Background Gradient Color'}
                  value={project.background.gradientTo || '#1F1F27'}
                  palettes={palettes}
                  lang={lang}
                  onChange={(next) => onUpdateBackground({ ...project.background, gradientTo: next })}
                />
              )}
            </div>
          )}
        </div>
      )}

      {panel === 'size' && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            aria-label={t(lang, 'width')}
            value={wInput}
            onChange={(e) => setWInput(Number(e.target.value))}
            className="w-24 min-h-[38px] rounded-xl border border-zinc-300 dark:border-white/15 bg-transparent px-2.5 text-xs font-mono tabular-nums"
          />
          <span className="text-xs text-zinc-500">×</span>
          <input
            type="number"
            aria-label={t(lang, 'height')}
            value={hInput}
            onChange={(e) => setHInput(Number(e.target.value))}
            className="w-24 min-h-[38px] rounded-xl border border-zinc-300 dark:border-white/15 bg-transparent px-2.5 text-xs font-mono tabular-nums"
          />
          <button
            type="button"
            onClick={() => onUpdateCanvasSize(Math.max(64, wInput), Math.max(64, hInput))}
            className="min-h-[38px] px-4 rounded-xl bg-[#FFB800] text-[#09090B] text-xs font-bold"
          >
            {t(lang, 'apply')}
          </button>
        </div>
      )}
    </div>
  );
};
