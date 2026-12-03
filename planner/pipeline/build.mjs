// Builds the data snapshot the web app reads (public/data).
//
//   node pipeline/build.mjs            fetch everything and write the snapshot
//   PIPELINE_CACHE_DIR=.cache node …   keep downloads between runs
//
// Every figure is aggregated to a "ZIP area": New York City's Modified ZIP Code
// Tabulation Areas, which merge very small ZIP codes into their neighbours.
// Nothing is written unless validate() accepts the result, so a source that is
// down or half-published cannot replace a good snapshot with a bad one.
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { download, soda, cleanup } from './lib/http.mjs';
import { readCsv } from './lib/csv.mjs';
import {
  polygonsOf, areaKm2, centroid, simplifyPolygons, buildLocator, distanceToPolygonsM,
} from './lib/geo.mjs';
import {
  addMonths, monthRange, lastFullMonth, daysInMonth, slugify, boroughOfZip, titleCase,
  CONGESTION_ZONE_ZIPS, MAJOR_FELONIES, PETIT_LARCENY, RULE_KEYWORDS, ON_PREMISES_LICENCE,
  STATION_REACH_M,
} from './lib/domain.mjs';
import { validate } from './validate.mjs';

const NYC = 'data.cityofnewyork.us';
const NYS = 'data.ny.gov';
const OUT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/data');

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const num = (v) => { const n = Number(v); return v === '' || v == null || !Number.isFinite(n) ? null : n; };
const round = (v, d = 0) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

// ---------------------------------------------------------------------------
// 1. ZIP areas
// ---------------------------------------------------------------------------
async function loadAreas() {
  const file = await download(`https://${NYC}/resource/pri4-ifjk.geojson?$limit=500`);
  const gj = await readJson(file);
  const areas = [];
  const zipToArea = new Map();
  for (const f of gj.features) {
    const id = f.properties.modzcta;
    if (!/^\d{5}$/.test(id) || id === '99999' || !f.geometry) continue;
    const polygons = polygonsOf(f.geometry);
    const zips = [...new Set(`${f.properties.label},${f.properties.zcta}`.split(',').map((s) => s.trim()).filter((s) => /^\d{5}$/.test(s)))];
    for (const z of zips) if (!zipToArea.has(z)) zipToArea.set(z, id);
    zipToArea.set(id, id);
    areas.push({
      id,
      zips: zips.sort(),
      boro: boroughOfZip(id),
      pop: num(f.properties.pop_est) ?? 0,
      polygons,
      km2: areaKm2(polygons),
      center: centroid(polygons),
    });
  }
  areas.sort((a, b) => a.id.localeCompare(b.id));
  return { areas, zipToArea };
}

// ---------------------------------------------------------------------------
// 2. Restaurants (NYC Health inspections)
// ---------------------------------------------------------------------------
async function loadRestaurants(place) {
  const listFile = await download(soda(NYC, '43nn-pn8j', {
    select: 'camis,dba,boro,zipcode,cuisine_description,latitude,longitude,max(inspection_date) as last_inspection,max(record_date) as record_date',
    group: 'camis,dba,boro,zipcode,cuisine_description,latitude,longitude',
    limit: 500000,
  }));
  const gradeFile = await download(soda(NYC, '43nn-pn8j', {
    select: 'camis,grade,max(grade_date) as graded',
    where: "grade in('A','B','C') AND grade_date IS NOT NULL",
    group: 'camis,grade',
    limit: 500000,
  }));
  const grade = new Map();
  for await (const r of readCsv(gradeFile)) {
    const prev = grade.get(r.camis);
    if (!prev || r.graded > prev.graded) grade.set(r.camis, { grade: r.grade, graded: r.graded });
  }
  const seen = new Set();
  const rows = [];
  let asOf = '';
  for await (const r of readCsv(listFile)) {
    if (seen.has(r.camis) || !r.dba) continue;
    seen.add(r.camis);
    if (r.record_date > asOf) asOf = r.record_date;
    const lat = num(r.latitude), lon = num(r.longitude);
    const area = place(lon, lat, r.zipcode);
    if (!area) continue;
    rows.push({
      area,
      name: titleCase(r.dba),
      cuisine: r.cuisine_description || 'Other',
      lat: lat && lat > 1 ? lat : null,
      lon: lon && lon < -1 ? lon : null,
      grade: grade.get(r.camis)?.grade ?? null,
      // The city lists a place with the date 1900-01-01 until its first inspection.
      isNew: r.last_inspection.startsWith('1900'),
    });
  }
  return { rows, asOf: asOf.slice(0, 10), total: seen.size };
}

