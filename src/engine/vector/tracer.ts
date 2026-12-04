import { BezierNode } from '../../types/tayf';
import { polygonsToPathAndNodes, traceBinaryGridToPolygons } from './booleanOps';

export interface TraceOptions {
  threshold?: number; // 0..255
  invert?: boolean;
  simplify?: number; // 0.8..4
}

export function traceGrayscalePixelsToVector(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: TraceOptions = {},
): { pathData: string; nodes: BezierNode[]; polygonCount: number } {
  const threshold = options.threshold ?? 140;
  const invert = options.invert ?? false;
  const simplify = options.simplify ?? 1.5;

  const grid = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const a = rgba[i * 4 + 3];
    if (a < 40) {
      grid[i] = 0;
      continue;
    }
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const active = invert ? lum >= threshold : lum <= threshold;
    grid[i] = active ? 1 : 0;
  }

  const polygons = traceBinaryGridToPolygons(grid, width, height, simplify);
  const { pathData, nodes } = polygonsToPathAndNodes(polygons, 1, 1);
  return {
    pathData,
    nodes,
    polygonCount: polygons.length,
  };
}

export async function traceImageDataUrlToVector(
  dataUrl: string,
  targetWidth: number,
  targetHeight: number,
  options: TraceOptions = {},
): Promise<{ pathData: string; nodes: BezierNode[]; polygonCount: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const sampleW = 200;
      const sampleH = Math.max(40, Math.round((img.height / Math.max(1, img.width)) * sampleW));
      const canvas = document.createElement('canvas');
      canvas.width = sampleW;
      canvas.height = sampleH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sampleW, sampleH);
      ctx.drawImage(img, 0, 0, sampleW, sampleH);
      const imageData = ctx.getImageData(0, 0, sampleW, sampleH);

      const traced = traceGrayscalePixelsToVector(imageData.data, sampleW, sampleH, options);
      // Rescale nodes & path to target layer dimensions
      const sx = targetWidth / sampleW;
      const sy = targetHeight / sampleH;
      const scaledNodes: BezierNode[] = traced.nodes.map((n) => ({
        ...n,
        x: Math.round(n.x * sx * 10) / 10,
        y: Math.round(n.y * sy * 10) / 10,
        inX: Math.round(n.inX * sx * 10) / 10,
        inY: Math.round(n.inY * sy * 10) / 10,
        outX: Math.round(n.outX * sx * 10) / 10,
        outY: Math.round(n.outY * sy * 10) / 10,
      }));

      // Re-scale SVG path coordinates
      const rescaledPath = traced.pathData.replace(/([MLC])\s*([-\d.]+)\s+([-\d.]+)/g, (_m, cmd, xStr, yStr) => {
        const nx = (parseFloat(xStr) * sx).toFixed(1);
        const ny = (parseFloat(yStr) * sy).toFixed(1);
        return `${cmd} ${nx} ${ny}`;
      }).replace(/([-\d.]+)\s+([-\d.]+),\s*([-\d.]+)\s+([-\d.]+),\s*([-\d.]+)\s+([-\d.]+)/g, (_m, x1, y1, x2, y2, x3, y3) => {
        return `${(parseFloat(x1) * sx).toFixed(1)} ${(parseFloat(y1) * sy).toFixed(1)}, ${(parseFloat(x2) * sx).toFixed(1)} ${(parseFloat(y2) * sy).toFixed(1)}, ${(parseFloat(x3) * sx).toFixed(1)} ${(parseFloat(y3) * sy).toFixed(1)}`;
      });

      resolve({
        pathData: rescaledPath || traced.pathData,
        nodes: scaledNodes,
        polygonCount: traced.polygonCount,
      });
    };
    img.onerror = () => reject(new Error('Failed to load image for tracing'));
    img.src = dataUrl;
  });
}
