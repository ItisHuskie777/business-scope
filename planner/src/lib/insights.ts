// Turns a scored area into plain sentences: why it ranks well, and what to
// watch out for. Every sentence quotes the number it is based on.
import type { Cuisine } from './types';
import { FACTORS, type CityStats, type FactorId, type Scored } from './score';
import { about, pct, plural, usd } from './format';
import { pluralOf } from './cuisines';

export interface Insight { key: string; factor?: FactorId; text: string }

const GOOD = 62;
const BAD = 35;

const direction = (fraction: number, below = 'below', above = 'above') => (fraction < 0 ? below : above);

/** One sentence, with numbers, about how an area does on one factor. */
export function factorText(f: FactorId, s: Scored, city: CityStats, cuisine: Cuisine | null, good: boolean): string {
  const a = s.area;
  switch (f) {
    case 'rent': {
      const d = s.rentVsCity ?? 0;
      if (Math.abs(d) < 0.03) return `Rent is close to the city median (${usd(a.rent ?? 0)} a month)`;
      return `Rent is ${pct(d)} ${direction(d)} the city median (${usd(a.rent ?? 0)} vs ${usd(city.medianRent)} a month)`;
    }
    case 'competition': {
      const kind = pluralOf(cuisine);
      const typical = Math.max(1, Math.round(s.expectedRivals));
      if (s.rivals === 0) return `No ${kind} here yet; an area this busy usually has about ${typical}`;
      return `${good ? 'Few' : 'Many'} ${kind} here (${s.rivals}); an area this busy usually has about ${typical}`;
    }
    case 'customers': {
      if (a.riders > 0) {
        return `About ${about(a.riders)} subway riders a day nearby, plus ${about(a.pop)} residents`;
      }
      return good
        ? `${about(a.pop)} residents in a compact area`
        : `No subway station within a short walk; ${about(a.pop)} residents`;
    }
    case 'spending': {
      const ratio = (a.income ?? 0) / city.medianIncome;
      const d = ratio - 1;
      const level = ratio >= 2 ? `more than ${Math.floor(ratio)} times` : Math.abs(d) < 0.03 ? 'close to' : `${pct(d)} ${direction(d)}`;
      return `Average income is ${usd(a.income ?? 0)} per tax return, ${level} the city median`;
    }
    case 'safety': {
      const d = s.crimeRate / city.medianCrimeRate - 1;
      const level = Math.abs(d) < 0.03 ? 'close to' : `${pct(d)} ${direction(d)}`;
      return `Major crime per person is ${level} the city median`;
    }
  }
}

/** Up to three reasons, strongest first. */
export function reasons(s: Scored, city: CityStats, cuisine: Cuisine | null): Insight[] {
  return FACTORS
    .filter((f) => (s.factors[f] ?? -1) >= GOOD)
    .sort((x, y) => s.factors[y]! - s.factors[x]!)
    .slice(0, 3)
    .map((f) => ({ key: f, factor: f, text: factorText(f, s, city, cuisine, true) }));
}

/** Things to check before signing a lease, most important first. */
export function cautions(s: Scored, city: CityStats, cuisine: Cuisine | null, limit = 3): Insight[] {
  const a = s.area;
  const out: Insight[] = FACTORS
    .filter((f) => s.factors[f] != null && s.factors[f]! <= BAD)
    .sort((x, y) => s.factors[x]! - s.factors[y]!)
    .map((f) => ({ key: f, factor: f, text: factorText(f, s, city, cuisine, false) }));

  if (s.crimeChange != null && s.crimeChange >= 0.1) {
    out.push({ key: 'crime-up', text: `Major crime rose ${pct(s.crimeChange)} over the past year` });
  }
  if (a.rentYoY != null && a.rentYoY >= 0.06) {
    out.push({ key: 'rent-up', text: `Rent rose ${pct(a.rentYoY)} in a year` });
  }
  if (a.congestionZone) {
    out.push({ key: 'congestion', text: 'Inside the Congestion Relief Zone: vehicles, including delivery trucks, pay a toll to enter' });
  }
  if (a.pending >= 8) {
    out.push({ key: 'pending', text: `${plural(a.pending, 'place')} here applying for a liquor licence: new competition may be on the way` });
  }
  if (a.rent == null) {
    out.push({ key: 'no-rent', text: 'No rent data for this area, so rent is left out of its score' });
  }
  return out.slice(0, limit);
}

/** Good news that is not one of the five scored factors. */
export function extras(s: Scored): Insight[] {
  const a = s.area;
  const out: Insight[] = [];
  if (s.crimeChange != null && s.crimeChange <= -0.08) {
    out.push({ key: 'crime-down', text: `Major crime fell ${pct(s.crimeChange)} over the past year` });
  }
  if (a.rentYoY != null && a.rentYoY <= -0.01) {
    out.push({ key: 'rent-down', text: `Rent fell ${pct(a.rentYoY)} in a year` });
  }
  if (a.outdoor >= 10) {
    out.push({ key: 'outdoor', text: `${plural(a.outdoor, 'outdoor dining licence')}: sidewalk and roadway seating is common here` });
  }
  return out;
}

/** One-line verdict used as the headline of an area page. */
export function verdict(s: Scored, total: number): string {
  const share = s.rank / total;
  if (s.rank <= 5) return 'One of the best matches in the city';
  if (share <= 0.15) return 'A strong match';
  if (share <= 0.4) return 'A good match with some trade-offs';
  if (share <= 0.7) return 'A middling match';
  return 'A weak match for this plan';
}
