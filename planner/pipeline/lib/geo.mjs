// Small planar geometry helpers. New York is small enough that an
// equirectangular projection around a fixed latitude is accurate to well
// under 1% for the distances and areas used here.
const LAT0 = 40.7;
const M_PER_DEG_LAT = 111_320;
const M_PER_DEG_LON = M_PER_DEG_LAT * Math.cos((LAT0 * Math.PI) / 180);

export const toMeters = ([lon, lat]) => [lon * M_PER_DEG_LON, lat * M_PER_DEG_LAT];

/** Normalise a GeoJSON Polygon or MultiPolygon to a list of polygons (each a list of rings). */
export function polygonsOf(geometry) {
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  throw new Error(`Unsupported geometry type ${geometry.type}`);
}

export function bboxOf(polygons) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const poly of polygons) for (const [x, y] of poly[0]) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** True when the point is inside any polygon (outer ring minus holes). */
export function pointInPolygons(x, y, polygons) {
  for (const poly of polygons) {
    if (!inRing(x, y, poly[0])) continue;
    let inHole = false;
    for (let h = 1; h < poly.length; h += 1) if (inRing(x, y, poly[h])) { inHole = true; break; }
    if (!inHole) return true;
  }
  return false;
}

function signedRingArea(ring) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return a / 2;
}

/** Area in square kilometres of lon/lat polygons. */
export function areaKm2(polygons) {
  let m2 = 0;
  for (const poly of polygons) {
    poly.forEach((ring, i) => {
      const a = Math.abs(signedRingArea(ring.map(toMeters)));
      m2 += i === 0 ? a : -a;
    });
  }
  return m2 / 1e6;
}

/** Area-weighted centroid of the outer rings, as [lon, lat]. */
export function centroid(polygons) {
  let cx = 0, cy = 0, total = 0;
  for (const poly of polygons) {
    const ring = poly[0];
    let a = 0, x = 0, y = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      a += f; x += (ring[j][0] + ring[i][0]) * f; y += (ring[j][1] + ring[i][1]) * f;
    }
    if (a === 0) continue;
    const w = Math.abs(a / 2);
    cx += (x / (3 * a)) * w; cy += (y / (3 * a)) * w; total += w;
  }
  return [cx / total, cy / total];
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Distance in metres from a lon/lat point to polygons; 0 when inside. */
export function distanceToPolygonsM(lon, lat, polygons) {
  if (pointInPolygons(lon, lat, polygons)) return 0;
  const [px, py] = toMeters([lon, lat]);
  let best = Infinity;
  for (const poly of polygons) for (const ring of poly) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [ax, ay] = toMeters(ring[j]);
      const [bx, by] = toMeters(ring[i]);
      const d = distToSegment(px, py, ax, ay, bx, by);
      if (d < best) best = d;
    }
  }
  return best;
}

/** Douglas-Peucker simplification of one ring; tolerance in metres. */
export function simplifyRing(ring, toleranceM) {
  if (ring.length <= 4) return ring;
  const pts = ring.map(toMeters);
  const keep = new Uint8Array(ring.length);
  keep[0] = 1; keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = 0, idx = -1;
    for (let i = a + 1; i < b; i += 1) {
      const d = distToSegment(pts[i][0], pts[i][1], pts[a][0], pts[a][1], pts[b][0], pts[b][1]);
      if (d > worst) { worst = d; idx = i; }
    }
    if (idx !== -1 && worst > toleranceM) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  const out = ring.filter((_, i) => keep[i]);
  return out.length >= 4 ? out : ring;
}

/**
 * Simplify polygons for drawing. Rings that collapse below minAreaM2 are
 * dropped (tiny islands), but the largest ring is always kept.
 */
export function simplifyPolygons(polygons, toleranceM, minAreaM2 = 0) {
  const sized = polygons.map((poly) => ({ poly, area: Math.abs(signedRingArea(poly[0].map(toMeters))) }));
  const largest = Math.max(...sized.map((s) => s.area));
  return sized
    .filter((s) => s.area >= minAreaM2 || s.area === largest)
    .map((s) => s.poly.filter((ring, i) => i === 0 || Math.abs(signedRingArea(ring.map(toMeters))) >= minAreaM2)
      .map((ring) => simplifyRing(ring, toleranceM)));
}

/** Index polygons so a point lookup only tests polygons whose bounding box contains it. */
export function buildLocator(items) {
  const boxed = items.map((it) => ({ ...it, bbox: bboxOf(it.polygons) }));
  const memo = new Map();
  return function locate(lon, lat) {
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
    const key = `${lon},${lat}`;
    if (memo.has(key)) return memo.get(key);
    let found = null;
    for (const it of boxed) {
      const b = it.bbox;
      if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
      if (pointInPolygons(lon, lat, it.polygons)) { found = it.id; break; }
    }
    memo.set(key, found);
    return found;
  };
}
