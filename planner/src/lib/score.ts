// The match score. Everything here is a pure function of the data snapshot and
// the user's choices, so the ranking can be recomputed instantly in the browser
// and tested without one.
//
// Each area gets five factor scores from 0 to 100. A factor score is the share
// of the city's ZIP areas that this area beats on that measure, so 80 always
// means "better than 80% of areas". The match is the weighted average.
import type { Area, Cuisine, Meta } from './types';

export const FACTORS = ['customers', 'spending', 'competition', 'rent', 'safety'] as const;
export type FactorId = (typeof FACTORS)[number];
export type Weights = Record<FactorId, number>;

export const FACTOR_LABEL: Record<FactorId, string> = {
  customers: 'People nearby',
  spending: 'Spending power',
  competition: 'Room for you',
  rent: 'Lower rent',
  safety: 'Safer streets',
};

export const PRIORITIES = {
  balanced: { label: 'Balanced', hint: 'A bit of everything', weights: { customers: 25, spending: 10, competition: 25, rent: 25, safety: 15 } },
  rent: { label: 'Low rent', hint: 'Keep costs down', weights: { customers: 15, spending: 10, competition: 15, rent: 50, safety: 10 } },
  busy: { label: 'Busy streets', hint: 'Lots of people passing', weights: { customers: 50, spending: 15, competition: 15, rent: 10, safety: 10 } },
  open: { label: 'Few rivals', hint: 'Not many places like yours', weights: { customers: 15, spending: 10, competition: 50, rent: 15, safety: 10 } },
  safe: { label: 'Safer streets', hint: 'Less crime nearby', weights: { customers: 15, spending: 10, competition: 15, rent: 10, safety: 50 } },
} as const satisfies Record<string, { label: string; hint: string; weights: Weights }>;
export type PriorityId = keyof typeof PRIORITIES;
export const PRIORITY_IDS = Object.keys(PRIORITIES) as PriorityId[];

const SHRINK = 3;

/** People who are around on a typical day: residents plus subway riders. */
export const peopleAround = (a: Area): number => a.pop + a.riders;

export const median = (values: number[]): number => {
  if (!values.length) return NaN;
  const s = [...values].sort((x, y) => x - y);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

/**
 * Percentile rank of each value among the non-null values: the share that are
 * lower, counting ties as half. Returns 0..100, or null where the value is null.
 */
export function percentileRanks(values: (number | null)[]): (number | null)[] {
  const present = values.filter((v): v is number => v != null && Number.isFinite(v)).sort((a, b) => a - b);
  const n = present.length;
  if (n === 0) return values.map(() => null);
  const lowerBound = (v: number) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (present[m]! < v) lo = m + 1; else hi = m; } return lo; };
  const upperBound = (v: number) => { let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (present[m]! <= v) lo = m + 1; else hi = m; } return lo; };
  return values.map((v) => {
    if (v == null || !Number.isFinite(v)) return null;
    if (n === 1) return 50;
    const below = lowerBound(v);
    const ties = upperBound(v) - below;
    return (100 * (below + (ties - 1) / 2)) / (n - 1);
  });
}

export interface CityStats {
  areas: number;
  people: number;
  medianRent: number;
  medianIncome: number;
  /** Major felonies per 1,000 people around, median across areas. */
  medianCrimeRate: number;
  medianDensity: number;
  restaurants: number;
}

export const crimeRate = (a: Area): number => (a.majorCrime / Math.max(1, peopleAround(a))) * 1000;
export const density = (a: Area): number => peopleAround(a) / a.km2;

export function cityStats(areas: Area[]): CityStats {
  return {
    areas: areas.length,
    people: areas.reduce((s, a) => s + peopleAround(a), 0),
    medianRent: median(areas.flatMap((a) => (a.rent == null ? [] : [a.rent]))),
    medianIncome: median(areas.flatMap((a) => (a.income == null ? [] : [a.income]))),
    medianCrimeRate: median(areas.map(crimeRate)),
    medianDensity: median(areas.map(density)),
    restaurants: areas.reduce((s, a) => s + a.restaurants, 0),
  };
}