// ---------------------------------------------------------------------------
// 3. Crime (NYPD complaints)
// ---------------------------------------------------------------------------
async function loadCrime(place) {
  const [{ latest }] = await readJson(await download(soda(NYC, '5uac-w243', { select: 'max(rpt_dt) as latest' }, 'json')));
  const end = lastFullMonth(latest.slice(0, 10));
  const months = monthRange(addMonths(end, -23), end);
  const ytdYear = latest.slice(0, 4);
  const select = 'rpt_dt,law_cat_cd,ky_cd,latitude,longitude';
  const first = months[0], next = addMonths(end, 1);
  const files = [];
  if (first.slice(0, 4) < ytdYear) {
    files.push(await download(soda(NYC, 'qgea-i56i', {
      select, where: `rpt_dt>='${first}-01' AND rpt_dt<'${ytdYear}-01-01'`, limit: 5000000,
    })));
  }
  files.push(await download(soda(NYC, '5uac-w243', {
    select, where: `rpt_dt>='${ytdYear}-01-01' AND rpt_dt<'${next}-01'`, limit: 5000000,
  })));

  const index = new Map(months.map((m, i) => [m, i]));
  const perArea = new Map(); // id -> { major: number[24], petit: number[24], byType: {ky: [prev, cur]} }
  const monthTotals = new Array(months.length).fill(0);
  let unplaced = 0;
  for (const file of files) {
    for await (const r of readCsv(file)) {
      const i = index.get(r.rpt_dt.slice(0, 7));
      if (i === undefined) continue;
      monthTotals[i] += 1;
      const ky = r.ky_cd;
      const isMajor = Object.hasOwn(MAJOR_FELONIES, ky);
      if (!isMajor && ky !== PETIT_LARCENY) continue;
      const lat = num(r.latitude), lon = num(r.longitude);
      const area = lat && lat > 1 ? place(lon, lat, null) : null;
      if (!area) { unplaced += 1; continue; }
      let a = perArea.get(area);
      if (!a) {
        a = { major: new Array(months.length).fill(0), petit: new Array(months.length).fill(0), byType: {} };
        perArea.set(area, a);
      }
      if (isMajor) {
        a.major[i] += 1;
        const t = a.byType[ky] ?? (a.byType[ky] = [0, 0]);
        t[i >= 12 ? 1 : 0] += 1;
      } else {
        a.petit[i] += 1;
      }
    }
  }
  return { months, perArea, monthTotals, unplaced, asOf: `${end}-${String(daysInMonth(end)).padStart(2, '0')}` };
}

