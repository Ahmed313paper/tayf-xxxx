import test from 'node:test';
import assert from 'node:assert/strict';
import {
  combineBinaryMasks,
  ramerDouglasPeucker,
  traceBinaryGridToPolygons,
} from './booleanOps';
import {
  generateParametricPath,
  nodesToSvgPath,
  sanitizeAndParseSvg,
  shapeToBezierNodes,
} from './shapes';
import { traceGrayscalePixelsToVector } from './tracer';

test('generateParametricPath builds closed SVG paths for all shape kinds', () => {
  for (const kind of ['rect', 'circle', 'polygon', 'star', 'arrow', 'callout', 'frame'] as const) {
    const d = generateParametricPath(kind, 200, 200, { cornerRadius: 20, sides: 6 });
    assert.ok(d.startsWith('M '));
    assert.ok(d.endsWith('Z'));
  }
});

test('shapeToBezierNodes and nodesToSvgPath round-trip cubic Bezier curves', () => {
  const nodes = shapeToBezierNodes('circle', 200, 200);
  assert.equal(nodes.length, 4);
  const path = nodesToSvgPath(nodes, true);
  assert.ok(path.includes('C '));
  assert.ok(path.endsWith('Z'));
});

test('sanitizeAndParseSvg strips script tags and reads viewBox', () => {
  const parsed = sanitizeAndParseSvg(
    `<svg viewBox="0 0 120 80" onload="alert(1)"><script>evil()</script><rect width="120" height="80"/></svg>`,
  );
  assert.equal(parsed.viewBox.w, 120);
  assert.equal(parsed.viewBox.h, 80);
  assert.equal(parsed.svgMarkup.includes('<script'), false);
  assert.equal(parsed.svgMarkup.includes('onload'), false);
});

test('combineBinaryMasks computes union, subtract, and intersect accurately', () => {
  const a = new Uint8Array([1, 1, 0, 0]);
  const b = new Uint8Array([0, 1, 1, 0]);
  assert.deepEqual(Array.from(combineBinaryMasks(a, b, 'union')), [1, 1, 1, 0]);
  assert.deepEqual(Array.from(combineBinaryMasks(a, b, 'subtract')), [1, 0, 0, 0]);
  assert.deepEqual(Array.from(combineBinaryMasks(a, b, 'intersect')), [0, 1, 0, 0]);
});

test('traceGrayscalePixelsToVector traces a dark square into a simplified vector polygon', () => {
  const w = 24;
  const h = 24;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const inside = x >= 6 && x <= 17 && y >= 6 && y <= 17;
      const val = inside ? 10 : 250;
      rgba[idx] = val;
      rgba[idx + 1] = val;
      rgba[idx + 2] = val;
      rgba[idx + 3] = 255;
    }
  }
  const traced = traceGrayscalePixelsToVector(rgba, w, h, { threshold: 120, simplify: 1.2 });
  assert.ok(traced.polygonCount >= 1);
  assert.ok(traced.pathData.startsWith('M '));

  const grid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = rgba[i * 4] < 120 ? 1 : 0;
  const polys = traceBinaryGridToPolygons(grid, w, h, 1.2);
  assert.ok(polys.length >= 1);

  const simplified = ramerDouglasPeucker(
    [{ x: 0, y: 0 }, { x: 5, y: 0.1 }, { x: 10, y: 0 }],
    1,
  );
  assert.equal(simplified.length, 2);
});
