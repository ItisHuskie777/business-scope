import { describe, expect, it } from 'vitest';
import { parseCsv } from './lib/csv.mjs';
import { areaKm2, buildLocator, centroid, distanceToPolygonsM, pointInPolygons, polygonsOf, simplifyPolygons } from './lib/geo.mjs';
import { addMonths, boroughOfZip, daysInMonth, lastFullMonth, monthRange, slugify, titleCase, RULE_KEYWORDS, ON_PREMISES_LICENCE } from './lib/domain.mjs';

describe('csv', () => {
  it('reads quoted fields, doubled quotes, commas and newlines inside quotes', () => {
    const rows = [...parseCsv('a,b,c\r\n"x, y","he said ""hi""",3\n"line\nbreak",,\nlast,row,here')];
    expect(rows).toEqual([['a', 'b', 'c'], ['x, y', 'he said "hi"', '3'], ['line\nbreak', '', ''], ['last', 'row', 'here']]);
  });
  it('handles an empty file and a trailing newline', () => {
    expect([...parseCsv('')]).toEqual([]);
    expect([...parseCsv('a,b\n1,2\n')]).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('geometry', () => {
  // A square about 1.1 km on a side with a square hole in the middle.
  const square = [[[-74, 40.7], [-73.987, 40.7], [-73.987, 40.71], [-74, 40.71], [-74, 40.7]],
    [[-73.996, 40.703], [-73.991, 40.703], [-73.991, 40.707], [-73.996, 40.707], [-73.996, 40.703]]];
  const polys = polygonsOf({ type: 'Polygon', coordinates: square });

  it('tests points against the outline and its holes', () => {
    expect(pointInPolygons(-73.999, 40.701, polys)).toBe(true);
    expect(pointInPolygons(-73.9935, 40.705, polys)).toBe(false); // in the hole
    expect(pointInPolygons(-73.98, 40.705, polys)).toBe(false);
  });
  it('measures area net of holes', () => {
    const outer = areaKm2([[square[0]]]);
    expect(outer).toBeGreaterThan(1.15); expect(outer).toBeLessThan(1.3);
    expect(areaKm2(polys)).toBeLessThan(outer);
  });
  it('finds the centroid and distances', () => {
    const [x, y] = centroid(polys);
    expect(x).toBeCloseTo(-73.9935, 3); expect(y).toBeCloseTo(40.705, 3);
    expect(distanceToPolygonsM(-73.999, 40.701, polys)).toBe(0);
    const d = distanceToPolygonsM(-73.987, 40.711, polys); // about 111 m north of the top edge
    expect(d).toBeGreaterThan(100); expect(d).toBeLessThan(125);
  });
  it('simplifies without losing the shape or small areas entirely', () => {
    const wiggly = [[[-74, 40.7], [-73.995, 40.70001], [-73.99, 40.7], [-73.99, 40.71], [-74, 40.71], [-74, 40.7]]];
    const out = simplifyPolygons([wiggly], 25);
    expect(out[0][0]).toHaveLength(5);
    expect(simplifyPolygons([wiggly], 25, 1e12)).toHaveLength(1); // the only polygon is always kept
  });
  it('locates points by polygon and remembers repeats', () => {
    const locate = buildLocator([{ id: 'a', polygons: polys }]);
    expect(locate(-73.999, 40.701)).toBe('a');
    expect(locate(-73.999, 40.701)).toBe('a');
    expect(locate(-73.5, 40.7)).toBeNull();
    expect(locate(NaN, 40.7)).toBeNull();
  });
});

describe('domain rules', () => {
  it('does month arithmetic across years', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2025-12', 1)).toBe('2026-01');
    expect(addMonths('2026-09', -23)).toBe('2024-10');
    expect(monthRange('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(daysInMonth('2024-02')).toBe(29);
  });
  it('only counts a month once its last day has been published', () => {
    expect(lastFullMonth('2026-09-30')).toBe('2026-09');
    expect(lastFullMonth('2026-11-24')).toBe('2026-10');
    expect(lastFullMonth('2026-01-15')).toBe('2025-12');
  });
  it('makes stable ids and readable names', () => {
    expect(slugify('Juice, Smoothies, Fruit Salads')).toBe('juice-smoothies-fruit-salads');
    expect(slugify('Coffee/Tea')).toBe('coffee-tea');
    expect(titleCase("JOE'S PIZZA OF THE VILLAGE LLC")).toBe("Joe's Pizza of the Village LLC");
    expect(titleCase('  MCDONALD\'S   NYC ')).toBe("Mcdonald's NYC");
  });
  it('maps ZIP prefixes to boroughs', () => {
    expect(['10002', '10301', '10451', '11201', '11101', '11691'].map(boroughOfZip))
      .toEqual(['Manhattan', 'Staten Island', 'Bronx', 'Brooklyn', 'Queens', 'Queens']);
  });
  it('picks out rules and licences that matter to restaurants', () => {
    expect(RULE_KEYWORDS.test('DCWP NOA Rules Relating to Restaurant Surcharges')).toBe(true);
    expect(RULE_KEYWORDS.test('Rules regarding Sidewalk Shed Designs')).toBe(false);
    expect(ON_PREMISES_LICENCE.test('Food & Beverage Business')).toBe(true);
    expect(ON_PREMISES_LICENCE.test('Grocery Store')).toBe(false);
  });
});