// ---------------------------------------------------------------------------
// 4. Subway ridership (MTA)
// ---------------------------------------------------------------------------
async function loadRidership() {
  const [{ latest }] = await readJson(await download(soda(NYS, '5wq4-mkjj', { select: 'max(transit_timestamp) as latest' }, 'json')));
  const month = lastFullMonth(latest.slice(0, 10));
  const file = await download(soda(NYS, '5wq4-mkjj', {
    select: 'station_complex_id,station_complex,latitude,longitude,sum(ridership) as riders',
    where: `transit_timestamp>='${month}-01' AND transit_timestamp<'${addMonths(month, 1)}-01' AND transit_mode='subway'`,
    group: 'station_complex_id,station_complex,latitude,longitude',
    limit: 5000,
  }));
  // A complex can be reported under more than one coordinate; merge by id.
  const byId = new Map();
  for await (const r of readCsv(file)) {
    const riders = num(r.riders) ?? 0;
    const s = byId.get(r.station_complex_id) ?? { name: r.station_complex, lat: num(r.latitude), lon: num(r.longitude), riders: 0, top: 0 };
    s.riders += riders;
    if (riders > s.top) { s.top = riders; s.lat = num(r.latitude); s.lon = num(r.longitude); s.name = r.station_complex; }
    byId.set(r.station_complex_id, s);
  }
  const days = daysInMonth(month);
  const stations = [...byId.values()]
    .filter((s) => s.lat && s.lon && s.riders > 0)
    .map((s) => ({ name: s.name, lat: s.lat, lon: s.lon, daily: Math.round(s.riders / days) }));
  return { stations, month };
}

// ---------------------------------------------------------------------------
// 5. Rent (Zillow Observed Rent Index)
// ---------------------------------------------------------------------------
async function loadRent(areas) {
  const file = await download('https://files.zillowstatic.com/research/public_csvs/zori/Zip_zori_uc_sfrcondomfr_sm_month.csv');
  const wanted = new Set(areas.flatMap((a) => a.zips));
  const byZip = new Map();
  let dateCols = null;
  for await (const r of readCsv(file)) {
    if (!dateCols) dateCols = Object.keys(r).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort();
    const zip = String(r.RegionName).padStart(5, '0');
    if (r.State !== 'NY' || !wanted.has(zip)) continue;
    const series = dateCols.map((c) => [c.slice(0, 7), num(r[c])]).filter(([, v]) => v != null);
    if (series.length) byZip.set(zip, series);
  }
  const latestMonth = dateCols.at(-1).slice(0, 7);
  const out = new Map();
  for (const a of areas) {
    // Prefer the area's own ZIP, then any ZIP merged into it.
    const zip = [a.id, ...a.zips].find((z) => byZip.has(z));
    if (!zip) continue;
    const series = byZip.get(zip);
    const [lastMonth, last] = series.at(-1);
    // Skip a series that stopped being published more than six months ago.
    if (lastMonth < addMonths(latestMonth, -6)) continue;
    const yearAgo = series.find(([m]) => m === addMonths(lastMonth, -12));
    out.set(a.id, {
      rent: Math.round(last),
      rentYoY: yearAgo ? round(last / yearAgo[1] - 1, 4) : null,
      series: series.slice(-60).map(([m, v]) => [m, Math.round(v)]),
    });
  }
  return { byArea: out, asOf: latestMonth };
}

