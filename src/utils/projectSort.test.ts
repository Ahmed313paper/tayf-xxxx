import test from 'node:test';
import assert from 'node:assert/strict';
import { TayfProject } from '../types/tayf';
import { normalizeThemeMode, sortProjects } from './projectSort';

const makeProj = (id: string, name: string, updatedAt: number, width: number, height: number, layersCount = 0): TayfProject => ({
  id,
  name,
  createdAt: updatedAt - 100,
  updatedAt,
  width,
  height,
  slideCount: 1,
  activeSlideIndex: 0,
  background: { type: 'solid', color: '#000000' },
  layers: Array.from({ length: layersCount }, (_, i) => ({
    id: `l_${i}`,
    name: `L${i}`,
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
  })),
});

test('normalizeThemeMode migrates legacy oled and studio modes to dark', () => {
  assert.equal(normalizeThemeMode('oled'), 'dark');
  assert.equal(normalizeThemeMode('studio'), 'dark');
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode(undefined), 'dark');
});

test('sortProjects orders by newest, name, and canvas size in asc and desc order', () => {
  const p1 = makeProj('1', 'Beta', 1000, 1080, 1080, 1);
  const p2 = makeProj('2', 'Alpha', 3000, 1080, 1920, 3);
  const p3 = makeProj('3', 'Gamma', 2000, 500, 500, 0);

  const byNewestDesc = sortProjects([p1, p2, p3], { field: 'newest', order: 'desc' });
  assert.deepEqual(byNewestDesc.map((p) => p.id), ['2', '3', '1']);

  const byNameAsc = sortProjects([p1, p2, p3], { field: 'name', order: 'asc' });
  assert.deepEqual(byNameAsc.map((p) => p.id), ['2', '1', '3']);

  const bySizeDesc = sortProjects([p1, p2, p3], { field: 'size', order: 'desc' });
  assert.deepEqual(bySizeDesc.map((p) => p.id), ['2', '1', '3']);

  const bySizeAsc = sortProjects([p1, p2, p3], { field: 'size', order: 'asc' });
  assert.deepEqual(bySizeAsc.map((p) => p.id), ['3', '1', '2']);
});
