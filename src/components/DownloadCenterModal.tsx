import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  Laptop,
  RefreshCw,
  Share,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from 'lucide-react';
import { Language } from '../types/tayf';
import { t } from '../utils/i18n';
import {
  detectOperatingSystem,
  isStandalonePWA,
  TAYF_APK_URL,
  TAYF_VERSION,
} from '../utils/platform';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(() => isStandalonePWA());

  useEffect(() => {
    const syncStandalone = () => setIsInstalled(isStandalonePWA());
    syncStandalone();

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const queries = [
      '(display-mode: standalone)',
      '(display-mode: minimal-ui)',
      '(display-mode: window-controls-overlay)',
      '(display-mode: fullscreen)',
    ].map((q) => window.matchMedia(q));

    queries.forEach((mq) => mq.addEventListener?.('change', syncStandalone));
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      queries.forEach((mq) => mq.removeEventListener?.('change', syncStandalone));
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    canPromptPWA: !!deferredPrompt,
    isStandalone: isInstalled,
    triggerInstall,
  };
}

interface DownloadCenterModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  canPromptPWA: boolean;
  isStandalone: boolean;
  onInstallPWA: () => Promise<boolean>;
}

export const DownloadCenterModal: React.FC<DownloadCenterModalProps> = ({
  open,
  onClose,
  lang,
  canPromptPWA,
  isStandalone,
  onInstallPWA,
}) => {
  const os = detectOperatingSystem();
  const [installedFeedback, setInstalledFeedback] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [refreshingApp, setRefreshingApp] = useState(false);
  const [updateNotice, setUpdateNotice] = useState<string | null>(null);
  const [otherOsOpen, setOtherOsOpen] = useState(false);

  if (!open || typeof document === 'undefined') return null;

  const isDesktopOs = os === 'Windows' || os === 'macOS' || os === 'Linux';
  const isAppleTouchOs = os === 'iOS' || os === 'iPadOS';
  const isAndroidOs = os === 'Android' || os === 'HarmonyOS';

  const OsIcon = isDesktopOs ? Laptop : os === 'iPadOS' ? Tablet : Smartphone;

  const handleCheckUpdates = async () => {
    setCheckingUpdate(true);
    setUpdateNotice(null);
    try {
      const res = await fetch('/version.json', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { version?: string };
        const remoteVersion = data.version || TAYF_VERSION;
        if (remoteVersion !== TAYF_VERSION) {
          setUpdateNotice(
            lang === 'ar'
              ? `يتوفر إصدار أحدث (v${remoteVersion}). اضغط «فحص وتحديث التطبيق الآن» للتحديث.`
              : `A newer version (v${remoteVersion}) is available. Tap "Check & Update App Now" to apply.`,
          );
        } else {
          setUpdateNotice(
            lang === 'ar'
              ? `أنت تستخدم أحدث إصدار من طَيف (v${TAYF_VERSION}).`
              : `You are on the latest version of Tayf (v${TAYF_VERSION}).`,
          );
        }
      } else {
        setUpdateNotice(
          lang === 'ar'
            ? `الإصدار المثبّت محلياً v${TAYF_VERSION} محدّث وجاهز.`
            : `Local build v${TAYF_VERSION} is up to date.`,
        );
      }
    } catch {
      setUpdateNotice(
        lang === 'ar'
          ? `يعمل التطبيق محلياً بالإصدار v${TAYF_VERSION}.`
          : `Running offline on Tayf v${TAYF_VERSION}.`,
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleHardRefreshUpdate = async () => {
    setRefreshingApp(true);
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Strictly preserve IndexedDB user projects, fonts, and assets
    }
    window.location.reload();
  };

  const highlights =
    lang === 'ar'
      ? [
          'استوديو تصميم جرافيكي وتعديل صور محلي 100% بنظام الطبقات المتعدد وأوضاع الدمج الاحترافية.',
          'محرك متجهي هجين (Vector) مع استيراد SVG وأداة القلم وتحويل الرسومات الخطية إلى مسارات قابلة للتعديل.',
          'استوديو تيبوغرافي عربي متكامل مع دعم التشكيل واستيراد الخطوط المخصصة ومشاريع الشرائح المتصلة.',
          'تكيّف ذكي مع الهاتف والآيباد والكمبيوتر مع خصوصية كاملة بدون سحابة أو اشتراكات.',
        ]
      : [
          '100% local-first graphic design & photo retouching studio with multi-layer compositing and pro blend modes.',
          'Hybrid vector engine with SVG import, precision Pen tool, Bezier node editing, and offline image-to-vector tracer.',
          'Complete Arabic typography studio with diacritics, custom font import, and multi-artboard carousels.',
          'Seamless adaptation across phone, tablet, and desktop with total privacy and zero cloud lock-in.',
        ];

  const modalNode = (
    <div
      className="tayf-backdrop-enter fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'installCenterTitle')}
        onClick={(e) => e.stopPropagation()}
        className="tayf-modal-enter w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto no-scrollbar rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-5 sm:p-6 safe-pb shadow-2xl space-y-4"
      >
        {/* 1. Modal Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 shadow-sm">
              <img src="/tayf-icon.png" alt="طَيف" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-zinc-900 dark:text-white truncate">
                {lang === 'ar' ? 'مركز التحميل والتثبيت الذكي' : 'Smart Download & Install Center'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {lang === 'ar'
                  ? 'تحديثات وتثبيت طَيف لنظام جهازك'
                  : 'Updates & tailored installation for your device'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2. Detected OS Banner Bar */}
        <div className="rounded-xl bg-[#FFB800]/10 border border-[#FFB800]/30 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 text-xs font-bold text-zinc-900 dark:text-white">
            <OsIcon className="w-4 h-4 text-[#FFB800] shrink-0" />
            <span className="truncate">
              {lang === 'ar' ? `جهازك الحالي: ${os}` : `Current device: ${os}`}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-lg bg-[#FFB800]/20 text-[#B87A00] dark:text-[#FFB800] font-mono text-[11px] font-extrabold shrink-0">
            v{TAYF_VERSION}
          </span>
        </div>

        {/* 3. Primary OS-Specific Install & Update Card */}
        <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.08] p-4 space-y-3">
          {isStandalone || installedFeedback ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'التطبيق مثبّت ويعمل في الوضع المستقل الكامل.'
                  : 'Tayf is installed and running in standalone mode.'}
              </span>
            </div>
          ) : (
            <>
              {isDesktopOs && (
                <>
                  {canPromptPWA && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await onInstallPWA();
                        if (ok) setInstalledFeedback(true);
                      }}
                      className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-extrabold text-xs sm:text-sm transition"
                    >
                      <Download className="w-4 h-4" />
                      {lang === 'ar' ? 'تثبيت كتطبيق ويب الآن' : 'Install as Web App Now'}
                    </button>
                  )}
                  <div className="rounded-xl bg-white dark:bg-black/30 border border-zinc-200/80 dark:border-white/[0.06] p-3 text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed space-y-1.5">
                    <p className="font-semibold">
                      {lang === 'ar'
                        ? 'في Chrome أو Edge أو Brave: اضغط أيقونة التثبيت في شريط العنوان، أو من القائمة ← التطبيقات ← تثبيت طَيف'
                        : 'In Chrome, Edge, or Brave: click the Install icon in the address bar, or open Menu → Apps → Install Tayf.'}
                    </p>
                    {os === 'macOS' && (
                      <p className="text-zinc-500 dark:text-zinc-400">
                        {lang === 'ar'
                          ? 'في Safari على macOS: من شريط القوائم اختر ملف ← إضافة إلى Dock (Add to Dock).'
                          : 'In Safari on macOS: choose File → Add to Dock.'}
                      </p>
                    )}
                  </div>
                </>
              )}

              {isAppleTouchOs && (
                <div className="rounded-xl bg-white dark:bg-black/30 border border-zinc-200/80 dark:border-white/[0.06] p-3.5 text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-[#FFB800] shrink-0 mt-0.5" />
                  <p>
                    {lang === 'ar'
                      ? 'في متصفح Safari: اضغط زر المشاركة (↑) في شريط المتصفح، ثم مرّر واختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen) لتثبيت طَيف كتطبيق مستقل.'
                      : 'In Safari: tap the Share (↑) button in the browser bar, then scroll down and select "Add to Home Screen" to install Tayf as a standalone app.'}
                  </p>
                </div>
              )}

              {isAndroidOs && (
                <div className="space-y-2.5">
                  <a
                    href={TAYF_APK_URL}
                    download="tayf.apk"
                    rel="noopener noreferrer"
                    className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-extrabold text-xs sm:text-sm transition"
                  >
                    <Download className="w-4 h-4" />
                    {lang === 'ar'
                      ? 'تحميل تطبيق Android / HarmonyOS (APK)'
                      : 'Download Android / HarmonyOS App (APK)'}
                  </a>

                  {canPromptPWA ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await onInstallPWA();
                        if (ok) setInstalledFeedback(true);
                      }}
                      className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl border border-zinc-300 dark:border-white/15 text-xs font-bold text-zinc-800 dark:text-zinc-100 hover:border-[#FFB800] transition"
                    >
                      <Smartphone className="w-4 h-4 text-[#FFB800]" />
                      {lang === 'ar'
                        ? 'أو التثبيت السريع كتطبيق ويب (PWA)'
                        : 'Or install quickly as Web App (PWA)'}
                    </button>
                  ) : (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1 leading-relaxed">
                      {lang === 'ar'
                        ? 'أو كتطبيق ويب (PWA): افتح قائمة المتصفح ⋮ ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'
                        : 'Or as a Web App (PWA): open Browser Menu ⋮ → "Install app" or "Add to Home screen".'}
                    </p>
                  )}
                </div>
              )}
            </>
          )}

          {/* Two Update Buttons Beneath OS Card */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={handleCheckUpdates}
              className="min-h-[42px] px-3 rounded-xl bg-zinc-200/70 dark:bg-white/[0.08] hover:bg-zinc-200 dark:hover:bg-white/[0.14] text-zinc-900 dark:text-white text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              {lang === 'ar' ? 'فحص التحديثات الآن' : 'Check for Updates'}
            </button>

            <button
              type="button"
              disabled={refreshingApp}
              onClick={handleHardRefreshUpdate}
              className="min-h-[42px] px-3 rounded-xl border border-[#FFB800]/60 text-[#B87A00] dark:text-[#FFB800] hover:bg-[#FFB800]/10 text-xs font-extrabold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {lang === 'ar' ? 'فحص وتحديث التطبيق الآن' : 'Refresh & Update App'}
            </button>
          </div>

          {updateNotice && (
            <div
              role="status"
              className="rounded-xl bg-[#FFB800]/10 border border-[#FFB800]/30 px-3 py-2 text-[11px] font-semibold text-zinc-800 dark:text-zinc-200"
            >
              {updateNotice}
            </div>
          )}
        </div>

        {/* 4. What's New Card */}
        <div className="rounded-2xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.08] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-zinc-900 dark:text-white">
              {lang === 'ar' ? 'ما الجديد في هذا الإصدار' : "What's New in This Release"}
            </h3>
            <span className="text-[10px] font-mono font-bold text-[#E59400] dark:text-[#FFB800]">
              V1.0 • MIVRA
            </span>
          </div>
          <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            {highlights.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FFB800] mt-1.5 shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* 5. Collapsible "Download for Another OS" Accordion (Collapsed by Default) */}
        <div className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-white/[0.03] overflow-hidden">
          <button
            type="button"
            aria-expanded={otherOsOpen}
            onClick={() => setOtherOsOpen((o) => !o)}
            className="w-full min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-zinc-800 dark:text-zinc-200"
          >
            <span>
              {lang === 'ar' ? 'التحميل لنظام آخر' : 'Download for Another OS'}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-zinc-400 transition-transform duration-200 ${
                otherOsOpen ? 'rotate-180 text-[#FFB800]' : ''
              }`}
            />
          </button>

          <div
            aria-hidden={!otherOsOpen}
            inert={!otherOsOpen ? true : undefined}
            className={`grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              otherOsOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <div className="overflow-hidden">
              <div className="px-4 pb-4 pt-2 border-t border-zinc-200/70 dark:border-white/[0.06] space-y-2.5 text-xs text-zinc-600 dark:text-zinc-300">
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-black/25 px-3 py-2.5 border border-zinc-200/60 dark:border-white/[0.06]">
                  <div>
                    <div className="font-bold text-zinc-900 dark:text-white">Android / HarmonyOS</div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {lang === 'ar' ? 'حزمة APK مباشرة أو تطبيق ويب PWA' : 'Direct APK package or PWA'}
                    </div>
                  </div>
                  <a
                    href={TAYF_APK_URL}
                    download="tayf.apk"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-[#FFB800] text-[#09090B] font-extrabold text-[11px] shrink-0 active:scale-[0.97] transition-transform"
                  >
                    APK
                  </a>
                </div>

                <div className="rounded-xl bg-white dark:bg-black/25 px-3 py-2.5 border border-zinc-200/60 dark:border-white/[0.06]">
                  <div className="font-bold text-zinc-900 dark:text-white">iOS / iPadOS (Safari)</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {lang === 'ar'
                      ? 'افتح طَيف في Safari ← مشاركة (↑) ← إضافة إلى الشاشة الرئيسية.'
                      : 'Open Tayf in Safari → Share (↑) → Add to Home Screen.'}
                  </div>
                </div>

                <div className="rounded-xl bg-white dark:bg-black/25 px-3 py-2.5 border border-zinc-200/60 dark:border-white/[0.06]">
                  <div className="font-bold text-zinc-900 dark:text-white">Windows / macOS / Linux</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {lang === 'ar'
                      ? 'في Chrome / Edge / Brave: أيقونة التثبيت بشريط العنوان • أو Safari macOS: ملف ← إضافة إلى Dock.'
                      : 'Chrome / Edge / Brave: Address bar Install icon • macOS Safari: File → Add to Dock.'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return ReactDOM.createPortal(modalNode, document.body);
};
