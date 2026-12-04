import React, { useEffect } from 'react';
import ReactDOM from 'react-dom';
import { Keyboard, X } from 'lucide-react';
import { Language } from '../../types/tayf';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
}

interface ShortcutItem {
  keys: string;
  ar: string;
  en: string;
}

interface ShortcutGroup {
  titleAr: string;
  titleEn: string;
  items: ShortcutItem[];
}

const GROUPS: ShortcutGroup[] = [
  {
    titleAr: 'الأدوات السريعة',
    titleEn: 'Tools',
    items: [
      { keys: 'V', ar: 'أداة التحديد والتحريك', en: 'Select / Move' },
      { keys: 'T', ar: 'إضافة أو تحرير النص', en: 'Add / Edit Text' },
      { keys: 'P', ar: 'أداة القلم (بيزييه)', en: 'Pen Tool (Bezier)' },
      { keys: 'U', ar: 'فتح لوحة الأشكال', en: 'Shapes Quick Panel' },
      { keys: 'B', ar: 'فرشاة القناع الناعمة', en: 'Mask Brush' },
      { keys: 'E', ar: 'الممحاة اليدوية', en: 'Manual Eraser' },
      { keys: 'C', ar: 'أداة القص', en: 'Crop Tool' },
      { keys: 'I', ar: 'قطارة الألوان', en: 'Eyedropper' },
      { keys: 'H / Space+Drag', ar: 'أداة اليد والتحريك', en: 'Hand / Pan' },
      { keys: 'Z / Alt+Click', ar: 'أداة التكبير والتصغير', en: 'Zoom In / Out' },
    ],
  },
  {
    titleAr: 'التحرير والحافظة والتاريخ',
    titleEn: 'History & Clipboard',
    items: [
      { keys: 'Ctrl/⌘ + Z', ar: 'تراجع', en: 'Undo' },
      { keys: 'Ctrl/⌘ + Shift + Z', ar: 'إعادة', en: 'Redo' },
      { keys: 'Ctrl/⌘ + C / V / X', ar: 'نسخ / لصق / قص الطبقة', en: 'Copy / Paste / Cut Layer' },
      { keys: 'Ctrl/⌘ + D / J', ar: 'تكرار الطبقة المحددة', en: 'Duplicate Layer' },
      { keys: 'Del / Backspace', ar: 'حذف الطبقة المحددة', en: 'Delete Layer' },
      { keys: 'Arrows / Shift+Arrow', ar: 'تحريك دقيق 1px / 10px', en: 'Nudge 1px / 10px' },
    ],
  },
  {
    titleAr: 'الطبقات والخصائص',
    titleEn: 'Layers & Transform',
    items: [
      { keys: 'Ctrl/⌘ + G / Shift+G', ar: 'تجميع / فك التجميع', en: 'Group / Ungroup' },
      { keys: 'Ctrl/⌘ + E', ar: 'دمج للأسفل', en: 'Merge Down' },
      { keys: 'Ctrl/⌘ + ] / [', ar: 'تقديم / تأخير طبقة', en: 'Bring Forward / Send Backward' },
      { keys: 'Ctrl/⌘ + Shift + ] / [', ar: 'للأمام تماماً / للخلف تماماً', en: 'Bring to Front / Send to Back' },
      { keys: '[ / ]', ar: 'تصغير / تكبير الفرشاة', en: 'Decrease / Increase Brush' },
      { keys: '1–9 / 0', ar: 'شفافية الطبقة 10%–100%', en: 'Layer Opacity 10%–100%' },
    ],
  },
  {
    titleAr: 'العرض والتصدير والحفظ',
    titleEn: 'View, Grid & Export',
    items: [
      { keys: "Ctrl/⌘ + '", ar: 'إظهار / إخفاء الشبكة', en: 'Toggle Canvas Grid' },
      { keys: 'Ctrl/⌘ + ;', ar: 'تفعيل / تعطيل المحاذاة الذكية', en: 'Toggle Snap Guides' },
      { keys: 'Ctrl/⌘ + + / -', ar: 'تكبير / تصغير اللوحة', en: 'Zoom In / Out' },
      { keys: 'Ctrl/⌘ + 0 / 1', ar: 'ملاءمة الشاشة / حجم 100%', en: 'Fit Screen / Zoom 100%' },
      { keys: 'Tab', ar: 'وضع المعاينة النظيف', en: 'Toggle Clean Preview' },
      { keys: 'Ctrl/⌘ + S', ar: 'حفظ محلي فوري', en: 'Save Locally Now' },
      { keys: 'Ctrl/⌘ + Shift + E', ar: 'نافذة التصدير الاحترافي', en: 'Open Export Studio' },
    ],
  },
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose, lang }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open || typeof document === 'undefined') return null;

  const modalNode = (
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={lang === 'ar' ? 'اختصارات لوحة المفاتيح' : 'Keyboard Shortcuts'}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[88dvh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 safe-pb shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#FFB800]/15 text-[#E59400] dark:text-[#FFB800] flex items-center justify-center">
              <Keyboard className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold text-zinc-900 dark:text-white">
                {lang === 'ar' ? 'اختصارات لوحة المفاتيح الاحترافية' : 'Pro Studio Keyboard Shortcuts'}
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {lang === 'ar' ? 'يدعم Windows و macOS (Ctrl / ⌘)' : 'Works seamlessly on Windows & macOS (Ctrl / ⌘)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {GROUPS.map((grp, gIdx) => (
            <section
              key={gIdx}
              className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.08] p-3.5 space-y-2.5"
            >
              <h3 className="text-xs font-extrabold text-[#E59400] dark:text-[#FFB800]">
                {lang === 'ar' ? grp.titleAr : grp.titleEn}
              </h3>
              <ul className="space-y-1.5">
                {grp.items.map((item, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-700 dark:text-zinc-200 truncate">
                      {lang === 'ar' ? item.ar : item.en}
                    </span>
                    <kbd
                      dir="ltr"
                      className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1C22] border border-zinc-200 dark:border-white/15 font-mono text-[10px] font-bold text-zinc-800 dark:text-zinc-200 shrink-0"
                    >
                      {item.keys}
                    </kbd>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );

  return ReactDOM.createPortal(modalNode, document.body);
};
