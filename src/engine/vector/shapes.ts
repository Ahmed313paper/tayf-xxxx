import { BezierNode, Layer, VectorData, VectorShapeKind } from '../../types/tayf';

export function nodesToSvgPath(nodes: BezierNode[], closed = true): string {
  if (!nodes || nodes.length === 0) return '';
  if (nodes.length === 1) {
    return `M ${nodes[0].x.toFixed(1)} ${nodes[0].y.toFixed(1)}`;
  }
  const parts: string[] = [`M ${nodes[0].x.toFixed(1)} ${nodes[0].y.toFixed(1)}`];
  for (let i = 1; i < nodes.length; i++) {
    const prev = nodes[i - 1];
    const curr = nodes[i];
    parts.push(
      `C ${prev.outX.toFixed(1)} ${prev.outY.toFixed(1)}, ${curr.inX.toFixed(1)} ${curr.inY.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`,
    );
  }
  if (closed) {
    const last = nodes[nodes.length - 1];
    const first = nodes[0];
    parts.push(
      `C ${last.outX.toFixed(1)} ${last.outY.toFixed(1)}, ${first.inX.toFixed(1)} ${first.inY.toFixed(1)}, ${first.x.toFixed(1)} ${first.y.toFixed(1)} Z`,
    );
  }
  return parts.join(' ');
}

export function generateParametricPath(
  kind: VectorShapeKind,
  width: number,
  height: number,
  options: { cornerRadius?: number; sides?: number; innerRadiusRatio?: number } = {},
): string {
  const w = Math.max(10, width);
  const h = Math.max(10, height);
  const cx = w / 2;
  const cy = h / 2;

  switch (kind) {
    case 'rect': {
      const r = Math.min(options.cornerRadius ?? 0, w / 2, h / 2);
      if (r <= 0.5) {
        return `M 0 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z`;
      }
      return [
        `M ${r} 0`,
        `L ${w - r} 0`,
        `Q ${w} 0 ${w} ${r}`,
        `L ${w} ${h - r}`,
        `Q ${w} ${h} ${w - r} ${h}`,
        `L ${r} ${h}`,
        `Q 0 ${h} 0 ${h - r}`,
        `L 0 ${r}`,
        `Q 0 0 ${r} 0 Z`,
      ].join(' ');
    }
    case 'circle': {
      const rx = w / 2;
      const ry = h / 2;
      const kx = rx * 0.5522847498;
      const ky = ry * 0.5522847498;
      return [
        `M ${cx} 0`,
        `C ${cx + kx} 0, ${w} ${cy - ky}, ${w} ${cy}`,
        `C ${w} ${cy + ky}, ${cx + kx} ${h}, ${cx} ${h}`,
        `C ${cx - kx} ${h}, 0 ${cy + ky}, 0 ${cy}`,
        `C 0 ${cy - ky}, ${cx - kx} 0, ${cx} 0 Z`,
      ].join(' ');
    }
    case 'polygon': {
      const sides = Math.max(3, Math.min(24, options.sides ?? 6));
      const rx = w / 2;
      const ry = h / 2;
      const pts: string[] = [];
      for (let i = 0; i < sides; i++) {
        const angle = (i * 2 * Math.PI) / sides - Math.PI / 2;
        const x = cx + Math.cos(angle) * rx;
        const y = cy + Math.sin(angle) * ry;
        pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
      }
      pts.push('Z');
      return pts.join(' ');
    }
    case 'star': {
      const points = Math.max(3, Math.min(24, options.sides ?? 5));
      const innerRatio = Math.max(0.15, Math.min(0.9, options.innerRadiusRatio ?? 0.45));
      const rx = w / 2;
      const ry = h / 2;
      const pts: string[] = [];
      for (let i = 0; i < points * 2; i++) {
        const angle = (i * Math.PI) / points - Math.PI / 2;
        const factor = i % 2 === 0 ? 1 : innerRatio;
        const x = cx + Math.cos(angle) * rx * factor;
        const y = cy + Math.sin(angle) * ry * factor;
        pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
      }
      pts.push('Z');
      return pts.join(' ');
    }
    case 'arrow': {
      const shaftTop = h * 0.28;
      const shaftBottom = h * 0.72;
      const headX = w * 0.58;
      return [
        `M 0 ${shaftTop}`,
        `L ${headX} ${shaftTop}`,
        `L ${headX} 0`,
        `L ${w} ${cy}`,
        `L ${headX} ${h}`,
        `L ${headX} ${shaftBottom}`,
        `L 0 ${shaftBottom} Z`,
      ].join(' ');
    }
    case 'callout': {
      const r = Math.min(options.cornerRadius ?? 24, w * 0.2, h * 0.2);
      const bodyH = h * 0.78;
      return [
        `M ${r} 0`,
        `L ${w - r} 0`,
        `Q ${w} 0 ${w} ${r}`,
        `L ${w} ${bodyH - r}`,
        `Q ${w} ${bodyH} ${w - r} ${bodyH}`,
        `L ${w * 0.42} ${bodyH}`,
        `L ${w * 0.22} ${h}`,
        `L ${w * 0.25} ${bodyH}`,
        `L ${r} ${bodyH}`,
        `Q 0 ${bodyH} 0 ${bodyH - r}`,
        `L 0 ${r}`,
        `Q 0 0 ${r} 0 Z`,
      ].join(' ');
    }
    case 'frame': {
      const t = Math.max(8, Math.min(w, h) * 0.14);
      return [
        `M 0 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z`,
        `M ${t} ${t} L ${t} ${h - t} L ${w - t} ${h - t} L ${w - t} ${t} Z`,
      ].join(' ');
    }
    default:
      return `M 0 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z`;
  }
}

