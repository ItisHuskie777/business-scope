// Map projection for drawing the city as SVG. New York is small, so a flat
// projection scaled by the cosine of its latitude is indistinguishable from a
// proper one at this size.
import type { AreaShape, Ring } from './types';

export interface Projection {
  width: number;
  height: number;
  point: (lon: number, lat: number) => [number, number];
}

export function boundsOf(shapes: AreaShape[]): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of shapes) for (const poly of s.polygons) for (const [x, y] of poly[0] ?? []) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

export function makeProjection(bounds: [number, number, number, number], width: number, padding = 8): Projection {
  const [minX, minY, maxX, maxY] = bounds;
  const k = Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
  const w = (maxX - minX) * k;
  const h = maxY - minY;
  const scale = (width - padding * 2) / w;
  return {
    width,
    height: Math.round(h * scale + padding * 2),
    point: (lon, lat) => [padding + (lon - minX) * k * scale, padding + (maxY - lat) * scale],
  };
}

const ringPath = (ring: Ring, p: Projection): string =>
  ring.map(([lon, lat], i) => { const [x, y] = p.point(lon, lat); return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`; }).join('') + 'Z';

export const shapePath = (shape: AreaShape, p: Projection): string =>
  shape.polygons.map((poly) => poly.map((ring) => ringPath(ring, p)).join('')).join('');
