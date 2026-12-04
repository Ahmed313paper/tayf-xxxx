import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { Check, Pipette, X } from 'lucide-react';
import { useBackDismiss } from '../../hooks/useAndroidBackGuard';
import { Language, SavedPaletteRecord } from '../../types/tayf';

interface ColorPickerPopoverProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  value: string;
  onChange: (nextColor: string) => void;
  onClose: () => void;
  lang: Language;
  palettes?: SavedPaletteRecord[];
  onRequestEyedropper?: () => void;
  title?: string;
}

const RECENT_COLORS_KEY = 'tayf_recent_colors';
const DEFAULT_SWATCHES = ['#FFB800', '#E59400', '#FFFFFF', '#09090B', '#FF6B00', '#EF4444', '#10B981', '#3B82F6'];

interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface HSV {
  h: number; // 0..360
  s: number; // 0..100
  v: number; // 0..100
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function parseColor(input: string): RGBA {
  const raw = (input || '#FFB800').trim();
  if (raw.startsWith('#')) {
    const hex = raw.slice(1);
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16) || 0,
        g: parseInt(hex[1] + hex[1], 16) || 0,
        b: parseInt(hex[2] + hex[2], 16) || 0,
        a: 1,
      };
    }
    if (hex.length === 6 || hex.length === 8) {
      return {
        r: parseInt(hex.slice(0, 2), 16) || 0,
        g: parseInt(hex.slice(2, 4), 16) || 0,
        b: parseInt(hex.slice(4, 6), 16) || 0,
        a: hex.length === 8 ? Number(((parseInt(hex.slice(6, 8), 16) || 255) / 255).toFixed(2)) : 1,
      };
    }
  }
  const rgbaMatch = raw.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (rgbaMatch) {
    return {
      r: clamp(Math.round(Number(rgbaMatch[1])), 0, 255),
      g: clamp(Math.round(Number(rgbaMatch[2])), 0, 255),
      b: clamp(Math.round(Number(rgbaMatch[3])), 0, 255),
      a: rgbaMatch[4] !== undefined ? clamp(Number(rgbaMatch[4]), 0, 1) : 1,
    };
  }
  return { r: 255, g: 184, b: 0, a: 1 };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function formatColorOutput(r: number, g: number, b: number, a: number): string {
  const alpha = clamp(Number(a.toFixed(2)), 0, 1);
  if (alpha >= 0.99) {
    return rgbToHex(r, g, b);
  }
  return `rgba(${clamp(Math.round(r), 0, 255)}, ${clamp(Math.round(g), 0, 255)}, ${clamp(Math.round(b), 0, 255)}, ${alpha})`;
}

function rgbToHsv(r: number, g: number, b: number): HSV {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h = Math.round((h * 60 + 360) % 360);
  }
  const s = max === 0 ? 0 : Math.round((d / max) * 100);
  const v = Math.round(max * 100);
  return { h, s, v };
}