export function shapeToBezierNodes(
  kind: VectorShapeKind,
  width: number,
  height: number,
  options: { sides?: number; innerRadiusRatio?: number } = {},
): BezierNode[] {
  const w = Math.max(10, width);
  const h = Math.max(10, height);
  const cx = w / 2;
  const cy = h / 2;

  const makeCorner = (id: string, x: number, y: number): BezierNode => ({
    id,
    x,
    y,
    inX: x,
    inY: y,
    outX: x,
    outY: y,
    smooth: false,
  });

  if (kind === 'circle') {
    const rx = w / 2;
    const ry = h / 2;
    const kx = rx * 0.5523;
    const ky = ry * 0.5523;
    return [
      { id: 'n0', x: cx, y: 0, inX: cx - kx, inY: 0, outX: cx + kx, outY: 0, smooth: true },
      { id: 'n1', x: w, y: cy, inX: w, inY: cy - ky, outX: w, outY: cy + ky, smooth: true },
      { id: 'n2', x: cx, y: h, inX: cx + kx, inY: h, outX: cx - kx, outY: h, smooth: true },
      { id: 'n3', x: 0, y: cy, inX: 0, inY: cy + ky, outX: 0, outY: cy - ky, smooth: true },
    ];
  }

  if (kind === 'polygon' || kind === 'star') {
    const isStar = kind === 'star';
    const count = isStar ? (options.sides ?? 5) * 2 : options.sides ?? 6;
    const inner = options.innerRadiusRatio ?? 0.45;
    const nodes: BezierNode[] = [];
    for (let i = 0; i < count; i++) {
      const angle = (i * 2 * Math.PI) / count - Math.PI / 2;
      const factor = isStar && i % 2 === 1 ? inner : 1;
      nodes.push(
        makeCorner(
          `n${i}`,
          cx + Math.cos(angle) * (w / 2) * factor,
          cy + Math.sin(angle) * (h / 2) * factor,
        ),
      );
    }
    return nodes;
  }

  return [
    makeCorner('n0', 0, 0),
    makeCorner('n1', w, 0),
    makeCorner('n2', w, h),
    makeCorner('n3', 0, h),
  ];
}

