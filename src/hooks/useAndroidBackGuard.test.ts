import test from 'node:test';
import assert from 'node:assert/strict';
import { BACK_EXIT_WINDOW_MS, evaluateBackAction } from './useAndroidBackGuard';

test('evaluateBackAction prioritizes closing open overlays before exiting canvas or app', () => {
  assert.equal(
    evaluateBackAction({
      hasActiveOverlay: true,
      isInCanvas: true,
      now: 5000,
      lastBackTimestamp: 4900,
    }),
    'close-overlay',
  );

  assert.equal(
    evaluateBackAction({
      hasActiveOverlay: true,
      isInCanvas: false,
      now: 5000,
      lastBackTimestamp: 0,
    }),
    'close-overlay',
  );
});

test('evaluateBackAction exits active canvas to home when no overlay is open', () => {
  assert.equal(
    evaluateBackAction({
      hasActiveOverlay: false,
      isInCanvas: true,
      now: 5000,
      lastBackTimestamp: 4900,
    }),
    'exit-canvas',
  );
});

test('evaluateBackAction requires double back swipe within 2.2s on root screen', () => {
  assert.equal(
    evaluateBackAction({
      hasActiveOverlay: false,
      isInCanvas: false,
      now: 1000,
      lastBackTimestamp: 0,
    }),
    'show-exit-toast',
  );

  assert.equal(
    evaluateBackAction({
      hasActiveOverlay: false,
      isInCanvas: false,
      now: 1000 + BACK_EXIT_WINDOW_MS - 1,
      lastBackTimestamp: 1000,
    }),
    'allow-exit',
  );

  assert.equal(
    evaluateBackAction({
      hasActiveOverlay: false,
      isInCanvas: false,
      now: 1000 + BACK_EXIT_WINDOW_MS,
      lastBackTimestamp: 1000,
    }),
    'show-exit-toast',
  );
});
