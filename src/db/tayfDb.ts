import {
  AppSettings,
  AssetItemRecord,
  CustomFontRecord,
  ImageAdjustments,
  SavedPaletteRecord,
  SmartObjectRecord,
  TayfProject,
  TextStyle,
} from '../types/tayf';

const DB_NAME = 'tayf_studio_v1';
const DB_VERSION = 1;

export const DEFAULT_IMAGE_ADJUSTMENTS: ImageAdjustments = {
  brightness: 0,
  contrast: 0,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  saturation: 0,
  warmth: 0,
  clarity: 0,
  blur: 0,
  grain: 0,
  vignette: 0,
  preset: 'none',
};

export const DEFAULT_TEXT_STYLE: TextStyle = {
  fontFamily: 'Cairo',
  fontSize: 84,
  fontWeight: 700,
  fontStyle: 'normal',
  color: '#FFFFFF',
  fillType: 'solid',
  gradientStops: [
    { offset: 0, color: '#FFB800' },
    { offset: 100, color: '#FFF3C4' },
  ],
  gradientAngle: 135,
  strokeWidth: 0,
  strokeColor: '#09090B',
  shadowBlur: 12,
  shadowColor: 'rgba(0,0,0,0.45)',
  shadowOffsetX: 0,
  shadowOffsetY: 6,
  innerShadowBlur: 0,
  innerShadowColor: 'rgba(0,0,0,0.6)',
  outerGlowBlur: 0,
  outerGlowColor: '#FFB800',
  curveAngle: 0,
  pillBgEnabled: false,
  pillBgColor: '#FFB800',
  pillBgRadius: 24,
  pillBgPaddingX: 32,
  pillBgPaddingY: 16,
  letterSpacing: 0,
  lineHeight: 1.3,
  align: 'center',
  kashidaLevel: 0,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('smartObjects')) {
        db.createObjectStore('smartObjects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('fonts')) {
        db.createObjectStore('fonts', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('palettes')) {
        db.createObjectStore('palettes', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('assets')) {
        db.createObjectStore('assets', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putInStore<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function getFromStore<T>(storeName: string, key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function deleteFromStore(storeName: string, key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function getSettings(): Promise<AppSettings> {
  const defaults: AppSettings = {
    id: 'preferences',
    language: 'ar',
    theme: 'dark',
    showGrid: false,
    snapEnabled: true,
    palmRejection: true,
    defaultFontFamily: 'IBM Plex Sans Arabic',
    defaultExportScale: 2,
    defaultExportFormat: 'png',
  };
  try {
    const existing = await getFromStore<Partial<AppSettings> & { theme?: string }>(
      'settings',
      'preferences',
    );
    if (existing) {
      const normalizedTheme = existing.theme === 'light' ? 'light' : 'dark';
      return {
        ...defaults,
        ...existing,
        theme: normalizedTheme,
        palmRejection: existing.palmRejection ?? true,
        id: 'preferences',
      };
    }
  } catch {
    // fallback
  }
  return defaults;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await putInStore('settings', settings);
}

export async function listProjects(): Promise<TayfProject[]> {
  const items = await getAllFromStore<TayfProject>('projects');
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveProject(project: TayfProject): Promise<void> {
  await putInStore('projects', { ...project, updatedAt: Date.now() });
}

export async function deleteProject(id: string): Promise<void> {
  await deleteFromStore('projects', id);
}

export async function saveSmartObject(record: SmartObjectRecord): Promise<void> {
  await putInStore('smartObjects', record);
}

export async function getSmartObject(id: string): Promise<SmartObjectRecord | undefined> {
  return getFromStore<SmartObjectRecord>('smartObjects', id);
}

export async function listCustomFonts(): Promise<CustomFontRecord[]> {
  return getAllFromStore<CustomFontRecord>('fonts');
}

export async function saveCustomFont(font: CustomFontRecord): Promise<void> {
  await putInStore('fonts', font);
}

export async function deleteCustomFont(id: string): Promise<void> {
  await deleteFromStore('fonts', id);
}

export async function listPalettes(): Promise<SavedPaletteRecord[]> {
  return getAllFromStore<SavedPaletteRecord>('palettes');
}

export async function savePalette(palette: SavedPaletteRecord): Promise<void> {
  await putInStore('palettes', palette);
}

export async function deletePalette(id: string): Promise<void> {
  await deleteFromStore('palettes', id);
}

export async function listAssets(): Promise<AssetItemRecord[]> {
  return getAllFromStore<AssetItemRecord>('assets');
}

export async function saveAsset(asset: AssetItemRecord): Promise<void> {
  await putInStore('assets', asset);
}

export async function deleteAsset(id: string): Promise<void> {
  await deleteFromStore('assets', id);
}

export async function seedInitialWorkspaceIfEmpty(): Promise<void> {
  const projects = await listProjects();
  if (projects.length === 0) {
    const now = Date.now();
    const starterProjects: TayfProject[] = [
      {
        id: 'proj_tayf_editorial',
        name: 'ملصق طَيف الإبداعي',
        createdAt: now - 3600000,
        updatedAt: now - 120000,
        width: 1080,
        height: 1080,
        slideCount: 1,
        activeSlideIndex: 0,
        unit: 'px',
        background: {
          type: 'gradient',
          color: '#0A0A0C',
          gradientTo: '#18181F',
          gradientAngle: 145,
        },
        layers: [
          {
            id: 'lyr_prism_circle',
            name: 'هالة شمسية',
            type: 'vector',
            x: 240,
            y: 190,
            width: 600,
            height: 600,
            rotation: 0,
            opacity: 92,
            visible: true,
            locked: false,
            blendMode: 'normal',
            vector: {
              shapeKind: 'circle',
              pathData: 'M 300 0 A 300 300 0 1 1 299.9 0 Z',
              fillType: 'gradient',
              fillColor: '#FFB800',
              gradientStops: [
                { offset: 0, color: '#FFB800' },
                { offset: 100, color: '#E59400' },
              ],
              gradientAngle: 135,
              strokeColor: '#FFFFFF',
              strokeWidth: 0,
              cornerRadius: 0,
              sides: 32,
              innerRadiusRatio: 0.5,
            },
          },
          {
            id: 'lyr_prism_star',
            name: 'نجمة هندسية',
            type: 'vector',
            x: 430,
            y: 130,
            width: 220,
            height: 220,
            rotation: 12,
            opacity: 100,
            visible: true,
            locked: false,
            blendMode: 'screen',
            vector: {
              shapeKind: 'star',
              pathData: '',
              fillType: 'solid',
              fillColor: '#FFFFFF',
              gradientStops: [
                { offset: 0, color: '#FFFFFF' },
                { offset: 100, color: '#FFB800' },
              ],
              gradientAngle: 90,
              strokeColor: '#09090B',
              strokeWidth: 0,
              cornerRadius: 0,
              sides: 8,
              innerRadiusRatio: 0.42,
            },
          },
          {
            id: 'lyr_title_ar',
            name: 'عنوان طَيف',
            type: 'text',
            x: 140,
            y: 420,
            width: 800,
            height: 200,
            rotation: 0,
            opacity: 100,
            visible: true,
            locked: false,
            blendMode: 'normal',
            text: 'إبداع بلا حدود',
            textStyle: {
              ...DEFAULT_TEXT_STYLE,
              fontFamily: 'Cairo',
              fontSize: 104,
              fontWeight: 800,
              color: '#09090B',
              fillType: 'solid',
              shadowBlur: 0,
              shadowOffsetY: 0,
            },
          },
          {
            id: 'lyr_badge_pill',
            name: 'وسم منظومة MIVRA',
            type: 'text',
            x: 280,
            y: 660,
            width: 520,
            height: 90,
            rotation: 0,
            opacity: 100,
            visible: true,
            locked: false,
            blendMode: 'normal',
            text: 'طَيف • استوديو الطبقات والفيكتور',
            textStyle: {
              ...DEFAULT_TEXT_STYLE,
              fontFamily: 'Tajawal',
              fontSize: 34,
              fontWeight: 700,
              color: '#FFB800',
              pillBgEnabled: true,
              pillBgColor: '#09090B',
              pillBgRadius: 18,
              pillBgPaddingX: 28,
              pillBgPaddingY: 14,
              shadowBlur: 18,
            },
          },
        ],
      },
      {
        id: 'proj_carousel_story',
        name: 'كاروسيل عرض الهوية (3 شرائح)',
        createdAt: now - 7200000,
        updatedAt: now - 3600000,
        width: 1080,
        height: 1350,
        slideCount: 3,
        activeSlideIndex: 0,
        unit: 'px',
        background: {
          type: 'solid',
          color: '#101014',
        },
        layers: [
          {
            id: 'lyr_c_arc',
            name: 'قوس متصل بين الشرائح',
            type: 'vector',
            x: 780,
            y: 360,
            width: 680,
            height: 680,
            rotation: 0,
            opacity: 90,
            visible: true,
            locked: false,
            blendMode: 'normal',
            vector: {
              shapeKind: 'circle',
              pathData: '',
              fillType: 'gradient',
              fillColor: '#FFB800',
              gradientStops: [
                { offset: 0, color: '#FFB800' },
                { offset: 100, color: '#FF6B00' },
              ],
              gradientAngle: 45,
              strokeColor: '#FFFFFF',
              strokeWidth: 0,
              cornerRadius: 0,
              sides: 32,
              innerRadiusRatio: 0.5,
            },
          },
          {
            id: 'lyr_c_text1',
            name: 'عنوان الشريحة الأولى',
            type: 'text',
            x: 90,
            y: 480,
            width: 860,
            height: 220,
            rotation: 0,
            opacity: 100,
            visible: true,
            locked: false,
            blendMode: 'normal',
            text: 'كاروسيل انسيابي متواصل',
            textStyle: {
              ...DEFAULT_TEXT_STYLE,
              fontFamily: 'Reem Kufi',
              fontSize: 78,
              color: '#FFFFFF',
            },
          },
          {
            id: 'lyr_c_text2',
            name: 'عنوان الشريحة الثانية',
            type: 'text',
            x: 1180,
            y: 520,
            width: 880,
            height: 220,
            rotation: 0,
            opacity: 100,
            visible: true,
            locked: false,
            blendMode: 'normal',
            text: 'تقطيع تلقائي بدقة كاملة',
            textStyle: {
              ...DEFAULT_TEXT_STYLE,
              fontFamily: 'Cairo',
              fontSize: 72,
              color: '#FFB800',
            },
          },
        ],
      },
    ];

    for (const proj of starterProjects) {
      await saveProject(proj);
    }
  }

  const palettes = await listPalettes();
  if (palettes.length === 0) {
    const defaults: SavedPaletteRecord[] = [
      {
        id: 'pal_mivra_solar',
        name: 'MIVRA Solar Spectrum',
        colors: ['#FFB800', '#E59400', '#09090B', '#F4F4F5', '#FF6B00'],
        createdAt: Date.now(),
      },
      {
        id: 'pal_arabic_ink',
        name: 'حبر المخطوطات الدمشقي',
        colors: ['#1C1917', '#D97706', '#FEF3C7', '#0F766E', '#991B1B'],
        createdAt: Date.now(),
      },
      {
        id: 'pal_nordic_studio',
        name: 'استوديو الشمال المحايد',
        colors: ['#0A0A0C', '#27272A', '#71717A', '#E4E4E7', '#3B82F6'],
        createdAt: Date.now(),
      },
    ];
    for (const pal of defaults) {
      await savePalette(pal);
    }
  }

  const assets = await listAssets();
  if (assets.length === 0) {
    const starterSvgs: AssetItemRecord[] = [
      {
        id: 'ast_burst',
        name: 'شعار نجمة طيف',
        kind: 'svg',
        width: 240,
        height: 240,
        createdAt: Date.now(),
        svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 5 L61 36 L95 36 L67 56 L78 90 L50 70 L22 90 L33 56 L5 36 L39 36 Z" fill="#FFB800"/></svg>`,
        dataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 5 L61 36 L95 36 L67 56 L78 90 L50 70 L22 90 L33 56 L5 36 L39 36 Z" fill="#FFB800"/></svg>`)}`,
      },
      {
        id: 'ast_arabesque',
        name: 'زخرفة هندسية ثمانية',
        kind: 'svg',
        width: 240,
        height: 240,
        createdAt: Date.now(),
        svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="18" y="18" width="64" height="64" fill="none" stroke="#FFB800" stroke-width="6"/><rect x="18" y="18" width="64" height="64" transform="rotate(45 50 50)" fill="none" stroke="#FFB800" stroke-width="6"/><circle cx="50" cy="50" r="14" fill="#FFB800"/></svg>`,
        dataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="18" y="18" width="64" height="64" fill="none" stroke="#FFB800" stroke-width="6"/><rect x="18" y="18" width="64" height="64" transform="rotate(45 50 50)" fill="none" stroke="#FFB800" stroke-width="6"/><circle cx="50" cy="50" r="14" fill="#FFB800"/></svg>`)}`,
      },
      {
        id: 'ast_ribbon',
        name: 'شريط عنوان انسيابي',
        kind: 'svg',
        width: 320,
        height: 120,
        createdAt: Date.now(),
        svgMarkup: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 100"><path d="M10 20 Q160 0 310 20 L295 80 Q160 65 25 80 Z" fill="#FFB800"/></svg>`,
        dataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 100"><path d="M10 20 Q160 0 310 20 L295 80 Q160 65 25 80 Z" fill="#FFB800"/></svg>`)}`,
      },
    ];
    for (const ast of starterSvgs) {
      await saveAsset(ast);
    }
  }
}
