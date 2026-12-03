import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dataset } from '../lib/types';
import { FACTORS, cityStats, findCuisine, scoreAreas, peopleAround } from '../lib/score';
import { cautions, extras, factorText, reasons, verdict } from '../lib/insights';
import { hrefFor, type ViewState } from '../lib/state';
import { loadAreaDetail, useLoad } from '../lib/data';
import { about, dateLabel, monthLabel, monthShort, num, pct, plural, usd } from '../lib/format';
import { pluralOf } from '../lib/cuisines';
import { CONGESTION_URL, NEXT_STEPS } from '../lib/links';
import { Meter } from '../components/Meter';
import { LineChart } from '../components/LineChart';
import { AreaDots } from '../components/AreaDots';
import { BarList } from '../components/BarList';
import { areaTitle, areaWhere } from '../components/AreaName';

interface Props { data: Dataset; state: ViewState; navigate: (s: ViewState, opts?: { replace?: boolean }) => void }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function AreaPage({ data, state, navigate }: Props) {
  const { meta, areas, shapes, rules } = data;
  const found = findCuisine(meta, state.cuisine);
  const cuisine = found?.cuisine ?? null;
  const city = useMemo(() => cityStats(areas), [areas]);
  const scored = useMemo(() => scoreAreas(areas, found?.index ?? null, state.weights), [areas, found?.index, state.weights]);
  const s = scored.find((x) => x.area.id === state.area);
  const [detail, retry] = useLoad(state.area ?? '', (signal) => loadAreaDetail(state.area ?? '', signal));
  const heading = useRef<HTMLHeadingElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { heading.current?.focus(); window.scrollTo(0, 0); }, [state.area]);
  useEffect(() => { if (s) document.title = `${areaTitle(s.area)} (${s.area.id}) · Business Scope`; }, [s]);

  const backState: ViewState = { ...state, view: 'results', area: null };
  const back = (e: React.MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); navigate(backState); };

  if (!s) {
    return (
      <section className="card">
        <h1 ref={heading} tabIndex={-1}>We could not find that area</h1>
        <p>ZIP {state.area} is not one of New York City’s ZIP areas.</p>
        <p><a href={hrefFor(backState)} onClick={back}>← Back to the results</a></p>
      </section>
    );
  }

  const a = s.area;
  const kind = pluralOf(cuisine);
  const why = [...reasons(s, city, cuisine), ...extras(s)];
  const watch = cautions(s, city, cuisine, 8);
  const shape = shapes.find((x) => x.id === a.id);
  const vacancy = a.storefronts >= 20 ? a.vacant / a.storefronts : null;
  const topCuisines = Object.entries(a.cuisines)
    .map(([i, n]) => ({ c: meta.cuisines[Number(i)], n }))
    .filter((x) => x.c && !/^other$/i.test(x.c.label))
    .sort((x, y) => y.n - x.n);
  const bars = topCuisines.slice(0, 8).map((x) => ({ label: x.c!.label, value: x.n, highlight: x.c!.id === cuisine?.id }));
  if (cuisine && !bars.some((b) => b.highlight)) bars.push({ label: cuisine.label, value: s.rivals, highlight: true });

  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 4000); } catch { setCopied(false); }
  };

  return (
    <article className="area-page">
      <p className="no-print"><a href={hrefFor(backState)} onClick={back}>← Back to the results</a></p>

      <header className="area-head">
        <div>
          <p className="eyebrow">{cuisine ? `Plan for ${kind}` : 'Restaurant plan'} · rank {s.rank} of {scored.length}</p>
          <h1 ref={heading} tabIndex={-1}>{areaTitle(a)}</h1>
          <p className="lead">{areaWhere(a)}. {verdict(s, scored.length)}.</p>
          <p className="actions no-print">
            <button type="button" className="button" onClick={() => window.print()}>Print or save this plan</button>
            <button type="button" className="button button-quiet" onClick={copy}>Copy the link</button>
            <span role="status" className="muted">{copied ? 'Link copied.' : ''}</span>
          </p>
        </div>
        <div className="match match-large" role="img" aria-label={`Match ${s.match} out of 100`}>
          <span className="match-value" aria-hidden="true">{s.match}</span>
          <span className="match-label" aria-hidden="true">match out of 100</span>
        </div>
      </header>

      <div className="two-col">
        <section className="card" aria-labelledby="why-title">
          <h2 id="why-title">Why it fits</h2>
          {why.length ? (
            <ul className="points">{why.map((r) => <li key={r.key} className="point-good"><span className="point-mark" aria-hidden="true">✓</span><span>{r.text}</span></li>)}</ul>
          ) : <p>Nothing stands out here. It is close to average on every measure.</p>}
        </section>
        <section className="card" aria-labelledby="watch-title">
          <h2 id="watch-title">Watch out for</h2>
          {watch.length ? (
            <ul className="points">{watch.map((r) => (
              <li key={r.key} className="point-watch"><span className="point-mark" aria-hidden="true">!</span>
                <span>{r.text}{r.key === 'congestion' && <> (<a href={CONGESTION_URL} target="_blank" rel="noreferrer">current tolls on mta.info</a>)</>}</span>
              </li>
            ))}</ul>
          ) : <p>No warning signs in the data. Still visit in person before you sign anything.</p>}
        </section>
      </div>

      <section className="card" aria-labelledby="score-title">
        <h2 id="score-title">How the score adds up</h2>
        <p className="muted">Each bar shows how this area compares with the rest of the city. 50 is the middle; 100 is the best.</p>
        <div className="meters">
          {FACTORS.map((f) => <Meter key={f} factor={f} value={s.factors[f]} detail={s.factors[f] == null ? 'No data for this area.' : `${factorText(f, s, city, cuisine, s.factors[f]! >= 50)}.`} />)}
        </div>
      </section>

      <section aria-labelledby="numbers-title">
        <h2 id="numbers-title">Key numbers</h2>
        <dl className="tiles-stats">
          <div className="stat"><dt>Typical rent</dt><dd><span className="stat-value">{a.rent == null ? 'No data' : usd(a.rent)}</span> <span className="stat-note">{a.rent == null ? 'Zillow does not publish a rent index here.' : <>a month for a home; {s.rentVsCity != null && Math.abs(s.rentVsCity) >= 0.03 ? `${pct(s.rentVsCity)} ${s.rentVsCity < 0 ? 'below' : 'above'} the city median` : 'close to the city median'}{a.rentYoY != null ? `, ${a.rentYoY >= 0 ? 'up' : 'down'} ${pct(a.rentYoY)} in a year` : ''}</>}</span></dd></div>
          <div className="stat"><dt>People around each day</dt><dd><span className="stat-value">{about(peopleAround(a))}</span> <span className="stat-note">{about(a.pop)} residents{a.riders > 0 ? ` and about ${about(a.riders)} subway riders (this area’s share of ${plural(a.stations, 'nearby station')})` : '; no subway station within a short walk'}</span></dd></div>
          <div className="stat"><dt>Average income</dt><dd><span className="stat-value">{a.income == null ? 'No data' : usd(a.income)}</span> <span className="stat-note">per tax return ({meta.periods.incomeTaxYear}); city median {usd(city.medianIncome)}</span></dd></div>
          <div className="stat"><dt>{cap(kind)} here</dt><dd><span className="stat-value">{num(s.rivals)}</span> <span className="stat-note">out of {plural(a.restaurants, 'restaurant')}{a.gradeA != null ? `; ${pct(a.gradeA)} of graded places hold an A` : ''}</span></dd></div>
          <div className="stat"><dt>Major crimes, past year</dt><dd><span className="stat-value">{num(a.majorCrime)}</span> <span className="stat-note">{s.crimeChange == null ? 'too few to show a trend' : Math.abs(s.crimeChange) < 0.02 ? 'about the same as the year before' : `${s.crimeChange < 0 ? 'down' : 'up'} ${pct(s.crimeChange)} from ${num(a.majorCrimePrev)} the year before`}</span></dd></div>
          <div className="stat"><dt>Empty storefronts</dt><dd><span className="stat-value">{vacancy == null ? 'No data' : pct(vacancy)}</span> <span className="stat-note">{vacancy == null ? 'Too few storefronts reported.' : `${num(a.vacant)} of ${num(a.storefronts)} storefronts were vacant at the end of ${meta.periods.storefrontYear}. More empty space can mean more room to negotiate.`}</span></dd></div>
          <div className="stat"><dt>New places opening</dt><dd><span className="stat-value">{num(a.newPlaces)}</span> <span className="stat-note">registered with the Health Department and waiting for a first inspection</span></dd></div>
          <div className="stat"><dt>Liquor licences pending</dt><dd><span className="stat-value">{num(a.pending)}</span> <span className="stat-note">bars and restaurants applying now; {plural(a.outdoor, 'outdoor dining licence')} in the area</span></dd></div>
        </dl>
      </section>

      {detail.status === 'loading' && <p role="status" className="card">Loading the detailed figures…</p>}
      {detail.status === 'error' && (
        <div className="card" role="alert"><p>The detailed figures did not load.</p><button type="button" className="button" onClick={retry}>Try again</button></div>
      )}
      {detail.status === 'ready' && (() => {
        const d = detail.data;
        const cur = d.majorCrime.slice(12), prev = d.majorCrime.slice(0, 12);
        const months = d.crimeMonths.slice(12);
        const rivalsHere = found ? d.restaurants.filter((r) => r[1] === found.index) : [];
        return (
          <>
            <div className="two-col">
              {d.rentSeries.length >= 6 && (
                <section className="card">
                  <LineChart
                    title="Typical monthly rent"
                    summary={`Rent went from ${usd(d.rentSeries[0]![1])} in ${monthLabel(d.rentSeries[0]![0])} to ${usd(d.rentSeries.at(-1)![1])} in ${monthLabel(d.rentSeries.at(-1)![0])}.`}
                    labels={d.rentSeries.map(([m]) => monthLabel(m))}
                    tickEvery={Math.max(1, Math.ceil(d.rentSeries.length / 4))}
                    series={[{ name: 'Rent', values: d.rentSeries.map(([, v]) => v), tone: 'primary' }]}
                    format={usd}
                  />
                  <p className="muted small">Zillow Observed Rent Index for homes. Shop rents are not published, so this is a stand-in for what space costs here.</p>
                </section>
              )}
              <section className="card">
                <LineChart
                  title="Major crimes each month"
                  summary={`${num(a.majorCrime)} major crimes in the past year, ${num(a.majorCrimePrev)} the year before.`}
                  labels={months.map(monthShort)}
                  tickEvery={2}
                  zeroBased
                  series={[
                    { name: `${monthLabel(months[0]!)} to ${monthLabel(months[11]!)}`, values: cur, tone: 'primary' },
                    { name: 'The 12 months before', values: prev, tone: 'muted' },
                  ]}
                  format={num}
                />
                <table className="data-table compact">
                  <caption>By type, past year against the year before</caption>
                  <thead><tr><th scope="col">Crime</th><th scope="col">Past year</th><th scope="col">Year before</th></tr></thead>
                  <tbody>
                    {d.crimeByType.filter((t) => t.cur + t.prev > 0).sort((x, y) => y.cur - x.cur).map((t) => <tr key={t.label}><th scope="row">{t.label}</th><td>{num(t.cur)}</td><td>{num(t.prev)}</td></tr>)}
                    <tr><th scope="row">Shoplifting and other petty theft</th><td>{num(d.petitLarceny.slice(12).reduce((x, y) => x + y, 0))}</td><td>{num(d.petitLarceny.slice(0, 12).reduce((x, y) => x + y, 0))}</td></tr>
                  </tbody>
                </table>
              </section>
            </div>

            <section className="card" aria-labelledby="rivals-title">
              <h2 id="rivals-title">Who is already here</h2>
              <div className="two-col">
                <div>
                  <h3>Most common kinds of food</h3>
                  <BarList bars={bars} caption="Restaurants in this area by kind of food" unit="Restaurants" />
                  {cuisine && (
                    <>
                      <h3>{cap(kind)} you would compete with ({rivalsHere.length})</h3>
                      {rivalsHere.length ? (
                        <ul className="name-list">
                          {rivalsHere.slice(0, 40).map((r, i) => <li key={i}>{r[0]}{r[4] ? <span className="muted"> · grade {r[4]}</span> : r[5] ? <span className="muted"> · new</span> : null}</li>)}
                        </ul>
                      ) : <p>None yet. Ask yourself why: an open field, or not enough demand? Talk to people who live here.</p>}
                      {rivalsHere.length > 40 && <p className="muted">and {rivalsHere.length - 40} more.</p>}
                    </>
                  )}
                </div>
                {shape && <AreaDots shape={shape} restaurants={d.restaurants} cuisineIndex={found?.index ?? null} rivalLabel={cap(kind)} />}
              </div>
            </section>

            <div className="two-col">
              <section className="card" aria-labelledby="subway-title">
                <h2 id="subway-title">Subway stations nearby</h2>
                {d.stations.length ? (
                  <BarList
                    bars={[...d.stations].sort((x, y) => y.daily - x.daily).map((st) => ({ label: st.name, value: st.daily, note: st.inside ? '' : '(just outside the area)' }))}
                    caption="Average riders entering each day" unit="Riders a day"
                  />
                ) : <p>No station inside the area or within {meta.stationReachM} metres of it. Customers will mostly be locals, drivers and bus riders.</p>}
                <p className="muted small">Average riders entering each station a day in {monthLabel(meta.periods.ridership, true)}. A station close to several areas is shared between them in the score.</p>
              </section>
              <section className="card" aria-labelledby="pending-title">
                <h2 id="pending-title">Coming soon nearby</h2>
                {d.pending.length ? (
                  <>
                    <p>These businesses have applied for a liquor licence here. Some will be your new neighbours.</p>
                    <ul className="name-list">{d.pending.slice(0, 12).map((p, i) => <li key={i}>{p.name}<span className="muted"> · {p.type}{p.received ? ` · applied ${dateLabel(p.received)}` : ''}</span></li>)}</ul>
                  </>
                ) : <p>No bars or restaurants here are waiting on a liquor licence right now.</p>}
              </section>
            </div>
          </>
        );
      })()}

      <section className="card" aria-labelledby="rules-title">
        <h2 id="rules-title">Rule changes to know about</h2>
        <p className="muted">Recent city rule notices that touch restaurants, newest first. These apply across the city.</p>
        <ul className="rules">
          {rules.slice(0, 8).map((r) => (
            <li key={r.id}>
              <span className={`tag tag-${r.kind}`}>{r.kind === 'proposed' ? 'Proposed' : 'Notice'}</span>
              <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a>
              <span className="muted"> · {r.agency} · {dateLabel(r.date)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="next-title">
        <h2 id="next-title">Your next steps</h2>
        <ol className="steps">
          {NEXT_STEPS.map((n) => (
            <li key={n.title}><strong>{n.title}{/[?!.]$/.test(n.title) ? '' : '.'}</strong> {n.text}{n.url && <> <a href={n.url} target="_blank" rel="noreferrer">{n.site}</a></>}</li>
          ))}
        </ol>
      </section>

      <p className="muted small">
        This plan is a starting point built from public data, not professional advice. Figures cover ZIP area {a.id}
        {a.zips.length > 1 ? ` (ZIP codes ${a.zips.join(', ')})` : ''}. <a href={hrefFor({ ...state, view: 'about', area: null })} onClick={(e) => { e.preventDefault(); navigate({ ...state, view: 'about', area: null }); }}>How the score works and where the data comes from</a>.
      </p>
    </article>
  );
}
