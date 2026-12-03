import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dataset } from '../lib/types';
import { cityStats, findCuisine, scoreAreas, type PriorityId, type Weights } from '../lib/score';
import { hrefFor, type ViewState } from '../lib/state';
import { emojiOf, pluralOf } from '../lib/cuisines';
import { pct, usd } from '../lib/format';
import { CuisinePicker } from '../components/CuisinePicker';
import { Controls } from '../components/Controls';
import { AreaCard } from '../components/AreaCard';
import { CityMap } from '../components/CityMap';
import { areaTitle } from '../components/AreaName';
import { PRIORITIES } from '../lib/score';

const TOP = 10;

interface Props { data: Dataset; state: ViewState; navigate: (s: ViewState, opts?: { replace?: boolean }) => void }

export function Results({ data, state, navigate }: Props) {
  const { meta, areas, shapes } = data;
  const found = findCuisine(meta, state.cuisine);
  const cuisine = found?.cuisine ?? null;
  const [changing, setChanging] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const city = useMemo(() => cityStats(areas), [areas]);
  const scored = useMemo(() => scoreAreas(areas, found?.index ?? null, state.weights), [areas, found?.index, state.weights]);
  const visible = useMemo(() => (state.borough ? scored.filter((s) => s.area.boro === state.borough) : scored), [scored, state.borough]);
  const included = useMemo(() => new Set(visible.map((s) => s.area.id)), [visible]);
  const top = visible.slice(0, TOP);
  const rest = visible.slice(TOP);
  const valuePicks = visible.filter((s) => s.goodValue).slice(0, 3);

  // Move focus to the heading when the results first appear, so keyboard and
  // screen reader users land on the answer rather than at the top of the page.
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => { document.title = `Best areas for ${pluralOf(cuisine)} · Business Scope`; }, [cuisine]);

  const set = (patch: Partial<ViewState>, replace = true) => navigate({ ...state, view: 'results', ...patch }, { replace });
  const open = (id: string) => navigate({ ...state, view: 'area', area: id });
  const hrefOf = (id: string) => hrefFor({ ...state, view: 'area', area: id });
  const where = state.borough ?? 'New York City';
  const what = cuisine ? pluralOf(cuisine) : 'a new restaurant';

  return (
    <>
      <section className="results-head">
        <p className="eyebrow">Your results</p>
        <h1 ref={heading} tabIndex={-1}>
          <span aria-hidden="true">{emojiOf(cuisine?.id ?? null)} </span>
          Best areas in {where} for {what}
        </h1>
        <p className="lead">
          Ranked from {visible.length} ZIP areas. Number 1 is <strong>{top[0] ? areaTitle(top[0].area) : '—'}</strong>.{' '}
          <button type="button" className="link-button" aria-expanded={changing} onClick={() => setChanging((v) => !v)}>
            {changing ? 'Close' : 'Change the food'}
          </button>
        </p>
        {changing && (
          <div className="card">
            <CuisinePicker
              meta={meta} value={state.cuisine} chosen
              onPick={(id) => { setChanging(false); set({ cuisine: id }, false); }}
            />
          </div>
        )}
      </section>

      <Controls
        priority={state.priority}
        weights={state.weights}
        borough={state.borough}
        onPriority={(p: PriorityId) => set({ priority: p, weights: { ...PRIORITIES[p].weights } })}
        onWeights={(w: Weights) => set({ priority: 'custom', weights: w })}
        onBorough={(b) => set({ borough: b })}
      />

      <div className="results-body">
        <section aria-labelledby="list-title" className="results-list">
          <h2 id="list-title">Top {top.length} areas</h2>
          <p className="sr-only" role="status">
            {top[0] ? `Showing ${top.length} of ${visible.length} areas. Number 1 is ${areaTitle(top[0].area)} with a match of ${top[0].match}.` : 'No areas.'}
          </p>
          {valuePicks.length > 0 && (
            <div className="card value-picks" role="group" aria-labelledby="value-title">
              <h2 id="value-title"><span aria-hidden="true">★ </span>Best value: busy areas where rent is below average</h2>
              <ul>
                {valuePicks.map((s) => (
                  <li key={s.area.id}>
                    <a href={hrefOf(s.area.id)} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(s.area.id); }}>{areaTitle(s.area)}</a>
                    {' '}· {s.area.boro} · rent {pct(s.rentVsCity ?? 0)} below the city median ({usd(s.area.rent ?? 0)}) · match {s.match}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ol className="cards">
            {top.map((s, i) => (
              <AreaCard
                key={s.area.id} scored={s} position={i + 1} city={city} cuisine={cuisine}
                href={hrefOf(s.area.id)} active={hoverId === s.area.id}
                onOpen={() => open(s.area.id)} onHover={(on) => setHoverId(on ? s.area.id : null)}
              />
            ))}
          </ol>

          {rest.length > 0 && (
            <>
              <button type="button" className="button button-quiet" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Hide the rest' : `Show all ${visible.length} areas`}
              </button>
              {showAll && (
                <div className="table-scroll">
                  <table className="data-table rank-table">
                    <caption className="sr-only">Areas ranked {TOP + 1} to {visible.length}</caption>
                    <thead><tr><th scope="col">#</th><th scope="col">Area</th><th scope="col">Match</th><th scope="col">Rent</th><th scope="col">Rivals</th></tr></thead>
                    <tbody>
                      {rest.map((s, i) => (
                        <tr key={s.area.id}>
                          <td>{TOP + i + 1}</td>
                          <th scope="row">
                            <a href={hrefOf(s.area.id)} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(s.area.id); }}>{areaTitle(s.area)}</a>
                            <span className="muted"> · {s.area.boro} {s.area.id}</span>
                          </th>
                          <td>{s.match}</td>
                          <td>{s.area.rent == null ? '–' : usd(s.area.rent)}</td>
                          <td>{s.rivals}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>

        <aside className="results-map" aria-label="Map of match scores">
          <CityMap
            shapes={shapes} scored={scored} included={included} top={top.slice(0, 5)}
            activeId={hoverId} onHover={setHoverId} onSelect={open}
          />
          <p className="muted small">Numbers mark the top five. Tap an area to open its plan.</p>
        </aside>
      </div>
    </>
  );
}
