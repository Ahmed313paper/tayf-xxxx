import test from 'node:test';
import assert from 'node:assert/strict';
import { Layer } from '../types/tayf';
import {
  buildFreehandVectorStroke,
  buildGlobalArtboardCssFilter,
  computeCenteredLayerBox,
  isEmptyAddStateForTab,
  resolveDockTabForLayer,
  resolveToolModeOnLayerSelect,
  resolveToolModeOnTabChange,
} from './studioDock';

function makeLayer(overrides: Partial<Layer>): Layer {
  return {
    id: 'l1',
    name: 'Test',
    type: 'text',
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    opacity: 100,
    visible: true,
    locked: false,
    blendMode: 'normal',
    ...overrides,
  };
}

test('resolveDockTabForLayer maps text, shapes, image, and svg layers accurately', () => {
  assert.equal(resolveDockTabForLayer(null), null);
  assert.equal(resolveDockTabForLayer(makeLayer({ type: 'text' })), 'text');
  assert.equal(resolveDockTabForLayer(makeLayer({ type: 'image' })), 'images');
  assert.equal(
    resolveDockTabForLayer(
      makeLayer({
        type: 'vector',
        vector: {
          shapeKind: 'polygon',
          pathData: 'M 0 0 L 10 10 Z',
          fillType: 'solid',
          fillColor: '#FFB800',
          gradientStops: [],
          gradientAngle: 0,
          strokeColor: '#fff',
          strokeWidth: 0,
          cornerRadius: 0,
          sides: 6,
          innerRadiusRatio: 0.5,
        },
      }),
    ),
    'shapes',
  );
  assert.equal(
    resolveDockTabForLayer(
      makeLayer({
        type: 'vector',
        vector: {
          shapeKind: 'svg',
          pathData: '',
          svgMarkup: '<svg viewBox="0 0 24 24"></svg>',
          fillType: 'none',
          fillColor: '#FFB800',
          gradientStops: [],
          gradientAngle: 0,
          strokeColor: '#fff',
          strokeWidth: 0,
          cornerRadius: 0,
          sides: 4,
          innerRadiusRatio: 0.5,
        },
      }),
    ),
    'images',
  );
});

test('isEmptyAddStateForTab hides tool ribbons until matching layer or drawing mode is active', () => {
  const textLayer = makeLayer({ type: 'text' });
  const shapeLayer = makeLayer({
    type: 'vector',
    vector: {
      shapeKind: 'rect',
      pathData: 'M0 0 H10 V10 H0 Z',
      fillType: 'solid',
      fillColor: '#FFB800',
      gradientStops: [],
      gradientAngle: 0,
      strokeColor: '#fff',
      strokeWidth: 0,
      cornerRadius: 0,
      sides: 4,
      innerRadiusRatio: 0.5,
    },
  });
  const svgLayer = makeLayer({
    type: 'vector',
    vector: { ...shapeLayer.vector!, shapeKind: 'svg' },
  });

  assert.equal(isEmptyAddStateForTab('text', null, 'select'), true);
  assert.equal(isEmptyAddStateForTab('text', shapeLayer, 'select'), true);
  assert.equal(isEmptyAddStateForTab('text', textLayer, 'select'), false);

  assert.equal(isEmptyAddStateForTab('shapes', null, 'select'), true);
  assert.equal(isEmptyAddStateForTab('shapes', null, 'freehand'), false);
  assert.equal(isEmptyAddStateForTab('shapes', null, 'pen'), false);
  assert.equal(isEmptyAddStateForTab('shapes', svgLayer, 'select'), true);
  assert.equal(isEmptyAddStateForTab('shapes', shapeLayer, 'select'), false);

  assert.equal(isEmptyAddStateForTab('images', null, 'select'), true);
  assert.equal(isEmptyAddStateForTab('images', svgLayer, 'select'), false);
  assert.equal(isEmptyAddStateForTab('images', makeLayer({ type: 'image' }), 'select'), false);

  assert.equal(isEmptyAddStateForTab('canvas', null, 'select'), false);
});

test('computeCenteredLayerBox centers layer at exact 50% / 50% of active slide', () => {
  const box = computeCenteredLayerBox(1080, 1080, 0, 380, 160);
  assert.deepEqual(box, { x: 350, y: 460, width: 380, height: 160 });

  const slide2 = computeCenteredLayerBox(1080, 1920, 1, 400, 400);
  assert.deepEqual(slide2, { x: 1420, y: 760, width: 400, height: 400 });
});

test('buildFreehandVectorStroke converts pointer stroke to local cubic Bezier path', () => {
  const res = buildFreehandVectorStroke(
    [
      { x: 100, y: 120 },
      { x: 130, y: 140 },
      { x: 170, y: 135 },
      { x: 210, y: 180 },
    ],
    60,
  );
  assert.ok(res);
  assert.equal(res.x, 100);
  assert.equal(res.y, 120);
  assert.equal(res.width, 110);
  assert.equal(res.height, 60);
  assert.ok(res.nodes.length >= 3);
  assert.ok(res.pathData.startsWith('M 0.0 0.0'));
  assert.ok(!res.pathData.endsWith('Z'));
});

test('buildGlobalArtboardCssFilter formats active canvas adjustments', () => {
  assert.equal(buildGlobalArtboardCssFilter(undefined), undefined);
  assert.equal(
    buildGlobalArtboardCssFilter({ brightness: 0, contrast: 0, saturation: 0, warmth: 0 }),
    undefined,
  );
  assert.equal(
    buildGlobalArtboardCssFilter({ brightness: 15, contrast: -10, saturation: 20, warmth: 10 }),
    'brightness(115%) contrast(90%) saturate(120%) sepia(10%)',
  );
});

test('resolveToolModeOnTabChange and resolveToolModeOnLayerSelect prevent trapped drawing/eraser modes', () => {
  assert.equal(resolveToolModeOnTabChange('freehand', 'shapes'), 'freehand');
  assert.equal(resolveToolModeOnTabChange('freehand', 'text'), 'select');
  assert.equal(resolveToolModeOnTabChange('eraser', 'canvas'), 'select');

  const textLayer = makeLayer({ type: 'text' });
  const imgLayer = makeLayer({ type: 'image' });
  assert.equal(resolveToolModeOnLayerSelect('freehand', textLayer), 'select');
  assert.equal(resolveToolModeOnLayerSelect('eraser', textLayer), 'select');
  assert.equal(resolveToolModeOnLayerSelect('eraser', imgLayer), 'eraser');
  assert.equal(resolveToolModeOnLayerSelect('freehand', imgLayer), 'select');
  assert.equal(resolveToolModeOnLayerSelect('pen', null), 'select');
});
