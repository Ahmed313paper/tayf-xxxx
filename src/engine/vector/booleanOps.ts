import { BezierNode, Layer } from '../../types/tayf';
import { generateParametricPath, nodesToSvgPath } from './shapes';

export type BooleanOpType = 'union' | 'subtract' | 'intersect';

export interface Point2D {
  x: number;
  y: number;
}

export function ramerDouglasPeucker(points: Point2D[], epsilon: number): Point2D[] {
  if (points.length < 3) return points;
  let maxDist = 0;
  let index = 0;
  const first = points[0];
  const last = points[points.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const lenSq = dx * dx + dy * dy;

  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    let dist = 0;
    if (lenSq === 0) {
      dist = Math.hypot(p.x - first.x, p.y - first.y);
    } else {
      const t = Math.max(0, Math.min(1, ((p.x - first.x) * dx + (p.y - first.y) * dy) / lenSq));
      const projX = first.x + t * dx;
      const projY = first.y + t * dy;
      dist = Math.hypot(p.x - projX, p.y - projY);
    }
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = ramerDouglasPeucker(points.slice(0, index + 1), epsilon);
    const right = ramerDouglasPeucker(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/**
 * Extracts closed boundary polygons from a binary grid (width x height) using Moore-Neighbor tracing.
 */
export function traceBinaryGridToPolygons(
  grid: Uint8Array,
  w: number,
  h: number,
  simplifyEpsilon = 1.6,
): Point2D[][] {
  const visited = new Uint8Array(w * h);
  const polygons: Point2D[][] = [];
  const dirs = [
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
  ];

  const isFilled = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && grid[y * w + x] === 1;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (grid[idx] === 1 && grid[idx - 1] === 0 && !visited[idx]) {
        const rawLoop: Point2D[] = [];
        let cx = x;
        let cy = y;
        let backtrackDir = 6; // west
        const startX = x;
        const startY = y;
        let safety = 0;

        while (safety++ < w * h * 2) {
          rawLoop.push({ x: cx, y: cy });
          visited[cy * w + cx] = 1;

          let foundNext = false;
          const startSearch = (backtrackDir + 1) % 8;
          for (let i = 0; i < 8; i++) {
            const d = (startSearch + i) % 8;
            const nx = cx + dirs[d][0];
            const ny = cy + dirs[d][1];
            if (isFilled(nx, ny)) {
              backtrackDir = (d + 4) % 8;
              cx = nx;
              cy = ny;
              foundNext = true;
              break;
            }
          }

          if (!foundNext || (cx === startX && cy === startY && rawLoop.length > 3)) {
            break;
          }
        }

        if (rawLoop.length >= 6) {
          const simplified = ramerDouglasPeucker(rawLoop, simplifyEpsilon);
          if (simplified.length >= 3) {
            polygons.push(simplified);
          }
        }
      }
    }
  }

  return polygons;
}

export function polygonsToPathAndNodes(
  polygons: Point2D[][],
  scaleX = 1,
  scaleY = 1,
): { pathData: string; nodes: BezierNode[] } {
  const allPaths: string[] = [];
  let primaryNodes: BezierNode[] = [];

  polygons.forEach((poly, pIdx) => {
    const scaled = poly.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY }));
    const nodes: BezierNode[] = scaled.map((p, idx) => ({
      id: `bn_${pIdx}_${idx}`,
      x: Math.round(p.x * 10) / 10,
      y: Math.round(p.y * 10) / 10,
      inX: Math.round(p.x * 10) / 10,
      inY: Math.round(p.y * 10) / 10,
      outX: Math.round(p.x * 10) / 10,
      outY: Math.round(p.y * 10) / 10,
      smooth: false,
    }));
    if (pIdx === 0) primaryNodes = nodes;
    allPaths.push(nodesToSvgPath(nodes, true));
  });

  return {
    pathData: allPaths.join(' '),
    nodes: primaryNodes,
  };
}

/**
 * Pure algorithmic 2D polygon boolean op over two arbitrary binary raster masks (used in tests and Canvas boolean ops).
 */