export function sanitizeAndParseSvg(svgText: string): {
  svgMarkup: string;
  viewBox: { w: number; h: number };
} {
  // Remove scripts, foreignObject, and inline event handlers safely
  const cleaned = svgText
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '');

  let w = 240;
  let h = 240;

  const vbMatch = cleaned.match(/viewBox\s*=\s*["']\s*([-\d.]+)[,\s]+([-\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*["']/i);
  if (vbMatch) {
    w = Math.max(16, parseFloat(vbMatch[3]) || 240);
    h = Math.max(16, parseFloat(vbMatch[4]) || 240);
  } else {
    const wMatch = cleaned.match(/\bwidth\s*=\s*["']([\d.]+)/i);
    const hMatch = cleaned.match(/\bheight\s*=\s*["']([\d.]+)/i);
    if (wMatch) w = Math.max(16, parseFloat(wMatch[1]) || 240);
    if (hMatch) h = Math.max(16, parseFloat(hMatch[1]) || 240);
  }

  return { svgMarkup: cleaned, viewBox: { w, h } };
}

export function recolorSvgMarkup(svgMarkup: string, color: string): string {
  if (!svgMarkup || !color) return svgMarkup;
  let updated = svgMarkup
    .replace(/\bfill\s*=\s*(["'])(?!none\b)[^"']*\1/gi, `fill="${color}"`)
    .replace(/\bstroke\s*=\s*(["'])(?!none\b)[^"']*\1/gi, `stroke="${color}"`);
  updated = updated.replace(/<svg\b([^>]*)>/i, (_match, attrs: string) => {
    const cleanedAttrs = attrs.replace(/\s*\bfill\s*=\s*(["'])[^"']*\1/gi, '');
    return `<svg${cleanedAttrs} fill="${color}">`;
  });
  return updated;
}

export function createDefaultVectorData(
  kind: VectorShapeKind,
  width = 320,
  height = 320,
): VectorData {
  const pathData = generateParametricPath(kind, width, height, {
    cornerRadius: kind === 'rect' ? 24 : 0,
    sides: kind === 'star' ? 5 : 6,
    innerRadiusRatio: 0.45,
  });
  return {
    shapeKind: kind,
    pathData,
    nodes: shapeToBezierNodes(kind, width, height, { sides: kind === 'star' ? 5 : 6 }),
    closed: true,
    fillType: 'solid',
    fillColor: '#FFB800',
    gradientStops: [
      { offset: 0, color: '#FFB800' },
      { offset: 100, color: '#FF6B00' },
    ],
    gradientAngle: 135,
    strokeColor: '#FFFFFF',
    strokeWidth: 0,
    cornerRadius: kind === 'rect' ? 24 : 0,
    sides: kind === 'star' ? 5 : 6,
    innerRadiusRatio: 0.45,
  };
}

export function scaleSvgPathData(pathData: string, sx: number, sy: number): string {
  if (!pathData) return '';
  const tokens = pathData.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return pathData;

  const out: string[] = [];
  let cmd = '';
  let argIdx = 0;

  for (const tok of tokens) {
    if (/^[a-zA-Z]$/.test(tok)) {
      cmd = tok;
      argIdx = 0;
      out.push(tok);
      continue;
    }

    const val = parseFloat(tok);
    if (Number.isNaN(val)) {
      out.push(tok);
      continue;
    }

    const upper = cmd.toUpperCase();
    let scaled = val;
    if (upper === 'H') {
      scaled = val * sx;
    } else if (upper === 'V') {
      scaled = val * sy;
    } else if (upper === 'A') {
      const mod = argIdx % 7;
      if (mod === 0 || mod === 5) scaled = val * sx;
      else if (mod === 1 || mod === 6) scaled = val * sy;
      else scaled = val; // x-axis-rotation, large-arc-flag, sweep-flag
    } else {
      scaled = argIdx % 2 === 0 ? val * sx : val * sy;
    }

    out.push(Number.isInteger(scaled) ? String(scaled) : scaled.toFixed(2).replace(/\.?0+$/, ''));
    argIdx += 1;
  }

  return out.join(' ');
}

export function scaleVectorDataForSize(
  vector: VectorData,
  newWidth: number,
  newHeight: number,
  oldWidth: number,
  oldHeight: number,
): VectorData {
  const sx = newWidth / Math.max(1, oldWidth);
  const sy = newHeight / Math.max(1, oldHeight);

  const scaledNodes = vector.nodes?.map((n) => ({
    ...n,
    x: n.x * sx,
    y: n.y * sy,
    inX: n.inX * sx,
    inY: n.inY * sy,
    outX: n.outX * sx,
    outY: n.outY * sy,
  }));

  let nextPathData = vector.pathData;
  if (vector.shapeKind !== 'path' && vector.shapeKind !== 'svg') {
    nextPathData = generateParametricPath(vector.shapeKind, newWidth, newHeight, {
      cornerRadius: vector.cornerRadius,
      sides: vector.sides,
      innerRadiusRatio: vector.innerRadiusRatio,
    });
  } else if (vector.shapeKind === 'path') {
    nextPathData =
      scaledNodes && scaledNodes.length > 0
        ? nodesToSvgPath(scaledNodes, vector.closed ?? true)
        : scaleSvgPathData(vector.pathData, sx, sy);
  }

  return {
    ...vector,
    nodes: scaledNodes,
    pathData: nextPathData,
  };
}

function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * mt * p0 + 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t * p3;
}

export function recomputeTightBezierBounds(layer: Layer): Partial<Layer> | null {
  const v = layer.vector;
  const nodes = v?.nodes;
  if (!v || !nodes || nodes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const expand = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const n of nodes) {
    expand(n.x, n.y);
  }

  const closed = v.closed ?? true;
  const segCount = closed ? nodes.length : Math.max(0, nodes.length - 1);
  for (let i = 0; i < segCount; i++) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    for (let s = 1; s < 24; s++) {
      const t = s / 24;
      expand(
        cubicAt(a.x, a.outX, b.inX, b.x, t),
        cubicAt(a.y, a.outY, b.inY, b.y, t),
      );
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  const newWidth = Math.max(16, Math.round(maxX - minX));
  const newHeight = Math.max(16, Math.round(maxY - minY));

  const round2 = (v: number) => Math.round(v * 100) / 100;
  const shiftedNodes: BezierNode[] = nodes.map((n) => ({
    ...n,
    x: round2(n.x - minX),
    y: round2(n.y - minY),
    inX: round2(n.inX - minX),
    inY: round2(n.inY - minY),
    outX: round2(n.outX - minX),
    outY: round2(n.outY - minY),
  }));

  const rad = (layer.rotation * Math.PI) / 180;
  const dCx = (minX + maxX) / 2 - layer.width / 2;
  const dCy = (minY + maxY) / 2 - layer.height / 2;
  const oldCx = layer.x + layer.width / 2;
  const oldCy = layer.y + layer.height / 2;
  const newCx = oldCx + dCx * Math.cos(rad) - dCy * Math.sin(rad);
  const newCy = oldCy + dCx * Math.sin(rad) + dCy * Math.cos(rad);

  return {
    x: Math.round(newCx - newWidth / 2),
    y: Math.round(newCy - newHeight / 2),
    width: newWidth,
    height: newHeight,
    vector: {
      ...v,
      shapeKind: 'path',
      nodes: shiftedNodes,
      pathData: nodesToSvgPath(shiftedNodes, closed),
    },
  };
}
