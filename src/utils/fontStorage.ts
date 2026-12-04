import JSZip from 'jszip';
import { CustomFontRecord, Language } from '../types/tayf';

export const FONTS_DB_NAME = 'tayf_custom_fonts';
export const FONTS_STORE_NAME = 'fonts';
const FONTS_DB_VERSION = 1;

const LEGACY_DB_NAME = 'tayf_studio_v1';
const LEGACY_STORE_NAME = 'fonts';

export interface BuiltinFontItem {
  id: string;
  family: string;
  lang: 'ar' | 'en';
}

export const BUILTIN_FONTS: BuiltinFontItem[] = [
  { id: 'builtin_cairo', family: 'Cairo', lang: 'ar' },
  { id: 'builtin_tajawal', family: 'Tajawal', lang: 'ar' },
  { id: 'builtin_ibm_plex_ar', family: 'IBM Plex Sans Arabic', lang: 'ar' },
  { id: 'builtin_amiri', family: 'Amiri', lang: 'ar' },
  { id: 'builtin_reem_kufi', family: 'Reem Kufi', lang: 'ar' },
  { id: 'builtin_aref_ruqaa', family: 'Aref Ruqaa', lang: 'ar' },
  { id: 'builtin_plus_jakarta', family: 'Plus Jakarta Sans', lang: 'en' },
  { id: 'builtin_jetbrains_mono', family: 'JetBrains Mono', lang: 'en' },
];

export const BUILTIN_FONT_FAMILIES = BUILTIN_FONTS.map((f) => f.family);

export const FONT_SPECIMEN_AR = 'أبجد هوز — استوديو طَيف للتصميم 2026';
export const FONT_SPECIMEN_EN = 'The quick brown fox — Tayf Design Studio 2026';

const FONT_EXT_RE = /\.(ttf|otf|woff2?)$/i;

const ARABIC_NAME_HINTS = [
  'arab',
  'arabic',
  'kufi',
  'kufy',
  'naskh',
  'ruqaa',
  'thuluth',
  'diwani',
  'amiri',
  'cairo',
  'tajawal',
  'almarai',
  'changa',
  'messiri',
  'lateef',
  'scheherazade',
  'readex',
  'rabar',
  'hacen',
  'janna',
  'bein',
  'bahij',
  'shamel',
  'somar',
  'arbfonts',
  'ge_ss',
  'ge ss',
  'dubai',
  'vazirmatn',
];

export function isSupportedFontFilename(name: string): boolean {
  const base = name.split('/').pop() || name;
  if (!base || base.startsWith('.') || name.includes('__MACOSX/')) return false;
  return FONT_EXT_RE.test(base);
}

