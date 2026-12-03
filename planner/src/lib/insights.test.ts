import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { cautions, extras, reasons, verdict } from './insights';
import { PRIORITIES, cityStats, scoreAreas } from './score';
import type { Area, Meta } from './types';

// The real snapshot: every sentence the site can produce is generated for every area.
const areas = JSON.parse(readFileSync('public/data/areas.json', 'utf8')) as Area[];
const meta = JSON.parse(readFileSync('public/data/meta.json', 'utf8')) as Meta;
const city = cityStats(areas);

describe('insight sentences on the real snapshot', () => {
  const cases = [null, meta.cuisines.findIndex((c) => c.id === 'pizza'), meta.cuisines.length - 1];
  it.each(cases)('are well formed for cuisine index %s', (index) => {
    const cuisine = index == null ? null : meta.cuisines[index]!;
    const scored = scoreAreas(areas, index, PRIORITIES.balanced.weights);
    for (const s of scored) {
      const all = [...reasons(s, city, cuisine), ...cautions(s, city, cuisine, 99), ...extras(s)];
      expect(reasons(s, city, cuisine).length).toBeLessThanOrEqual(3);
      expect(new Set(all.map((i) => i.key)).size).toBe(all.length);
      for (const i of all) {
        expect(i.text).not.toMatch(/NaN|undefined|null|Infinity|\$-|-\d+%/);
        expect(i.text.length).toBeGreaterThan(15);
      }
      expect(verdict(s, scored.length)).toMatch(/match/);
    }
  });

  it('never calls the same factor both a reason and a caution', () => {
    for (const s of scoreAreas(areas, 0, PRIORITIES.balanced.weights)) {
      const good = new Set(reasons(s, city, null).map((r) => r.factor));
      for (const c of cautions(s, city, null, 99)) if (c.factor) expect(good.has(c.factor)).toBe(false);
    }
  });

  it('warns about the congestion zone exactly for areas inside it', () => {
    for (const s of scoreAreas(areas, 0, PRIORITIES.balanced.weights)) {
      const warned = cautions(s, city, null, 99).some((c) => c.key === 'congestion');
      expect(warned).toBe(s.area.congestionZone);
    }
  });
});
