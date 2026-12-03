import { describe, expect, it } from 'vitest';
import {
  FACTORS, PRIORITIES, PRIORITY_IDS, cityStats, formatWeights, median, parseWeights, percentileRanks, scoreAreas, type Weights,
} from './score';
import type { Area } from './types';

const area = (id: string, over: Partial<Area> = {}): Area => ({
  id, zips: [id], name: `Area ${id}`, boro: 'Queens', center: [-73.9, 40.7], km2: 2, pop: 40_000,
  rent: 3000, rentYoY: 0.02, income: 70_000, restaurants: 100, cuisines: { 0: 10 }, gradeA: 0.9, newPlaces: 3,
  riders: 10_000, stations: 2, majorCrime: 400, majorCrimePrev: 400, petitLarceny: 300, storefronts: 300, vacant: 30,
  pending: 1, outdoor: 2, congestionZone: false, ...over,
});
const balanced = PRIORITIES.balanced.weights;
const byId = (list: ReturnType<typeof scoreAreas>, id: string) => list.find((s) => s.area.id === id)!;

describe('percentileRanks', () => {
  it('ranks from 0 to 100 and gives ties the same middle rank', () => {
    expect(percentileRanks([10, 20, 30])).toEqual([0, 50, 100]);
    expect(percentileRanks([5, 5, 5])).toEqual([50, 50, 50]);
    expect(percentileRanks([1, 2, 2, 3])).toEqual([0, 50, 50, 100]);
  });
  it('keeps nulls as null and ranks only among known values', () => {
    expect(percentileRanks([null, 1, 3])).toEqual([null, 0, 100]);
    expect(percentileRanks([null, null])).toEqual([null, null]);
    expect(percentileRanks([7])).toEqual([50]);
  });
});

describe('median', () => {
  it('handles odd, even and empty lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBeNaN();
  });
});

describe('scoreAreas', () => {
  const base = [area('1'), area('2'), area('3'), area('4'), area('5')];

  it('gives identical areas identical scores and a stable order', () => {
    const scored = scoreAreas(base, 0, balanced);
    expect(new Set(scored.map((s) => s.match)).size).toBe(1);
    expect(scored.map((s) => s.area.id)).toEqual(['1', '2', '3', '4', '5']);
    expect(scored.map((s) => s.rank)).toEqual([1, 2, 3, 4, 5]);
  });

  it.each([
    ['cheaper rent', { rent: 2000 }],
    ['fewer rivals', { cuisines: { 0: 1 } }],
    ['less crime', { majorCrime: 100 }],
    ['higher income', { income: 120_000 }],
    ['more people', { riders: 60_000 }],
  ])('ranks an area first when it has %s and is otherwise the same', (_, change) => {
    const scored = scoreAreas([...base.slice(0, 4), area('5', change as Partial<Area>)], 0, balanced);
    expect(scored[0]!.area.id).toBe('5');
  });

  it('never lowers a score when one factor improves', () => {
    const before = byId(scoreAreas([...base.slice(0, 4), area('5', { rent: 3500 })], 0, balanced), '5').match;
    const after = byId(scoreAreas([...base.slice(0, 4), area('5', { rent: 2500 })], 0, balanced), '5').match;
    expect(after).toBeGreaterThan(before);
  });

  it('leaves a missing factor out instead of treating it as good or bad', () => {
    const scored = scoreAreas([...base.slice(0, 4), area('5', { rent: null })], 0, balanced);
    const s = byId(scored, '5');
    expect(s.factors.rent).toBeNull();
    expect(s.rentVsCity).toBeNull();
    // Same as the others on everything that is known, so the same score.
    expect(s.match).toBe(byId(scored, '1').match);
  });

  it('keeps every score between 0 and 100 under every preset', () => {
    const mixed = [area('1', { rent: 1500, riders: 0 }), area('2', { income: null }), area('3', { majorCrime: 2000 }), area('4', { cuisines: {} }), area('5')];
    for (const p of PRIORITY_IDS) {
      for (const s of scoreAreas(mixed, 0, PRIORITIES[p].weights)) {
        expect(s.match).toBeGreaterThanOrEqual(0);
        expect(s.match).toBeLessThanOrEqual(100);
      }
    }
  });

  it('a weight of 100 on one factor ranks purely by that factor', () => {
    const onlyRent: Weights = { customers: 0, spending: 0, competition: 0, rent: 100, safety: 0 };
    const scored = scoreAreas([area('1', { rent: 4000 }), area('2', { rent: 2000 }), area('3', { rent: 3000 })], 0, onlyRent);
    expect(scored.map((s) => s.area.id)).toEqual(['2', '3', '1']);
    expect(scored.map((s) => s.match)).toEqual([100, 50, 0]);
  });

  it('counts all restaurants as rivals when no cuisine is chosen', () => {
    const s = scoreAreas(base, null, balanced)[0]!;
    expect(s.rivals).toBe(100);
    expect(s.expectedRivals).toBeCloseTo(100);
  });

  it('trusts strong evidence over weak evidence about competition', () => {
    // Both have a third of the rivals expected, but the big area has far more data behind it.
    const small = area('s', { pop: 3000, riders: 0, km2: 0.15, cuisines: { 0: 0 } });
    const big = area('b', { pop: 90_000, riders: 30_000, km2: 6, cuisines: { 0: 8 } });
    const scored = scoreAreas([...base, small, big], 0, balanced);
    expect(byId(scored, 'b').factors.competition!).toBeGreaterThan(byId(scored, 's').factors.competition!);
  });

  it('flags good value only for busy areas with rent clearly below the median', () => {
    const scored = scoreAreas([...base.slice(0, 3), area('4', { rent: 2500, riders: 50_000 }), area('5', { rent: 2500, riders: 0, pop: 5000 })], 0, balanced);
    expect(byId(scored, '4').goodValue).toBe(true);
    expect(byId(scored, '5').goodValue).toBe(false);
    expect(byId(scored, '1').goodValue).toBe(false);
  });

  it('reports a crime trend only when there is enough history', () => {
    const scored = scoreAreas([area('1', { majorCrime: 110, majorCrimePrev: 100 }), area('2', { majorCrime: 30, majorCrimePrev: 10 })], 0, balanced);
    expect(byId(scored, '1').crimeChange).toBeCloseTo(0.1);
    expect(byId(scored, '2').crimeChange).toBeNull();
  });
});

describe('presets and custom weights', () => {
  it('every preset adds up to 100', () => {
    for (const p of PRIORITY_IDS) expect(FACTORS.reduce((s, f) => s + PRIORITIES[p].weights[f], 0)).toBe(100);
  });
  it('round-trips through a link', () => {
    expect(parseWeights(formatWeights(balanced))).toEqual(balanced);
  });
  it.each(['', '1-2-3', '10-10-10-10-999', 'a-b-c-d-e', '0-0-0-0-0', '10-10-10-10--5', '1.5-1-1-1-1'])('rejects %j', (text) => {
    expect(parseWeights(text)).toBeNull();
  });
});

describe('cityStats', () => {
  it('ignores missing rent and income when taking medians', () => {
    const c = cityStats([area('1', { rent: null, income: null }), area('2', { rent: 2000 }), area('3', { rent: 4000 })]);
    expect(c.medianRent).toBe(3000);
    expect(c.medianIncome).toBe(70_000);
    expect(c.people).toBe(150_000);
  });
});
