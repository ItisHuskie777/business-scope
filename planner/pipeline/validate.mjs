// Sanity checks on a freshly built snapshot. The pipeline refuses to write a
// snapshot that fails any of them, so the site keeps the previous good data.

const share = (areas, f) => areas.filter(f).length / areas.length;

export function validate(snapshot, { crimeMonthTotals, restaurantTotal }) {
  const { meta, areas, geo, details, rules } = snapshot;
  const problems = [];
  const check = (ok, message) => { if (!ok) problems.push(message); };

  check(areas.length >= 170 && areas.length <= 190, `expected about 177 ZIP areas, got ${areas.length}`);
  check(geo.length === areas.length, 'every area needs an outline');
  check(new Set(areas.map((a) => a.id)).size === areas.length, 'area ids must be unique');

  const pop = areas.reduce((s, a) => s + a.pop, 0);
  check(pop > 7_500_000 && pop < 9_500_000, `city population out of range: ${pop}`);

  const restaurants = areas.reduce((s, a) => s + a.restaurants, 0);
  check(restaurants > 20_000, `too few restaurants: ${restaurants}`);
  check(restaurants >= restaurantTotal * 0.97, `only ${restaurants} of ${restaurantTotal} restaurants were placed in an area`);
  check(meta.cuisines.length >= 40, `too few cuisines: ${meta.cuisines.length}`);
  check(new Set(meta.cuisines.map((c) => c.id)).size === meta.cuisines.length, 'cuisine ids must be unique');

  check(crimeMonthTotals.length === 24, 'crime needs 24 months');
  crimeMonthTotals.forEach((n, i) => check(n > 25_000, `crime month ${i + 1} of 24 has only ${n} complaints`));
  const major = areas.reduce((s, a) => s + a.majorCrime, 0);
  const majorPrev = areas.reduce((s, a) => s + a.majorCrimePrev, 0);
  check(major > 80_000 && major < 200_000, `major felonies in the last 12 months out of range: ${major}`);
  check(majorPrev > 0 && Math.abs(major / majorPrev - 1) < 0.25, `major felonies changed implausibly: ${majorPrev} -> ${major}`);

  check(share(areas, (a) => a.rent != null) > 0.6, 'rent is missing for more than 40% of areas');
  areas.forEach((a) => check(a.rent == null || (a.rent > 800 && a.rent < 15_000), `rent out of range in ${a.id}: ${a.rent}`));
  check(share(areas, (a) => a.income != null) > 0.9, 'income is missing for more than 10% of areas');
  check(share(areas, (a) => a.riders > 0) > 0.6, 'subway ridership is missing for more than 40% of areas');
  check(share(areas, (a) => a.storefronts > 0) > 0.9, 'storefront data is missing for more than 10% of areas');
  check(new Set(areas.filter((a) => a.name).map((a) => a.name)).size === areas.filter((a) => a.name).length, 'area names must be unique');
  const riders = areas.reduce((s, a) => s + a.riders, 0);
  check(riders > 2_000_000 && riders < 7_000_000, `daily subway riders out of range: ${riders}`);
  check(share(areas, (a) => a.name) > 0.9, 'neighbourhood names are missing for more than 10% of areas');
  check(areas.filter((a) => a.congestionZone).length >= 20, 'the congestion zone list did not match the areas');

  for (const a of areas) {
    const d = details.get(a.id);
    check(Boolean(d), `no detail file for ${a.id}`);
    if (!d) continue;
    check(d.restaurants.length === a.restaurants, `restaurant list and count differ in ${a.id}`);
    check(d.majorCrime.length === 24 && d.crimeMonths.length === 24, `crime series incomplete in ${a.id}`);
    check(a.vacant <= a.storefronts, `more vacant storefronts than storefronts in ${a.id}`);
    check(Number.isFinite(a.center[0]) && Number.isFinite(a.center[1]) && a.km2 > 0, `bad geometry in ${a.id}`);
  }
  check(Array.isArray(rules), 'rules must be a list');
  return problems;
}