export function combineBinaryMasks(
  maskA: Uint8Array,
  maskB: Uint8Array,
  op: BooleanOpType,
): Uint8Array {
  const out = new Uint8Array(maskA.length);
  for (let i = 0; i < maskA.length; i++) {
    const a = maskA[i] === 1;
    const b = maskB[i] === 1;
    if (op === 'union') out[i] = a || b ? 1 : 0;
    else if (op === 'subtract') out[i] = a && !b ? 1 : 0;
    else out[i] = a && b ? 1 : 0;
  }
  return out;
}

/**
 * Browser Canvas-assisted boolean operation on two Vector Layers.
 * Evaluates exact rotated/curved geometry inside a 280x280 supersampled bounding box and extracts crisp simplified SVG paths.
 */
export function executeVectorBooleanOp(
  layerA: Layer,
  layerB: Layer,
  op: BooleanOpType,
): { x: number; y: number; width: number; height: number; pathData: string; nodes: BezierNode[] } | null {
  if (typeof document === 'undefined' || !layerA.vector || !layerB.vector) return null;

  const minX = Math.floor(Math.min(layerA.x, layerB.x));
  const minY = Math.floor(Math.min(layerA.y, layerB.y));
  const maxX = Math.ceil(Math.max(layerA.x + layerA.width, layerB.x + layerB.width));
  const maxY = Math.ceil(Math.max(layerA.y + layerA.height, layerB.y + layerB.height));
  const boxW = Math.max(20, maxX - minX);
  const boxH = Math.max(20, maxY - minY);

  const gridSize = 240;
  const scaleX = gridSize / boxW;
  const scaleY = gridSize / boxH;

  const renderLayerMask = (layer: Layer): Uint8Array => {
    const canvas = document.createElement('canvas');
    canvas.width = gridSize;
    canvas.height = gridSize;
    const ctx = canvas.getContext('2d');
    if (!ctx || !layer.vector) return new Uint8Array(gridSize * gridSize);

    const d =
      layer.vector.pathData ||
      generateParametricPath(layer.vector.shapeKind, layer.width, layer.height, {
        cornerRadius: layer.vector.cornerRadius,
        sides: layer.vector.sides,
        innerRadiusRatio: layer.vector.innerRadiusRatio,
      });

    ctx.save();
    ctx.scale(scaleX, scaleY);
    ctx.translate(layer.x - minX + layer.width / 2, layer.y - minY + layer.height / 2);
    ctx.rotate((layer.rotation * Math.PI) / 180);
    ctx.translate(-layer.width / 2, -layer.height / 2);
    ctx.fillStyle = '#ffffff';
    const path = new Path2D(d);
    ctx.fill(path, layer.vector.shapeKind === 'frame' ? 'evenodd' : 'nonzero');
    ctx.restore();

    const img = ctx.getImageData(0, 0, gridSize, gridSize).data;
    const mask = new Uint8Array(gridSize * gridSize);
    for (let i = 0; i < gridSize * gridSize; i++) {
      mask[i] = img[i * 4 + 3] > 120 ? 1 : 0;
    }
    return mask;
  };

  const maskA = renderLayerMask(layerA);
  const maskB = renderLayerMask(layerB);
  const combined = combineBinaryMasks(maskA, maskB, op);

  // Compute tight bounding box of combined mask
  let bMinX = gridSize;
  let bMinY = gridSize;
  let bMaxX = -1;
  let bMaxY = -1;
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (combined[y * gridSize + x] === 1) {
        if (x < bMinX) bMinX = x;
        if (y < bMinY) bMinY = y;
        if (x > bMaxX) bMaxX = x;
        if (y > bMaxY) bMaxY = y;
      }
    }
  }

  if (bMaxX <= bMinX || bMaxY <= bMinY) return null;

  const polygons = traceBinaryGridToPolygons(combined, gridSize, gridSize, 1.4);
  if (polygons.length === 0) return null;

  // Normalize polygons to tight box
  const localPolygons = polygons.map((poly) =>
    poly.map((p) => ({
      x: ((p.x - bMinX) / scaleX),
      y: ((p.y - bMinY) / scaleY),
    })),
  );

  const { pathData, nodes } = polygonsToPathAndNodes(localPolygons, 1, 1);

  return {
    x: Math.round(minX + bMinX / scaleX),
    y: Math.round(minY + bMinY / scaleY),
    width: Math.max(16, Math.round((bMaxX - bMinX + 1) / scaleX)),
    height: Math.max(16, Math.round((bMaxY - bMinY + 1) / scaleY)),
    pathData,
    nodes,
  };
}
