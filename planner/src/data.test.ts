// Contract test for the committed data snapshot: the app assumes all of this.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import type { Area, AreaDetail, AreaShape, Meta, Rule } from './lib/types';
import { BOROUGHS } from './lib/types';
import { FEATURED } from './lib/cuisines';

const read = <T,>(name: string): T => JSON.parse(readFileSync(`public/data/${name}`, 'utf8')) as T;
const meta = read<Meta>('meta.json');
const areas = read<Area[]>('areas.json');
const shapes = read<AreaShape[]>('geo.json');
const rules = read<Rule[]>('rules.json');

describe('data snapshot', () => {
  it('has one outline and one detail file per area', () => {
    expect(new Set(shapes.map((s) => s.id))).toEqual(new Set(areas.map((a) => a.id)));
    for (const a of areas) expect(existsSync(`public/data/area/${a.id}.json`), a.id).toBe(true);
  });

  it('has sane values in every area', () => {
    for (const a of areas) {
      expect(a.id).toMatch(/^\d{5}$/);
      expect(BOROUGHS).toContain(a.boro);
      expect(a.pop).toBeGreaterThan(0);
      expect(a.km2).toBeGreaterThan(0);
      expect(a.center[0]).toBeGreaterThan(-74.3); expect(a.center[0]).toBeLessThan(-73.6);
      expect(a.center[1]).toBeGreaterThan(40.4); expect(a.center[1]).toBeLessThan(41.0);
      expect(a.vacant).toBeLessThanOrEqual(a.storefronts);
      const byCuisine = Object.entries(a.cuisines);
      expect(byCuisine.reduce((s, [, n]) => s + n, 0)).toBe(a.restaurants);
      for (const [i] of byCuisine) expect(meta.cuisines[Number(i)], `cuisine ${i} in ${a.id}`).toBeDefined();
    }
  });

  it('cuisine totals match the per-area counts', () => {
    meta.cuisines.forEach((c, i) => {
      expect(areas.reduce((s, a) => s + (a.cuisines[String(i)] ?? 0), 0), c.label).toBe(c.count);
    });
  });

  it('includes every cuisine shown as a tile', () => {
    for (const id of FEATURED) expect(meta.cuisines.some((c) => c.id === id), id).toBe(true);
  });

  it('detail files agree with the summary', () => {
    for (const a of areas) {
      const d = read<AreaDetail>(`area/${a.id}.json`);
      expect(d.restaurants.length).toBe(a.restaurants);
      expect(d.majorCrime.slice(12).reduce((s, v) => s + v, 0)).toBe(a.majorCrime);
      expect(d.majorCrime.slice(0, 12).reduce((s, v) => s + v, 0)).toBe(a.majorCrimePrev);
      expect(d.crimeByType.reduce((s, t) => s + t.cur, 0)).toBe(a.majorCrime);
      expect(d.crimeMonths).toHaveLength(24);
      if (a.rent != null) expect(d.rentSeries.at(-1)![1]).toBe(a.rent);
    }
  });

  it('rules link to the City Record and sources have links', () => {
    for (const r of rules) expect(r.url).toMatch(/^https:\/\/a856-cityrecord\.nyc\.gov\/RequestDetail\/\d+$/);
    for (const s of meta.sources) expect(s.url).toMatch(/^https:\/\//);
  });
});
