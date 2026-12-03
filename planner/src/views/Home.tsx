import type { Dataset } from '../lib/types';
import { CuisinePicker } from '../components/CuisinePicker';
import { num, monthLabel } from '../lib/format';

export function Home({ data, onPick }: { data: Dataset; onPick: (cuisineId: string | null) => void }) {
  const { meta, areas } = data;
  const restaurants = areas.reduce((s, a) => s + a.restaurants, 0);
  return (
    <>
      <section className="hero">
        <p className="eyebrow">New York City · free · no sign-up</p>
        <h1>Find the best neighborhood to open your restaurant</h1>
        <p className="lead">
          Tell us what you will serve. We compare all {areas.length} New York City ZIP areas on rent, foot traffic,
          competition, local income and crime, and show you the best places to look, with the reasons.
        </p>
      </section>

      <section className="card step" aria-labelledby="step-1">
        <h2 id="step-1"><span className="step-number" aria-hidden="true">1</span>What will you serve?</h2>
        <p className="muted">Tap one. You can change it later.</p>
        <CuisinePicker meta={meta} value={null} chosen={false} onPick={onPick} />
      </section>

      <section className="how" aria-labelledby="how-title">
        <h2 id="how-title">How it works</h2>
        <ol className="how-steps">
          <li><strong>You pick the food.</strong> We count every place already serving it, block by block: {num(restaurants)} restaurants from city health inspections.</li>
          <li><strong>We score every area.</strong> People nearby, what they earn, how many rivals, what rent costs, and how safe the streets are.</li>
          <li><strong>You get a plan.</strong> The top areas, why they fit, what to watch out for, and the official next steps. Print it or share the link.</li>
        </ol>
        <p className="muted">
          Built only on public data, refreshed every week. Crime figures run to {monthLabel(meta.periods.crime.to, true)}; rent to {monthLabel(meta.periods.rent, true)}.
        </p>
      </section>
    </>
  );
}
