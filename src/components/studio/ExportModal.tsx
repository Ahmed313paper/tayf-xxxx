import React, { useState } from 'react';
import JSZip from 'jszip';
import { Download, FileJson, FolderArchive, Image as ImageIcon, X } from 'lucide-react';
import { renderProjectToCanvas } from '../../engine/renderEngine';
import { Language, TayfProject } from '../../types/tayf';
import { t } from '../../utils/i18n';
import { serializeTayfProject } from '../../utils/projectSerializer';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  project: TayfProject;
}

type ExportFormat = 'png' | 'jpg' | 'zip' | 'tayf';

export const ExportModal: React.FC<ExportModalProps> = ({ open, onClose, lang, project }) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [transparentBg, setTransparentBg] = useState(false);
  const [jpgQuality, setJpgQuality] = useState(92);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const triggerDownloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      const safeName = project.name.replace(/[^\w\u0600-\u06FF-]+/g, '_') || 'tayf_design';

      if (format === 'tayf') {
        const json = serializeTayfProject(project);
        triggerDownloadBlob(new Blob([json], { type: 'application/json;charset=utf-8' }), `${safeName}.tayf.json`);
        onClose();
        return;
      }

      if (format === 'zip') {
        const zip = new JSZip();
        const count = Math.max(1, project.slideCount);
        for (let i = 0; i < count; i++) {
          const slideCanvas = await renderProjectToCanvas(project, {
            slideIndex: i,
            transparentBg,
            useFullResSmartObject: true,
          });
          const blob = await new Promise<Blob>((res) =>
            slideCanvas.toBlob((b) => res(b!), 'image/png'),
          );
          zip.file(`${safeName}_slide_${String(i + 1).padStart(2, '0')}.png`, blob);
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        triggerDownloadBlob(zipBlob, `${safeName}_carousel.zip`);
        onClose();
        return;
      }

      const canvas = await renderProjectToCanvas(project, {
        transparentBg: format === 'png' ? transparentBg : false,
        useFullResSmartObject: true,
      });

      const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
      const q = format === 'jpg' ? jpgQuality / 100 : undefined;
      const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), mime, q));
      triggerDownloadBlob(blob, `${safeName}.${format}`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="tayf-backdrop-enter fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'exportStudioTitle')}
        onClick={(e) => e.stopPropagation()}
        className="tayf-modal-enter w-full sm:max-w-md max-h-[90dvh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#101014] border border-zinc-200 dark:border-white/10 p-6 safe-pb shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
            {t(lang, 'exportStudioTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {(
            [
              { id: 'png', label: t(lang, 'formatPng'), icon: ImageIcon },
              { id: 'jpg', label: t(lang, 'formatJpg'), icon: ImageIcon },
              { id: 'zip', label: t(lang, 'formatZip'), icon: FolderArchive },
              { id: 'tayf', label: t(lang, 'formatTayf'), icon: FileJson },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = format === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormat(opt.id)}
                className={`min-h-[56px] p-3 rounded-2xl border text-start flex items-center gap-2.5 transition ${
                  active
                    ? 'border-[#FFB800] bg-[#FFB800]/15 text-zinc-900 dark:text-white'
                    : 'border-zinc-200 dark:border-white/10 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FFB800]' : ''}`} />
                <span className="text-xs font-bold leading-snug">{opt.label}</span>
              </button>
            );
          })}
        </div>

        {(format === 'png' || format === 'zip') && (
          <label className="flex items-center justify-between rounded-2xl border border-zinc-200 dark:border-white/10 px-4 py-3 cursor-pointer">
            <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
              {t(lang, 'transparentBg')}
            </span>
            <input
              type="checkbox"
              checked={transparentBg}
              onChange={(e) => setTransparentBg(e.target.checked)}
              className="w-4 h-4 accent-[#FFB800]"
            />
          </label>
        )}

        {format === 'jpg' && (
          <div className="space-y-1.5 rounded-2xl border border-zinc-200 dark:border-white/10 px-4 py-3">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-zinc-800 dark:text-zinc-200">{t(lang, 'jpgQuality')}</span>
              <span className="font-mono tabular-nums text-[#FFB800]">{jpgQuality}%</span>
            </div>
            <input
              type="range"
              min={40}
              max={100}
              value={jpgQuality}
              onChange={(e) => setJpgQuality(Number(e.target.value))}
              className="w-full tayf-slider"
            />
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={handleExport}
          className="w-full min-h-[48px] rounded-2xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-extrabold text-sm flex items-center justify-center gap-2 transition active:scale-[0.97] disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          {busy ? (lang === 'ar' ? 'جارٍ التصدير...' : 'Exporting...') : t(lang, 'exportNow')}
        </button>
      </div>
    </div>
  );
};