export function cleanFontFamilyName(fileName: string): string {
  const base = (fileName.split('/').pop() || fileName).replace(FONT_EXT_RE, '');
  const cleaned = base
    .replace(/[_]+/g, ' ')
    .replace(/[^\w\u0600-\u06FF\s-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || `CustomFont_${Date.now()}`;
}

export function getFontMimeType(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'otf':
      return 'font/otf';
    case 'woff':
      return 'font/woff';
    case 'woff2':
      return 'font/woff2';
    case 'ttf':
    default:
      return 'font/ttf';
  }
}

/**
 * Inspects uncompressed TrueType / OpenType SFNT `OS/2` table `ulUnicodeRange1`
 * bit 13 (Arabic U+0600-U+06FF). Returns boolean if `OS/2` is readable, or null.
 */
export function detectArabicSupportFromSfnt(bytes: Uint8Array): boolean | null {
  if (bytes.byteLength < 12) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sfntTag = view.getUint32(0, false);
  // 0x00010000 (TrueType), 0x4F54544F ('OTTO' CFF), 0x74727565 ('true')
  if (sfntTag !== 0x00010000 && sfntTag !== 0x4f54544f && sfntTag !== 0x74727565) {
    return null;
  }
  const numTables = view.getUint16(4, false);
  if (numTables === 0 || 12 + numTables * 16 > bytes.byteLength) return null;

  for (let i = 0; i < numTables; i++) {
    const entryOffset = 12 + i * 16;
    const tag =
      String.fromCharCode(bytes[entryOffset]) +
      String.fromCharCode(bytes[entryOffset + 1]) +
      String.fromCharCode(bytes[entryOffset + 2]) +
      String.fromCharCode(bytes[entryOffset + 3]);
    if (tag === 'OS/2') {
      const tableOffset = view.getUint32(entryOffset + 8, false);
      const tableLength = view.getUint32(entryOffset + 12, false);
      if (tableOffset + 46 > bytes.byteLength || tableLength < 46) return null;
      const ulUnicodeRange1 = view.getUint32(tableOffset + 42, false);
      return (ulUnicodeRange1 & (1 << 13)) !== 0;
    }
  }
  return null;
}

export function detectFontLanguage(
  nameOrFamily: string,
  bytes?: Uint8Array,
  fallbackLang: 'ar' | 'en' = 'ar',
): 'ar' | 'en' {
  if (/[\u0600-\u06FF]/.test(nameOrFamily)) return 'ar';
  const lower = nameOrFamily.toLowerCase();
  if (ARABIC_NAME_HINTS.some((hint) => lower.includes(hint))) return 'ar';

  if (bytes) {
    const sfntArabic = detectArabicSupportFromSfnt(bytes);
    if (sfntArabic === true) return 'ar';
    if (sfntArabic === false) return 'en';
  }

  return fallbackLang;
}

export function formatFontImportToast(count: number, lang: Language): string {
  if (lang === 'en') {
    if (count === 0) return 'No valid font files found';
    return `Added ${count} ${count === 1 ? 'font' : 'fonts'} successfully`;
  }
  if (count === 0) return 'لم يتم العثور على ملفات خطوط صالحة';
  if (count === 1) return 'تم إضافة خط واحد بنجاح';
  if (count === 2) return 'تم إضافة خطين بنجاح';
  if (count <= 10) return `تم إضافة ${count} خطوط بنجاح`;
  return `تم إضافة ${count} خطاً بنجاح`;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function fontBytesToDataUrl(bytes: Uint8Array, format: string): string {
  const mime = getFontMimeType(format);
  return `data:${mime};base64,${uint8ToBase64(bytes)}`;
}

function openFontsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(FONTS_DB_NAME, FONTS_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(FONTS_STORE_NAME)) {
        db.createObjectStore(FONTS_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readLegacyFontsFromStudioDb(): Promise<CustomFontRecord[]> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(LEGACY_DB_NAME);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
          db.close();
          resolve([]);
          return;
        }
        const tx = db.transaction(LEGACY_STORE_NAME, 'readonly');
        const getReq = tx.objectStore(LEGACY_STORE_NAME).getAll();
        getReq.onsuccess = () => {
          db.close();
          resolve((getReq.result as CustomFontRecord[]) || []);
        };
        getReq.onerror = () => {
          db.close();
          resolve([]);
        };
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function listStoredCustomFonts(): Promise<CustomFontRecord[]> {
  const db = await openFontsDb();
  const existing = await new Promise<CustomFontRecord[]>((resolve, reject) => {
    const tx = db.transaction(FONTS_STORE_NAME, 'readonly');
    const req = tx.objectStore(FONTS_STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as CustomFontRecord[]) || []);
    req.onerror = () => reject(req.error);
  });

  if (existing.length > 0) {
    return existing
      .map((f) => ({
        ...f,
        lang: f.lang ?? detectFontLanguage(`${f.family} ${f.fileName}`),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  // One-time seamless migration from legacy `tayf_studio_v1.fonts` if any existed
  const legacy = await readLegacyFontsFromStudioDb();
  if (legacy.length > 0) {
    for (const f of legacy) {
      const normalized: CustomFontRecord = {
        ...f,
        lang: f.lang ?? detectFontLanguage(`${f.family} ${f.fileName}`),
      };
      await saveStoredCustomFont(normalized);
    }
    return legacy
      .map((f) => ({
        ...f,
        lang: f.lang ?? detectFontLanguage(`${f.family} ${f.fileName}`),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  return [];
}

export async function saveStoredCustomFont(font: CustomFontRecord): Promise<void> {
  const db = await openFontsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FONTS_STORE_NAME, 'readwrite');
    const req = tx.objectStore(FONTS_STORE_NAME).put(font);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteStoredCustomFont(id: string): Promise<void> {
  const db = await openFontsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FONTS_STORE_NAME, 'readwrite');
    const req = tx.objectStore(FONTS_STORE_NAME).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function registerFontFaceInDocument(
  family: string,
  source: string | ArrayBuffer | Uint8Array,
): Promise<boolean> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return false;
  try {
    const fontSource =
      typeof source === 'string'
        ? `url(${source})`
        : source instanceof Uint8Array
          ? new Uint8Array(source).buffer
          : source;
    const face = new FontFace(family, fontSource);
    await face.load();
    document.fonts.add(face);
    return true;
  } catch {
    return false;
  }
}

export async function registerAllStoredFontFaces(fonts: CustomFontRecord[]): Promise<void> {
  for (const font of fonts) {
    await registerFontFaceInDocument(font.family, font.dataUrl);
  }
}

export interface BatchFontImportResult {
  imported: CustomFontRecord[];
  skippedCount: number;
}

export async function importFontFilesBatch(
  files: FileList | File[],
  fallbackLang: 'ar' | 'en' = 'ar',
): Promise<BatchFontImportResult> {
  const list = Array.from(files);
  const imported: CustomFontRecord[] = [];
  let skippedCount = 0;
  let seq = 0;

  const processFontBytes = async (fileName: string, bytes: Uint8Array) => {
    const baseName = fileName.split('/').pop() || fileName;
    const extMatch = baseName.match(FONT_EXT_RE);
    if (!extMatch) {
      skippedCount += 1;
      return;
    }
    const format = extMatch[1].toLowerCase();
    const family = cleanFontFamilyName(baseName);
    const dataUrl = fontBytesToDataUrl(bytes, format);
    const lang = detectFontLanguage(baseName, bytes, fallbackLang);

    // Load into browser FontFace API immediately (binary first, dataUrl fallback)
    const loaded = await registerFontFaceInDocument(family, bytes);
    if (!loaded) {
      await registerFontFaceInDocument(family, dataUrl);
    }

    const record: CustomFontRecord = {
      id: `font_${Date.now()}_${seq++}`,
      family,
      fileName: baseName,
      format,
      dataUrl,
      createdAt: Date.now() + seq,
      lang,
    };

    await saveStoredCustomFont(record);
    imported.push(record);
  };

  for (const file of list) {
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.zip') || file.type === 'application/zip' || file.type === 'application/x-zip-compressed') {
      try {
        const zipBuffer = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(zipBuffer);
        const entries = Object.values(zip.files).filter(
          (entry) => !entry.dir && isSupportedFontFilename(entry.name),
        );
        if (entries.length === 0) {
          skippedCount += 1;
          continue;
        }
        for (const entry of entries) {
          try {
            const bytes = await entry.async('uint8array');
            await processFontBytes(entry.name, bytes);
          } catch {
            skippedCount += 1;
          }
        }
      } catch {
        skippedCount += 1;
      }
      continue;
    }

    if (isSupportedFontFilename(file.name)) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await processFontBytes(file.name, bytes);
      } catch {
        skippedCount += 1;
      }
    } else {
      skippedCount += 1;
    }
  }

  return { imported, skippedCount };
}
