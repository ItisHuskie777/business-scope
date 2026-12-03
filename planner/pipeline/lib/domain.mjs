// Domain rules and small pure helpers shared by the pipeline.

/** "2026-09" plus n months. */
export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

export function monthRange(from, to) {
  const out = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
}

export function daysInMonth(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** The last month that is complete, given the newest date in a dataset (YYYY-MM-DD). */
export function lastFullMonth(date) {
  const ym = date.slice(0, 7);
  return Number(date.slice(8, 10)) >= daysInMonth(ym) ? ym : addMonths(ym, -1);
}

export function slugify(label) {
  return label.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const SMALL_WORDS = new Set(['and', 'of', 'the', 'de', 'la', 'el', 'del', 'at', 'on', 'in', 'by']);
const UPPER_WORDS = new Set(['nyc', 'ny', 'llc', 'inc', 'bbq', 'ii', 'iii', 'iv', 'usa', 'kfc', 'ihop', 'bk', 'nyu', 'jfk', 'lic']);

/** "JOE'S PIZZA OF THE VILLAGE LLC" -> "Joe's Pizza of the Village LLC". */
export function titleCase(s) {
  return s.trim().replace(/\s+/g, ' ').toLowerCase().split(' ').map((w, i) => {
    const bare = w.replace(/[^a-z0-9]/g, '');
    if (UPPER_WORDS.has(bare)) return w.toUpperCase();
    if (i > 0 && SMALL_WORDS.has(bare)) return w;
    return w.replace(/(^|[-/(&."])([a-z])/g, (_, p, c) => p + c.toUpperCase());
  }).join(' ');
}

export function boroughOfZip(zip) {
  const p = zip.slice(0, 3);
  if (p === '100' || p === '101' || p === '102') return 'Manhattan';
  if (p === '103') return 'Staten Island';
  if (p === '104') return 'Bronx';
  if (p === '112') return 'Brooklyn';
  return 'Queens';
}

// Manhattan ZIP areas at or below 60th Street: the Congestion Relief Zone,
// where vehicles are tolled on entry. Used to flag higher delivery and
// driving costs.
export const CONGESTION_ZONE_ZIPS = new Set([
  '10001', '10002', '10003', '10004', '10005', '10006', '10007', '10009', '10010', '10011',
  '10012', '10013', '10014', '10016', '10017', '10018', '10019', '10020', '10022', '10036',
  '10038', '10280', '10282',
]);

// NYPD key codes of the seven major felonies the department reports in CompStat.
export const MAJOR_FELONIES = {
  101: 'Murder',
  104: 'Rape',
  105: 'Robbery',
  106: 'Felony assault',
  107: 'Burglary',
  109: 'Grand larceny',
  110: 'Grand larceny of a vehicle',
};
export const PETIT_LARCENY = '341';

// Agency rule notices worth showing to someone opening a restaurant.
export const RULE_KEYWORDS = /restaurant|food|dining|sidewalk caf|roadway caf|vendor|tipped|minimum wage|delivery|grease|commercial waste|containeriz|liquor|signage|awning|small business|storefront|health code|worker protection|paid safe|sick leave|fast food|plastic|foam|utensil|cooking|commercial cook|charbroil/i;

// Liquor licence applications for places where people eat or drink on site.
export const ON_PREMISES_LICENCE = /restaurant|food\s*&\s*beverage|tavern|cabaret|night club/i;

// A subway station counts towards an area when it is inside it or within this distance.
export const STATION_REACH_M = 400;