/** Number of restaurants of the chosen cuisine in an area; all restaurants when none is chosen. */
export function rivalCount(a: Area, cuisineIndex: number | null): number {
  return cuisineIndex == null ? a.restaurants : a.cuisines[String(cuisineIndex)] ?? 0;
}

export interface Scored {
  area: Area;
  /** 0..100 weighted match, rounded. */
  match: number;
  rank: number;
  factors: Record<FactorId, number | null>;
  rivals: number;
  /** Rivals an area with this many people would have at the citywide rate. */
  expectedRivals: number;
  crimeRate: number;
  crimeChange: number | null;
  rentVsCity: number | null;
  /** At least as busy as the typical area with rent 5% or more below the city median. */
  goodValue: boolean;
}

export function scoreAreas(areas: Area[], cuisineIndex: number | null, weights: Weights): Scored[] {
  const city = cityStats(areas);
  const cityRivals = areas.reduce((s, a) => s + rivalCount(a, cuisineIndex), 0);
  const perPerson = cityRivals / Math.max(1, city.people);
  const expected = areas.map((a) => perPerson * peopleAround(a));
  // Adding a few "phantom" places to both sides pulls areas with little evidence
  // towards neutral: 0 rivals where 1 is expected says much less than 2 where 18 are.
  const saturation = areas.map((a, i) => (rivalCount(a, cuisineIndex) + SHRINK) / (expected[i]! + SHRINK));

  const invert = (p: number | null) => (p == null ? null : 100 - p);
  const customers = percentileRanks(areas.map(density));
  const spending = percentileRanks(areas.map((a) => a.income));
  const competition = percentileRanks(saturation).map(invert);
  const rent = percentileRanks(areas.map((a) => a.rent)).map(invert);
  const safety = percentileRanks(areas.map(crimeRate)).map(invert);

  const scored = areas.map((area, i): Scored => {
    const factors: Record<FactorId, number | null> = {
      customers: customers[i]!, spending: spending[i]!, competition: competition[i]!, rent: rent[i]!, safety: safety[i]!,
    };
    // A factor with no data is left out and the other weights are scaled up,
    // so an area is neither rewarded nor punished for a gap in the data.
    let total = 0, weight = 0;
    for (const f of FACTORS) {
      const v = factors[f];
      if (v == null || weights[f] <= 0) continue;
      total += v * weights[f]; weight += weights[f];
    }
    const match = weight > 0 ? Math.round(total / weight) : 0;
    return {
      area, match, rank: 0, factors,
      rivals: rivalCount(area, cuisineIndex),
      expectedRivals: expected[i]!,
      crimeRate: crimeRate(area),
      crimeChange: area.majorCrimePrev >= 50 ? area.majorCrime / area.majorCrimePrev - 1 : null,
      rentVsCity: area.rent == null ? null : area.rent / city.medianRent - 1,
      goodValue: area.rent != null && area.rent / city.medianRent - 1 <= -0.05 && (factors.customers ?? 0) >= 50,
    };
  });

  scored.sort((a, b) => b.match - a.match
    || (b.factors.customers ?? 0) - (a.factors.customers ?? 0)
    || a.area.id.localeCompare(b.area.id));
  scored.forEach((s, i) => { s.rank = i + 1; });
  return scored;
}

/** Parse "25-15-25-20-15" from a shared link; null when it is not five sane numbers. */
export function parseWeights(text: string | null): Weights | null {
  if (!text) return null;
  const parts = text.split('-').map(Number);
  if (parts.length !== FACTORS.length || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 100)) return null;
  if (parts.every((n) => n === 0)) return null;
  return Object.fromEntries(FACTORS.map((f, i) => [f, parts[i]!])) as Weights;
}

export const formatWeights = (w: Weights): string => FACTORS.map((f) => w[f]).join('-');

export function findCuisine(meta: Meta, id: string | null): { cuisine: Cuisine; index: number } | null {
  if (!id) return null;
  const index = meta.cuisines.findIndex((c) => c.id === id);
  return index === -1 ? null : { cuisine: meta.cuisines[index]!, index };
}
