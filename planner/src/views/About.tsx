import { useEffect, useRef } from 'react';
import type { Dataset } from '../lib/types';
import { FACTORS, FACTOR_LABEL, PRIORITIES, PRIORITY_IDS } from '../lib/score';
import { dateLabel, monthLabel } from '../lib/format';

const MEASURE: Record<(typeof FACTORS)[number], string> = {
  customers: 'Residents plus average daily subway riders at stations inside the area or within 400 metres, per square kilometre.',
  spending: 'Adjusted gross income per tax return, from IRS ZIP code statistics.',
  competition: 'Restaurants of your kind compared with how many an area with that many people would have at the citywide rate. Fewer than expected scores higher.',
  rent: 'Zillow Observed Rent Index for the ZIP code. Lower rent scores higher.',
  safety: 'The seven major felonies NYPD reports (murder, rape, robbery, felony assault, burglary, grand larceny, vehicle theft) over the past 12 months, per person around. Fewer scores higher.',
};

const asOf = (s: string | null): string => (!s ? '' : /^\d{4}-\d{2}-\d{2}$/.test(s) ? dateLabel(s) : /^\d{4}-\d{2}$/.test(s) ? monthLabel(s, true) : s);

export function About({ data }: { data: Dataset }) {
  const { meta, areas } = data;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); window.scrollTo(0, 0); document.title = 'How it works · Business Scope'; }, []);
  return (
    <article className="prose">
      <h1 ref={heading} tabIndex={-1}>How it works</h1>
      <p className="lead">
        Business Scope ranks New York City’s {areas.length} ZIP areas for a restaurant you describe. It uses only public
        data, shows the numbers behind every claim, and runs entirely in your browser: nothing you choose is sent anywhere.
      </p>

      <h2>The score</h2>
      <p>
        Every area gets five scores from 0 to 100. A score is the share of areas this one beats on that measure, so 80
        always means “better than 80% of the city”. The match is their weighted average.
      </p>
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr><th scope="col">Score</th><th scope="col">What is measured</th>{PRIORITY_IDS.map((p) => <th key={p} scope="col">{PRIORITIES[p].label}</th>)}</tr></thead>
          <tbody>
            {FACTORS.map((f) => (
              <tr key={f}><th scope="row">{FACTOR_LABEL[f]}</th><td>{MEASURE[f]}</td>{PRIORITY_IDS.map((p) => <td key={p}>{PRIORITIES[p].weights[f]}%</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        The last five columns are the weights used by each answer to “What matters most to you?”. You can also set your
        own. When an area has no data for a measure, that measure is left out and the others are scaled up, so a gap in
        the data neither helps nor hurts.
      </p>

      <h2>What it cannot tell you</h2>
      <ul>
        <li><strong>Shop rents are not public.</strong> Home rents stand in for them. They move together across neighborhoods, but a corner on a busy avenue costs far more than a side street in the same ZIP.</li>
        <li><strong>A ZIP area is big.</strong> One block can be nothing like the next. Use the ranking to decide where to look, then walk the streets.</li>
        <li><strong>Foot traffic is estimated</strong> from residents and subway entries. It misses buses, cars, tourists on foot and office workers who arrive another way.</li>
        <li><strong>Crime is counted where it was reported</strong> and divided by the people around on a typical day, which is itself an estimate.</li>
        <li><strong>Few rivals can mean little demand.</strong> The competition score cannot tell an open field from a place nobody wants that food.</li>
        <li>Population comes from the city’s ZIP area file and is several years old.</li>
      </ul>

      <h2>Where the data comes from</h2>
      <p>Snapshot built {dateLabel(meta.generatedAt)}. A scheduled job rebuilds it every week and refuses to publish if any source looks incomplete.</p>
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr><th scope="col">Data</th><th scope="col">Publisher</th><th scope="col">Up to</th></tr></thead>
          <tbody>
            {meta.sources.map((s) => (
              <tr key={s.id}><th scope="row"><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></th><td>{s.publisher}</td><td>{asOf(s.asOf)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">
        Rent data provided by Zillow through the Zillow Research data page. City and state datasets are published as open data
        by their agencies. This site is not affiliated with any of them.
      </p>
    </article>
  );
}