// ---------------------------------------------------------------------------
// 6. Income (IRS Statistics of Income, by ZIP)
// ---------------------------------------------------------------------------
async function loadIncome(zipToArea) {
  const thisYear = new Date().getUTCFullYear();
  let file = null, taxYear = null;
  for (let y = thisYear - 1; y >= 2021 && !file; y -= 1) {
    const url = `https://www.irs.gov/pub/irs-soi/${String(y).slice(2)}zpallagi.csv`;
    try {
      const head = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(60_000) });
      const type = head.headers.get('content-type') ?? '';
      if (!head.ok || type.includes('html')) continue;
      file = await download(url);
      taxYear = y;
    } catch { /* try the previous year */ }
  }
  if (!file) throw new Error('No IRS ZIP code income file found');
  const rl = createInterface({ input: createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  let cols = null;
  const sums = new Map(); // area -> { returns, agi }
  for await (const line of rl) {
    const f = line.split(',');
    if (!cols) {
      cols = Object.fromEntries(f.map((h, i) => [h.trim().replace(/^\uFEFF/, '').toUpperCase(), i]));
      for (const need of ['STATE', 'ZIPCODE', 'N1', 'A00100']) {
        if (!(need in cols)) throw new Error(`IRS file is missing column ${need}`);
      }
      continue;
    }
    if (f[cols.STATE] !== 'NY') continue;
    const area = zipToArea.get(String(f[cols.ZIPCODE]).padStart(5, '0'));
    if (!area) continue;
    const s = sums.get(area) ?? { returns: 0, agi: 0 };
    s.returns += Number(f[cols.N1]) || 0;
    s.agi += (Number(f[cols.A00100]) || 0) * 1000; // reported in thousands of dollars
    sums.set(area, s);
  }
  const byArea = new Map();
  for (const [id, s] of sums) if (s.returns >= 100) byArea.set(id, { income: Math.round(s.agi / s.returns), returns: Math.round(s.returns) });
  return { byArea, taxYear };
}

// ---------------------------------------------------------------------------
// 7. Storefront vacancy, 8. pending liquor licences, 9. outdoor dining, 10. rules
// ---------------------------------------------------------------------------
async function loadStorefronts(place) {
  const years = await readJson(await download(soda(NYC, '92iy-9c3n', { select: 'reporting_year,count(*) as n', group: 'reporting_year' }, 'json')));
  // The newest year is incomplete while filings are still arriving; use the newest full one.
  const full = years.filter((y) => Number(y.n) >= 30000).sort((a, b) => String(b.reporting_year).slice(-4).localeCompare(String(a.reporting_year).slice(-4)));
  if (!full.length) throw new Error('No complete storefront reporting year');
  const year = full[0].reporting_year;
  const file = await download(soda(NYC, '92iy-9c3n', {
    select: 'zip_code,vacant_on_12_31,nbhd,latitude,longitude', where: `reporting_year='${year}'`, limit: 500000,
  }));
  const byArea = new Map();
  for await (const r of readCsv(file)) {
    const area = place(num(r.longitude), num(r.latitude), r.zip_code);
    if (!area) continue;
    const a = byArea.get(area) ?? { total: 0, vacant: 0, names: new Map() };
    const v = r.vacant_on_12_31.trim().toUpperCase();
    if (v === 'YES' || v === 'NO') { a.total += 1; if (v === 'YES') a.vacant += 1; }
    if (r.nbhd) a.names.set(r.nbhd, (a.names.get(r.nbhd) ?? 0) + 1);
    byArea.set(area, a);
  }
  return { byArea, year: String(year).slice(-4) };
}

async function loadPendingLicences(place) {
  const file = await download(soda(NYS, 'f8i8-k2gm', {
    select: 'legalname,description,zip_code,received_date,status,georeference',
    where: "premises_county in('New York','Kings','Queens','Bronx','Richmond')", limit: 50000,
  }, 'json'));
  const rows = [];
  for (const r of await readJson(file)) {
    if (!ON_PREMISES_LICENCE.test(r.description ?? '')) continue;
    const [lon, lat] = r.georeference?.coordinates ?? [null, null];
    const area = place(lon, lat, r.zip_code);
    if (!area) continue;
    rows.push({ area, name: titleCase(r.legalname ?? ''), type: r.description, received: (r.received_date ?? '').slice(0, 10) });
  }
  return rows;
}

async function loadOutdoorDining(place) {
  const file = await download(soda(NYC, 'fpeh-f7ci', {
    select: 'postcode,latitude,longitude,license_status', limit: 100000,
  }));
  const byArea = new Map();
  for await (const r of readCsv(file)) {
    if (r.license_status && r.license_status !== 'Issued') continue;
    const area = place(num(r.longitude), num(r.latitude), r.postcode);
    if (area) byArea.set(area, (byArea.get(area) ?? 0) + 1);
  }
  return byArea;
}

async function loadRules() {
  const since = new Date(Date.now() - 365 * 86400_000).toISOString().slice(0, 10);
  const file = await download(soda(NYC, 'dg92-zbpx', {
    select: 'request_id,start_date,agency_name,short_title,type_of_notice_description',
    where: `section_name='Agency Rules' AND start_date>='${since}'`,
    order: 'start_date DESC', limit: 5000,
  }, 'json'));
  const seen = new Set();
  const rules = [];
  for (const r of await readJson(file)) {
    const title = (r.short_title ?? '').replace(/\s+/g, ' ').trim();
    if (!title || !RULE_KEYWORDS.test(title) || seen.has(r.request_id)) continue;
    seen.add(r.request_id);
    rules.push({
      id: r.request_id,
      date: r.start_date.slice(0, 10),
      agency: r.agency_name,
      title,
      kind: /hearing/i.test(r.type_of_notice_description ?? '') ? 'proposed' : 'notice',
      url: `https://a856-cityrecord.nyc.gov/RequestDetail/${r.request_id}`,
    });
  }
  return rules.slice(0, 40);
}

// ---------------------------------------------------------------------------
// Assemble
// ---------------------------------------------------------------------------
async function main() {
  const started = Date.now();
  log('ZIP areas');
  const { areas, zipToArea } = await loadAreas();
  const locate = buildLocator(areas.map((a) => ({ id: a.id, polygons: a.polygons })));
  // Use the coordinates when there are any, otherwise fall back to the ZIP code.
  const place = (lon, lat, zip) => {
    const hit = lat && lon && lat > 1 ? locate(lon, lat) : null;
    return hit ?? (zip ? zipToArea.get(String(zip).trim().slice(0, 5)) ?? null : null);
  };

  log('restaurants, storefronts, licences, outdoor dining, rules, rent');
  const [restaurants, storefronts, pending, outdoor, rules, rent] = await Promise.all([
    loadRestaurants(place), loadStorefronts(place), loadPendingLicences(place),
    loadOutdoorDining(place), loadRules(), loadRent(areas),
  ]);
  log('income');
  const income = await loadIncome(zipToArea);
  log('subway ridership');
  const ridership = await loadRidership();
  log('crime');
  const crime = await loadCrime(place);

  // Cuisines, most common first. Ids are stable slugs used in shared links.
  const cuisineCount = new Map();
  for (const r of restaurants.rows) cuisineCount.set(r.cuisine, (cuisineCount.get(r.cuisine) ?? 0) + 1);
  const cuisines = [...cuisineCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([label, count]) => ({ id: slugify(label), label, count }));
  const cuisineIndex = new Map(cuisines.map((c, i) => [c.label, i]));

  // A station serves every area it is inside or within a short walk of. Its
  // riders are split equally between those areas, so the shares add up to the
  // station's real ridership instead of counting a busy hub once per neighbour.
  const stationsByArea = new Map(areas.map((a) => [a.id, []]));
  for (const s of ridership.stations) {
    const near = areas
      .map((a) => ({ id: a.id, dist: distanceToPolygonsM(s.lon, s.lat, a.polygons) }))
      .filter((x) => x.dist <= STATION_REACH_M);
    for (const x of near) {
      stationsByArea.get(x.id).push({ name: s.name, daily: s.daily, share: Math.round(s.daily / near.length), inside: x.dist === 0 });
    }
  }
  const stationsFor = (a) => stationsByArea.get(a.id).sort((x, y) => y.share - x.share);

  const byArea = (rows) => {
    const m = new Map();
    for (const r of rows) { if (!m.has(r.area)) m.set(r.area, []); m.get(r.area).push(r); }
    return m;
  };
  const restByArea = byArea(restaurants.rows);
  const pendingByArea = byArea(pending);

  const summary = [];
  const details = new Map();
  for (const a of areas) {
    const rest = restByArea.get(a.id) ?? [];
    const counts = {};
    let graded = 0, gradeA = 0, fresh = 0;
    for (const r of rest) {
      const ci = cuisineIndex.get(r.cuisine);
      counts[ci] = (counts[ci] ?? 0) + 1;
      if (r.grade) { graded += 1; if (r.grade === 'A') gradeA += 1; }
      if (r.isNew) fresh += 1;
    }
    const st = stationsFor(a);
    const c = crime.perArea.get(a.id) ?? { major: new Array(24).fill(0), petit: new Array(24).fill(0), byType: {} };
    const sum = (arr, from, to) => arr.slice(from, to).reduce((s, v) => s + v, 0);
    const sf = storefronts.byArea.get(a.id);
    const names = sf ? [...sf.names].sort((x, y) => y[1] - x[1]) : [];
    const name = names.length
      ? names.filter(([, n], i) => i === 0 || (i === 1 && n >= names[0][1] * 0.5)).map(([n]) => n).join(' / ')
      : null;
    const rentInfo = rent.byArea.get(a.id);
    const inc = income.byArea.get(a.id);
    const pend = pendingByArea.get(a.id) ?? [];

    summary.push({
      id: a.id,
      zips: a.zips,
      name,
      boro: a.boro,
      center: a.center.map((v) => round(v, 5)),
      km2: round(a.km2, 3),
      pop: a.pop,
      rent: rentInfo?.rent ?? null,
      rentYoY: rentInfo?.rentYoY ?? null,
      income: inc?.income ?? null,
      restaurants: rest.length,
      cuisines: counts,
      gradeA: graded >= 10 ? round(gradeA / graded, 3) : null,
      newPlaces: fresh,
      riders: st.reduce((s, x) => s + x.share, 0),
      stations: st.length,
      majorCrime: sum(c.major, 12, 24),
      majorCrimePrev: sum(c.major, 0, 12),
      petitLarceny: sum(c.petit, 12, 24),
      storefronts: sf?.total ?? 0,
      vacant: sf?.vacant ?? 0,
      pending: pend.length,
      outdoor: outdoor.get(a.id) ?? 0,
      congestionZone: CONGESTION_ZONE_ZIPS.has(a.id),
    });

    details.set(a.id, {
      id: a.id,
      rentSeries: rentInfo?.series ?? [],
      crimeMonths: crime.months,
      majorCrime: c.major,
      petitLarceny: c.petit,
      crimeByType: Object.entries(MAJOR_FELONIES).map(([ky, label]) => ({ label, prev: c.byType[ky]?.[0] ?? 0, cur: c.byType[ky]?.[1] ?? 0 })),
      stations: st.slice(0, 8).map((s) => ({ name: s.name, daily: s.daily, share: s.share, inside: s.inside })),
      pending: pend.sort((x, y) => y.received.localeCompare(x.received)).slice(0, 25).map(({ name: n, type, received }) => ({ name: n, type, received })),
      // [name, cuisine index, lon, lat, grade, new?]
      restaurants: rest.sort((x, y) => x.name.localeCompare(y.name))
        .map((r) => [r.name, cuisineIndex.get(r.cuisine), r.lon && round(r.lon, 5), r.lat && round(r.lat, 5), r.grade ?? '', r.isNew ? 1 : 0]),
    });
  }

  // Several ZIP areas can share a neighbourhood name; add the ZIP so each title is unique.
  const nameCount = new Map();
  for (const a of summary) if (a.name) nameCount.set(a.name, (nameCount.get(a.name) ?? 0) + 1);
  for (const a of summary) if (a.name && nameCount.get(a.name) > 1) a.name = `${a.name} (${a.id})`;

  const geo = areas.map((a) => ({
    id: a.id,
    // 25 m tolerance; specks under 0.03 km² are dropped unless they are the whole area.
    polygons: simplifyPolygons(a.polygons, 25, 30_000).map((poly) => poly.map((ring) => ring.map(([x, y]) => [round(x, 5), round(y, 5)]))),
  }));

  const meta = {
    generatedAt: new Date().toISOString(),
    city: 'New York City',
    cuisines,
    periods: {
      crime: { from: crime.months[12], to: crime.months[23], prevFrom: crime.months[0], prevTo: crime.months[11] },
      ridership: ridership.month,
      rent: rent.asOf,
      incomeTaxYear: income.taxYear,
      storefrontYear: storefronts.year,
      restaurants: restaurants.asOf,
    },
    stationReachM: STATION_REACH_M,
    sources: [
      { id: 'restaurants', name: 'DOHMH New York City Restaurant Inspection Results', publisher: 'NYC Department of Health and Mental Hygiene', url: 'https://data.cityofnewyork.us/d/43nn-pn8j', asOf: restaurants.asOf },
      { id: 'crime', name: 'NYPD Complaint Data (Historic and Current Year To Date)', publisher: 'New York City Police Department', url: 'https://data.cityofnewyork.us/d/5uac-w243', asOf: crime.asOf },
      { id: 'rent', name: 'Zillow Observed Rent Index (ZORI), by ZIP code', publisher: 'Zillow Research', url: 'https://www.zillow.com/research/data/', asOf: rent.asOf },
      { id: 'ridership', name: 'MTA Subway Hourly Ridership', publisher: 'Metropolitan Transportation Authority', url: 'https://data.ny.gov/d/5wq4-mkjj', asOf: ridership.month },
      { id: 'income', name: 'Individual Income Tax ZIP Code Data', publisher: 'IRS Statistics of Income', url: 'https://www.irs.gov/statistics/soi-tax-stats-individual-income-tax-statistics-zip-code-data-soi', asOf: String(income.taxYear) },
      { id: 'storefronts', name: 'Storefronts Reported Vacant or Not', publisher: 'NYC Department of Finance', url: 'https://data.cityofnewyork.us/d/92iy-9c3n', asOf: storefronts.year },
      { id: 'licences', name: 'Current SLA Pending Licenses', publisher: 'New York State Liquor Authority', url: 'https://data.ny.gov/d/f8i8-k2gm', asOf: new Date().toISOString().slice(0, 10) },
      { id: 'outdoor', name: 'Dining Out NYC Locations', publisher: 'NYC Department of Transportation', url: 'https://data.cityofnewyork.us/d/fpeh-f7ci', asOf: new Date().toISOString().slice(0, 10) },
      { id: 'rules', name: 'City Record Online, Agency Rules', publisher: 'NYC Department of Citywide Administrative Services', url: 'https://data.cityofnewyork.us/d/dg92-zbpx', asOf: rules[0]?.date ?? null },
      { id: 'areas', name: 'Modified ZIP Code Tabulation Areas (MODZCTA)', publisher: 'NYC Department of Health and Mental Hygiene', url: 'https://data.cityofnewyork.us/d/pri4-ifjk', asOf: null },
    ],
  };

  const snapshot = { meta, areas: summary, geo, rules, details };
  const problems = validate(snapshot, { crimeMonthTotals: crime.monthTotals, restaurantTotal: restaurants.total });
  if (problems.length) {
    console.error('\nSnapshot rejected; nothing was written:\n - ' + problems.join('\n - '));
    process.exitCode = 1;
    return;
  }

  await rm(path.join(OUT_DIR, 'area'), { recursive: true, force: true });
  await mkdir(path.join(OUT_DIR, 'area'), { recursive: true });
  const write = (name, data) => writeFile(path.join(OUT_DIR, name), JSON.stringify(data));
  await Promise.all([
    write('meta.json', meta), write('areas.json', summary), write('geo.json', geo), write('rules.json', rules),
    ...[...details].map(([id, d]) => write(`area/${id}.json`, d)),
  ]);
  log(`done in ${Math.round((Date.now() - started) / 1000)}s: ${summary.length} areas, ${restaurants.rows.length} restaurants, `
    + `${crime.monthTotals.reduce((s, v) => s + v, 0)} complaints read (${crime.unplaced} major-crime rows without a usable location), `
    + `${ridership.stations.length} stations, ${rules.length} rules`);
}

main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(cleanup);
