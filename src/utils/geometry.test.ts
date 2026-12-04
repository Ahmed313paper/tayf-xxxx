import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyArabicKashida,
  clampViewportScale,
  computeArcCharacterPositions,
  computeAspectCrop,
  computeNormalizedSnapRotation,
  computeScreenFloatingBarPosition,
  computeSlideBounds,
  computeSmartSnap,
  snapScalarToGrid,
} from './geometry';

test('computeSmartSnap snaps layer center to artboard center and emits X/Y guides', () => {
  const res = computeSmartSnap(
    { x: 443, y: 444, width: 200, height: 200 },
    [],
    1080,
    1080,
    1,
    10,
  );
  assert.equal(res.x, 440);
  assert.equal(res.y, 440);
  assert.equal(res.guides.length, 2);
});

test('snapScalarToGrid and computeSmartSnap align to gridStep intersections when active', () => {
  assert.equal(snapScalarToGrid(94, 30, 8), 90);
  assert.equal(snapScalarToGrid(105, 30, 8), null);
  const res = computeSmartSnap(
    { x: 95, y: 124, width: 140, height: 140 },
    [],
    1080,
    1080,
    1,
    8,
    30,
  );
  assert.equal(res.x, 90);
  assert.equal(res.y, 120);
});

test('computeSlideBounds returns adjacent artboard coordinates', () => {
  const slide2 = computeSlideBounds(1080, 1350, 2);
  assert.deepEqual(slide2, { x: 2160, y: 0, width: 1080, height: 1350 });
});

test('computeAspectCrop crops landscape image cleanly to 1:1 center', () => {
  const crop = computeAspectCrop(2000, 1000, '1:1');
  assert.equal(crop.w, 0.5);
  assert.equal(crop.x, 0.25);
  assert.equal(crop.h, 1);
});

test('applyArabicKashida inserts tatweel when level > 0', () => {
  const plain = 'طيف';
  const stretched = applyArabicKashida(plain, 2);
  assert.ok(stretched.includes('\u0640'));
  assert.equal(applyArabicKashida(plain, 0), plain);
});

test('computeArcCharacterPositions produces curved offsets for non-zero angle', () => {
  const chars = computeArcCharacterPositions('TAYF', 90, 160);
  assert.equal(chars.length, 4);
  assert.notEqual(chars[0].angleRad, chars[3].angleRad);
});

test('clampViewportScale enforces 1.0 ceiling when canvas is locked', () => {
  assert.equal(clampViewportScale(1.8, true), 1);
  assert.equal(clampViewportScale(0.32, true), 0.32);
  assert.equal(clampViewportScale(2.4, false), 2.4);
});

test('computeScreenFloatingBarPosition positions bar 12px above layer and clamps inside viewport', () => {
  const pos = computeScreenFloatingBarPosition(
    { x: 400, y: 400, width: 280, height: 280, rotation: 0 },
    { x: 0, y: 0, scale: 0.5, rotation: 0 },
    1080,
    1080,
    1000,
    800,
  );
  // Layer top in screen coords: 400 + (400 - 540)*0.5 = 330 -> top = 330 - 12 - 42 = 276
  assert.equal(pos.centerX, 500);
  assert.equal(pos.top, 276);

  // Near top edge should clamp safely to margin (10)
  const clampedTop = computeScreenFloatingBarPosition(
    { x: 0, y: 0, width: 200, height: 200, rotation: 0 },
    { x: 0, y: 0, scale: 1, rotation: 0 },
    1080,
    1080,
    400,
    400,
  );
  assert.equal(clampedTop.top, 10);
  assert.ok(clampedTop.centerX >= 96);
});

test('computeNormalizedSnapRotation normalizes 0..360 and magnetically snaps ±3.5° to cardinals', () => {
  assert.deepEqual(computeNormalizedSnapRotation(0), { angle: 0, displayAngle: 0, snappedCardinal: 0 });
  assert.deepEqual(computeNormalizedSnapRotation(3.4), { angle: 0, displayAngle: 0, snappedCardinal: 0 });
  assert.deepEqual(computeNormalizedSnapRotation(356.6), { angle: 0, displayAngle: 360, snappedCardinal: 360 });
  assert.deepEqual(computeNormalizedSnapRotation(-2.5), { angle: 0, displayAngle: 360, snappedCardinal: 360 });
  assert.deepEqual(computeNormalizedSnapRotation(87), { angle: 90, displayAngle: 90, snappedCardinal: 90 });
  assert.deepEqual(computeNormalizedSnapRotation(183.1), { angle: 180, displayAngle: 180, snappedCardinal: 180 });
  assert.deepEqual(computeNormalizedSnapRotation(266.8), { angle: 270, displayAngle: 270, snappedCardinal: 270 });
  assert.deepEqual(computeNormalizedSnapRotation(42.4), { angle: 42, displayAngle: 42, snappedCardinal: null });
});

