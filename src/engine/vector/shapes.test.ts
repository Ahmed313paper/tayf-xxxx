import test from 'node:test';
import assert from 'node:assert/strict';
import { Layer } from '../../types/tayf';
import {
  createDefaultVectorData,
  recomputeTightBezierBounds,
  scaleSvgPathData,
  scaleVectorDataForSize,
} from './shapes';

test('scaleSvgPathData proportionally scales polygon and arc coordinates', () => {
  const scaledPoly = scaleSvgPathData('M 0 0 L 100 0 L 100 50 Z', 2, 0.5);
  assert.equal(scaledPoly, 'M 0 0 L 200 0 L 200 25 Z');

  const scaledArc = scaleSvgPathData('M 300 0 A 300 300 0 1 1 299.9 0 Z', 0.5, 0.25);
  assert.equal(scaledArc, 'M 150 0 A 150 75 0 1 1 149.95 0 Z');
});

test('scaleVectorDataForSize updates parametric polygon path and nodes to match resized box', () => {
  const vec = createDefaultVectorData('polygon', 200, 200);
  const resized = scaleVectorDataForSize(vec, 400, 100, 200, 200);

  assert.ok(resized.pathData.includes('M 200.0 0.0'));
  assert.ok(resized.pathData.includes('100.0'));
  assert.equal(resized.nodes?.length, vec.nodes?.length);
  assert.equal(Math.round(resized.nodes![0].x), 200);
  assert.equal(Math.round(resized.nodes![0].y), 0);
});

test('scaleVectorDataForSize scales custom pen path nodes and pathData', () => {
  const vec = {
    ...createDefaultVectorData('path', 100, 100),
    shapeKind: 'path' as const,
    nodes: [
      { id: 'a', x: 0, y: 0, inX: 0, inY: 0, outX: 20, outY: 0, smooth: false },
      { id: 'b', x: 100, y: 100, inX: 80, inY: 100, outX: 100, outY: 100, smooth: false },
    ],
    pathData: 'M 0 0 C 20 0, 80 100, 100 100',
    closed: false,
  };
  const resized = scaleVectorDataForSize(vec, 250, 50, 100, 100);
  assert.equal(resized.nodes![1].x, 250);
  assert.equal(resized.nodes![1].y, 50);
  assert.ok(resized.pathData.includes('250.0 50.0'));
});

test('recomputeTightBezierBounds tightens bounding box and shifts nodes back to 0..width/height', () => {
  const layer: Layer = {
    id: 'l1',
    name: 'Path',
    type: 'vector',
    x: 100,
    y: 100,
    width: 200,
    height: 200,
    rotation: 0,
    opacity: 100,
    visible: true,
    locked: false,
    blendMode: 'normal',
    vector: {
      ...createDefaultVectorData('path', 200, 200),
      shapeKind: 'path',
      closed: true,
      nodes: [
        { id: 'n0', x: 50, y: 40, inX: 50, inY: 40, outX: 50, outY: 40, smooth: false },
        { id: 'n1', x: 250, y: 40, inX: 250, inY: 40, outX: 250, outY: 40, smooth: false },
        { id: 'n2', x: 250, y: 180, inX: 250, inY: 180, outX: 250, outY: 180, smooth: false },
      ],
    },
  };

  const patch = recomputeTightBezierBounds(layer);
  assert.ok(patch);
  assert.equal(patch.x, 150);
  assert.equal(patch.y, 140);
  assert.equal(patch.width, 200);
  assert.equal(patch.height, 140);
  assert.equal(patch.vector?.nodes?.[0].x, 0);
  assert.equal(patch.vector?.nodes?.[0].y, 0);
  assert.equal(patch.vector?.nodes?.[1].x, 200);
  assert.equal(patch.vector?.nodes?.[2].y, 140);
});
