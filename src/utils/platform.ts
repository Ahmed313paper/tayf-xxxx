import { CanvasPreset, DetectedOS } from '../types/tayf';

export const TAYF_VERSION = '1.0.0';
export const TAYF_APK_URL = 'https://github.com/Ahmed313paper/project/releases/download/v1.2/tayf.apk';

export function detectOperatingSystem(
  uaInput?: string,
  platformInput?: string,
  maxTouchPoints?: number,
): DetectedOS {
  const ua = (uaInput ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')).toLowerCase();
  const platform = (platformInput ?? (typeof navigator !== 'undefined' ? navigator.platform : '')).toLowerCase();
  const touchPoints = maxTouchPoints ?? (typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0);

  if (ua.includes('harmonyos') || ua.includes('openharmony') || ua.includes('arkweb')) {
    return 'HarmonyOS';
  }
  if (ua.includes('android')) {
    return 'Android';
  }
  if (/ipad/.test(ua) || (platform === 'macintel' && touchPoints > 1)) {
    return 'iPadOS';
  }
  if (/iphone|ipod/.test(ua)) {
    return 'iOS';
  }
  if (ua.includes('win')) {
    return 'Windows';
  }
  if (ua.includes('mac')) {
    return 'macOS';
  }
  return 'Linux';
}

export function isIOSOrIPadOS(): boolean {
  const os = detectOperatingSystem();
  return os === 'iOS' || os === 'iPadOS';
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const displayModes = [
    '(display-mode: standalone)',
    '(display-mode: minimal-ui)',
    '(display-mode: window-controls-overlay)',
    '(display-mode: fullscreen)',
  ];
  const matchesMedia =
    typeof window.matchMedia === 'function' &&
    displayModes.some((query) => window.matchMedia(query).matches);
  const iosStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const androidReferrer =
    typeof document !== 'undefined' &&
    typeof document.referrer === 'string' &&
    document.referrer.startsWith('android-app://');

  return matchesMedia || iosStandalone || androidReferrer;
}

export function cmToPx(cm: number, dpi = 150): number {
  return Math.max(64, Math.round((cm / 2.54) * dpi));
}

export function pxToCm(px: number, dpi = 150): number {
  return Math.round(((px / dpi) * 2.54) * 10) / 10;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  { id: '1:1', labelAr: 'منشور مربع', labelEn: 'Square Post', ratioLabel: '1:1', width: 1080, height: 1080, category: 'social' },
  { id: '4:5', labelAr: 'بورتريه عمودي', labelEn: 'Portrait Post', ratioLabel: '4:5', width: 1080, height: 1350, category: 'social' },
  { id: '9:16', labelAr: 'ستوري', labelEn: 'Story / Vertical', ratioLabel: '9:16', width: 1080, height: 1920, category: 'social' },
  { id: '16:9', labelAr: 'يوتيوب / عرض', labelEn: 'YouTube / Cover', ratioLabel: '16:9', width: 1920, height: 1080, category: 'cinema' },
  { id: '4:3', labelAr: 'كلاسيكي', labelEn: 'Classic 4:3', ratioLabel: '4:3', width: 1440, height: 1080, category: 'cinema' },
  { id: '3:4', labelAr: 'عمودي', labelEn: 'Portrait 3:4', ratioLabel: '3:4', width: 1080, height: 1440, category: 'social' },
  { id: 'a4', labelAr: 'طباعة', labelEn: 'A4 Print', ratioLabel: 'A4', width: 1240, height: 1754, category: 'print' },
];
