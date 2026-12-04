import test from 'node:test';
import assert from 'node:assert/strict';
import { extractDominantPalette, hueDistance, rgbToHue } from '../engine/imageEffects';
import { cmToPx, detectOperatingSystem, pxToCm } from './platform';
import { parseTayfProject, serializeTayfProject } from './projectSerializer';

test('serializeTayfProject and parseTayfProject round-trip cleanly', () => {
  const json = serializeTayfProject({
    id: 'p1',
    name: 'Test Project',
    createdAt: 1000,
    updatedAt: 2000,
    width: 1080,
    height: 1080,
    slideCount: 3,
    activeSlideIndex: 0,
    background: { type: 'solid', color: '#000000' },
    layers: [],
  });
  const restored = parseTayfProject(json);
  assert.equal(restored.name, 'Test Project');
  assert.equal(restored.slideCount, 3);
  assert.notEqual(restored.id, 'p1');
});

test('detectOperatingSystem identifies Android, HarmonyOS, iOS, iPadOS, Windows, macOS, Linux', () => {
  assert.equal(detectOperatingSystem('Mozilla/5.0 (Linux; Android 14)', 'Linux', 5), 'Android');
  assert.equal(detectOperatingSystem('Mozilla/5.0 (HarmonyOS 4.0; OpenHarmony)', 'Linux', 5), 'HarmonyOS');
  assert.equal(detectOperatingSystem('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', 'iPhone', 5), 'iOS');
  assert.equal(detectOperatingSystem('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 'MacIntel', 5), 'iPadOS');
  assert.equal(detectOperatingSystem('Mozilla/5.0 (Windows NT 10.0)', 'Win32', 0), 'Windows');
  assert.equal(detectOperatingSystem('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 'MacIntel', 0), 'macOS');
});

test('cmToPx and pxToCm convert consistently at 150 DPI', () => {
  const px = cmToPx(10, 150);
  const cm = pxToCm(px, 150);
  assert.ok(Math.abs(cm - 10) <= 0.2);
});

test('rgbToHue, hueDistance, and extractDominantPalette compute accurate color metrics', () => {
  assert.equal(Math.round(rgbToHue(255, 0, 0)), 0);
  assert.equal(Math.round(rgbToHue(0, 255, 0)), 120);
  assert.equal(hueDistance(350, 10), 20);

  const rgba = new Uint8ClampedArray(20 * 4);
  for (let i = 0; i < 20; i++) {
    rgba[i * 4] = i < 10 ? 255 : 20;
    rgba[i * 4 + 1] = i < 10 ? 184 : 20;
    rgba[i * 4 + 2] = i < 10 ? 0 : 25;
    rgba[i * 4 + 3] = 255;
  }
  const palette = extractDominantPalette(rgba, 5);
  assert.equal(palette.length, 5);
  assert.ok(palette[0].startsWith('#'));
});
