import test from 'node:test';
import assert from 'node:assert/strict';
import {
  capDimensionsToMaxEdge,
  computeCenteredCropForAspect,
  computeCropOutputDimensions,
  flipCropRect,
  getOrientedDimensions,
  resizeCropRectByHandle,
  rotateCropRect,
} from './imageCropMath';

test('capDimensionsToMaxEdge preserves exact aspect ratio while capping longest edge at 2048px', () => {
  assert.deepEqual(capDimensionsToMaxEdge(4000, 3000, 2048), { width: 2048, height: 1536 });
  assert.deepEqual(capDimensionsToMaxEdge(3000, 4000, 2048), { width: 1536, height: 2048 });
  assert.deepEqual(capDimensionsToMaxEdge(1920, 1080, 2048), { width: 1920, height: 1080 });
});

test('getOrientedDimensions swaps width and height on 90/270 degree rotations', () => {
  assert.deepEqual(getOrientedDimensions(1600, 900, 0), { width: 1600, height: 900 });
  assert.deepEqual(getOrientedDimensions(1600, 900, 90), { width: 900, height: 1600 });
  assert.deepEqual(getOrientedDimensions(1600, 900, 180), { width: 1600, height: 900 });
  assert.deepEqual(getOrientedDimensions(1600, 900, 270), { width: 900, height: 1600 });
});

test('computeCenteredCropForAspect computes exact centered 1:1 crop on 16:9 landscape photo', () => {
  const rect = computeCenteredCropForAspect(1600, 900, 1);
  assert.equal(rect.h, 1);
  assert.ok(Math.abs(rect.w - 900 / 1600) < 1e-6);
  const out = computeCropOutputDimensions(rect, 1600, 900, 0);
  assert.equal(out.width, 900);
  assert.equal(out.height, 900);
});

test('rotateCropRect and flipCropRect remap normalized bounds accurately', () => {
  const full = { x: 0, y: 0, w: 1, h: 1 };
  assert.deepEqual(rotateCropRect(full, 90), full);
  assert.deepEqual(rotateCropRect(full, -90), full);

  const sub = { x: 0.1, y: 0.2, w: 0.4, h: 0.5 };
  const rot90 = rotateCropRect(sub, 90);
  assert.ok(Math.abs(rot90.x - 0.3) < 1e-6);
  assert.ok(Math.abs(rot90.y - 0.1) < 1e-6);
  assert.equal(rot90.w, 0.5);
  assert.equal(rot90.h, 0.4);

  const flipped = flipCropRect(sub, 'h');
  assert.ok(Math.abs(flipped.x - 0.5) < 1e-6);
  assert.equal(flipped.y, 0.2);
});

test('resizeCropRectByHandle locks pixel aspect ratio cleanly and clamps inside bounds', () => {
  const start = computeCenteredCropForAspect(1600, 900, 1);
  const resized = resizeCropRectByHandle(start, 'se', -0.1, 0, 1600, 900, 1);
  const pixelW = resized.w * 1600;
  const pixelH = resized.h * 900;
  assert.ok(Math.abs(pixelW - pixelH) < 0.5);
  assert.ok(resized.x >= 0 && resized.y >= 0);
  assert.ok(resized.x + resized.w <= 1 + 1e-6);
  assert.ok(resized.y + resized.h <= 1 + 1e-6);
});