function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = vn - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  const hh = ((h % 360) + 360) % 360;
  if (hh < 60) [rp, gp, bp] = [c, x, 0];
  else if (hh < 120) [rp, gp, bp] = [x, c, 0];
  else if (hh < 180) [rp, gp, bp] = [0, c, x];
  else if (hh < 240) [rp, gp, bp] = [0, x, c];
  else if (hh < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

function loadRecentColors(): string[] {
  if (typeof localStorage === 'undefined') return DEFAULT_SWATCHES;
  try {
    const raw = localStorage.getItem(RECENT_COLORS_KEY);
    if (!raw) return DEFAULT_SWATCHES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed.slice(0, 8) : DEFAULT_SWATCHES;
  } catch {
    return DEFAULT_SWATCHES;
  }
}

function pushRecentColor(hex: string): string[] {
  const normalized = hex.toUpperCase();
  const next = [normalized, ...loadRecentColors().filter((c) => c.toUpperCase() !== normalized)].slice(0, 8);
  try {
    localStorage.setItem(RECENT_COLORS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export const ColorPickerPopover: React.FC<ColorPickerPopoverProps> = ({
  open,
  anchorEl,
  value,
  onChange,
  onClose,
  lang,
  palettes,
  onRequestEyedropper,
  title,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const svBoxRef = useRef<HTMLDivElement>(null);
  useBackDismiss(open, onClose, 100, 'color-picker');
  const parsed = useMemo(() => parseColor(value), [value]);
  const initialHsv = useMemo(() => rgbToHsv(parsed.r, parsed.g, parsed.b), [parsed.b, parsed.g, parsed.r]);

  const [hsv, setHsv] = useState<HSV>(initialHsv);
  const [alpha, setAlpha] = useState<number>(parsed.a);
  const [hexDraft, setHexDraft] = useState<string>(rgbToHex(parsed.r, parsed.g, parsed.b));
  const [recentColors, setRecentColors] = useState<string[]>(() => loadRecentColors());
  const [position, setPosition] = useState<{ top: number; left: number; width: number }>({
    top: 80,
    left: 20,
    width: 288,
  });

  // Sync internal HSV/alpha when external value changes
  useEffect(() => {
    if (!open) return;
    const p = parseColor(value);
    const nextHsv = rgbToHsv(p.r, p.g, p.b);
    setHsv((prev) => ({
      h: nextHsv.s === 0 && nextHsv.v === 0 ? prev.h : nextHsv.h,
      s: nextHsv.s,
      v: nextHsv.v,
    }));
    setAlpha(p.a);
    setHexDraft(rgbToHex(p.r, p.g, p.b));
  }, [open, value]);

  // Compute clamped fixed position
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const updatePos = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const popW = Math.min(296, vw - 24);
      const popH = 420;
      if (!anchorEl) {
        setPosition({
          top: Math.max(16, Math.round((vh - popH) / 2)),
          left: Math.max(12, Math.round((vw - popW) / 2)),
          width: popW,
        });
        return;
      }
      const rect = anchorEl.getBoundingClientRect();
      let left = rect.left;
      if (left + popW > vw - 12) left = vw - popW - 12;
      if (left < 12) left = 12;

      let top = rect.top - popH - 10;
      if (top < 12) {
        top = Math.min(vh - popH - 12, rect.bottom + 10);
      }
      top = Math.max(12, Math.min(vh - popH - 12, top));
      setPosition({ top: Math.round(top), left: Math.round(left), width: popW });
    };

    updatePos();
    window.addEventListener('resize', updatePos);
    return () => window.removeEventListener('resize', updatePos);
  }, [anchorEl, open]);

  // Outside click + Escape dismissal
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (popoverRef.current?.contains(target)) return;
      if (anchorEl?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [anchorEl, onClose, open]);

  const emitColor = useCallback(
    (nextHsv: HSV, nextAlpha: number, saveRecent = false) => {
      const rgb = hsvToRgb(nextHsv.h, nextHsv.s, nextHsv.v);
      const hex = rgbToHex(rgb.r, rgb.g, rgb.b);
      setHexDraft(hex);
      const formatted = formatColorOutput(rgb.r, rgb.g, rgb.b, nextAlpha);
      onChange(formatted);
      if (saveRecent) {
        setRecentColors(pushRecentColor(hex));
      }
    },
    [onChange],
  );

  const handleSvPointer = (clientX: number, clientY: number, commit: boolean) => {
    const el = svBoxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.round(clamp(((clientX - rect.left) / Math.max(1, rect.width)) * 100, 0, 100));
    const v = Math.round(clamp((1 - (clientY - rect.top) / Math.max(1, rect.height)) * 100, 0, 100));
    const next = { ...hsv, s, v };
    setHsv(next);
    emitColor(next, alpha, commit);
  };

  const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    handleSvPointer(e.clientX, e.clientY, false);

    const onMove = (ev: PointerEvent) => handleSvPointer(ev.clientX, ev.clientY, false);
    const onUp = (ev: PointerEvent) => {
      handleSvPointer(ev.clientX, ev.clientY, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleHexCommit = (rawHex: string) => {
    setHexDraft(rawHex);
    const clean = rawHex.trim().startsWith('#') ? rawHex.trim() : `#${rawHex.trim()}`;
    if (/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(clean)) {
      const p = parseColor(clean);
      const nextHsv = rgbToHsv(p.r, p.g, p.b);
      setHsv(nextHsv);
      onChange(formatColorOutput(p.r, p.g, p.b, alpha));
      setRecentColors(pushRecentColor(rgbToHex(p.r, p.g, p.b)));
    }
  };

  const currentRgb = hsvToRgb(hsv.h, hsv.s, hsv.v);
  const pureHueHex = (() => {
    const pure = hsvToRgb(hsv.h, 100, 100);
    return rgbToHex(pure.r, pure.g, pure.b);
  })();

  const handleEyeDropper = async () => {
    const win = window as unknown as {
      EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
    };
    if (win.EyeDropper) {
      try {
        const picker = new win.EyeDropper();
        const result = await picker.open();
        if (result?.sRGBHex) {
          handleHexCommit(result.sRGBHex);
        }
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    if (onRequestEyedropper) {
      onRequestEyedropper();
      onClose();
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const savedPaletteColors = (palettes ?? []).flatMap((p) => p.colors).slice(0, 10);

  const node = (
    <div
      ref={popoverRef}
      role="dialog"
      aria-modal="false"
      aria-label={title || (lang === 'ar' ? 'منتقي الألوان' : 'Color Picker')}
      style={{
        position: 'fixed',
        top: `${position.top}px`,
        left: `${position.left}px`,
        width: `${position.width}px`,
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="tayf-pop-enter z-[130] rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 shadow-2xl p-3.5 space-y-3 text-zinc-900 dark:text-zinc-100 select-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-5 h-5 rounded-md border border-zinc-300 dark:border-white/20 shrink-0"
            style={{ backgroundColor: formatColorOutput(currentRgb.r, currentRgb.g, currentRgb.b, alpha) }}
          />
          <span className="text-xs font-extrabold truncate">
            {title || (lang === 'ar' ? 'منتقي الألوان' : 'Color Picker')}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleEyeDropper}
            aria-label={lang === 'ar' ? 'قطارة الألوان' : 'Eyedropper'}
            className="w-7 h-7 rounded-lg flex items-center justify-center bg-zinc-100 dark:bg-white/10 hover:text-[#FFB800] transition"
          >
            <Pipette className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'ar' ? 'إغلاق' : 'Close'}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/10 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2D Saturation / Brightness Gradient Square */}
      <div
        ref={svBoxRef}
        onPointerDown={handleSvPointerDown}
        style={{ backgroundColor: pureHueHex, touchAction: 'none' }}
        className="relative w-full h-36 rounded-xl overflow-hidden cursor-crosshair border border-zinc-200 dark:border-white/10"
      >
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(to right, #FFFFFF, rgba(255,255,255,0))' }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(to top, #000000, rgba(0,0,0,0))' }}
        />
        <div
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            transform: 'translate(-50%, -50%)',
          }}
          className="absolute w-4 h-4 rounded-full border-2 border-[#FFB800] ring-2 ring-black/60 shadow-md pointer-events-none"
        />
      </div>

      {/* Hue & Alpha Sliders */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-zinc-500 w-7">H</span>
          <input
            type="range"
            aria-label="Hue"
            min={0}
            max={360}
            value={hsv.h}
            onChange={(e) => {
              const next = { ...hsv, h: Number(e.target.value) };
              setHsv(next);
              emitColor(next, alpha, false);
            }}
            onMouseUp={() => emitColor(hsv, alpha, true)}
            style={{
              background:
                'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
            }}
            className="flex-1 h-3 rounded-full appearance-none cursor-pointer accent-[#FFB800]"
          />
          <span className="text-[10px] font-mono tabular-nums w-8 text-end">{hsv.h}°</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-zinc-500 w-7">A</span>
          <div className="relative flex-1 h-3 rounded-full overflow-hidden checkerboard-bg border border-zinc-200 dark:border-white/10">
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `linear-gradient(to right, transparent, ${rgbToHex(currentRgb.r, currentRgb.g, currentRgb.b)})`,
              }}
            />
            <input
              type="range"
              aria-label="Alpha"
              min={0}
              max={100}
              value={Math.round(alpha * 100)}
              onChange={(e) => {
                const nextA = Number(e.target.value) / 100;
                setAlpha(nextA);
                emitColor(hsv, nextA, false);
              }}
              onMouseUp={() => emitColor(hsv, alpha, true)}
              className="relative w-full h-3 appearance-none bg-transparent cursor-pointer accent-[#FFB800]"
            />
          </div>
          <span className="text-[10px] font-mono tabular-nums w-8 text-end">{Math.round(alpha * 100)}%</span>
        </div>
      </div>

      {/* HEX & R/G/B Inputs */}
      <div className="grid grid-cols-12 gap-1.5 items-center" dir="ltr">
        <div className="col-span-5">
          <span className="block text-[9px] font-mono text-zinc-500 mb-0.5">HEX</span>
          <input
            type="text"
            aria-label="HEX"
            value={hexDraft}
            onChange={(e) => handleHexCommit(e.target.value)}
            className="w-full h-8 rounded-lg border border-zinc-200 dark:border-white/15 bg-zinc-50 dark:bg-[#191920] px-2 text-xs font-mono font-bold focus:border-[#FFB800] focus:outline-none"
          />
        </div>
        {(
          [
            { label: 'R', val: currentRgb.r },
            { label: 'G', val: currentRgb.g },
            { label: 'B', val: currentRgb.b },
          ] as const
        ).map((ch) => (
          <div key={ch.label} className="col-span-2">
            <span className="block text-[9px] font-mono text-zinc-500 mb-0.5">{ch.label}</span>
            <input
              type="number"
              aria-label={ch.label}
              min={0}
              max={255}
              value={ch.val}
              onChange={(e) => {
                const v = clamp(Number(e.target.value) || 0, 0, 255);
                const r = ch.label === 'R' ? v : currentRgb.r;
                const g = ch.label === 'G' ? v : currentRgb.g;
                const b = ch.label === 'B' ? v : currentRgb.b;
                const nextHsv = rgbToHsv(r, g, b);
                setHsv(nextHsv);
                const hex = rgbToHex(r, g, b);
                setHexDraft(hex);
                onChange(formatColorOutput(r, g, b, alpha));
              }}
              className="w-full h-8 rounded-lg border border-zinc-200 dark:border-white/15 bg-zinc-50 dark:bg-[#191920] px-1 text-[11px] font-mono text-center tabular-nums focus:border-[#FFB800] focus:outline-none"
            />
          </div>
        ))}
        <div className="col-span-1 flex items-end justify-end h-full pb-1">
          <button
            type="button"
            onClick={() => {
              setRecentColors(pushRecentColor(hexDraft));
              onClose();
            }}
            aria-label={lang === 'ar' ? 'تطبيق اللون' : 'Apply color'}
            className="w-6 h-6 rounded-md bg-[#FFB800] text-[#09090B] flex items-center justify-center"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Recent & Saved Palettes Swatches */}
      <div className="space-y-1.5 pt-1 border-t border-zinc-200 dark:border-white/10">
        <div className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400">
          {lang === 'ar' ? 'الألوان الأخيرة ولوحات الأصول' : 'Recent & Brand Palettes'}
        </div>
        <div className="grid grid-cols-8 gap-1.5">
          {recentColors.map((hex, i) => (
            <button
              key={`rec_${i}_${hex}`}
              type="button"
              onClick={() => handleHexCommit(hex)}
              style={{ backgroundColor: hex }}
              aria-label={`Select color ${hex}`}
              className="h-6 rounded-md border border-zinc-300 dark:border-white/15 hover:scale-105 transition"
            />
          ))}
        </div>
        {savedPaletteColors.length > 0 && (
          <div className="grid grid-cols-10 gap-1 pt-1">
            {savedPaletteColors.map((hex, i) => (
              <button
                key={`pal_${i}_${hex}`}
                type="button"
                onClick={() => handleHexCommit(hex)}
                style={{ backgroundColor: hex }}
                aria-label={`Palette color ${hex}`}
                className="h-5 rounded border border-zinc-300 dark:border-white/15 hover:scale-105 transition"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return ReactDOM.createPortal(node, document.body);
};

interface ColorSwatchButtonProps {
  value: string;
  onChange: (next: string) => void;
  lang: Language;
  palettes?: SavedPaletteRecord[];
  ariaLabel: string;
  title?: string;
  onRequestEyedropper?: () => void;
  sizeClass?: string;
}

export const ColorSwatchButton: React.FC<ColorSwatchButtonProps> = ({
  value,
  onChange,
  lang,
  palettes,
  ariaLabel,
  title,
  onRequestEyedropper,
  sizeClass = 'w-[42px] h-[42px]',
}) => {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`${sizeClass} relative rounded-lg overflow-hidden checkerboard-bg border-2 transition shrink-0 cursor-pointer ${
          open ? 'border-[#FFB800] ring-2 ring-[#FFB800]/40' : 'border-zinc-300 dark:border-white/20 hover:border-[#FFB800]'
        }`}
      >
        <span className="absolute inset-0" style={{ backgroundColor: value }} />
      </button>

      <ColorPickerPopover
        open={open}
        anchorEl={btnRef.current}
        value={value}
        onChange={onChange}
        onClose={() => setOpen(false)}
        lang={lang}
        palettes={palettes}
        onRequestEyedropper={onRequestEyedropper}
        title={title || ariaLabel}
      />
    </>
  );
};
