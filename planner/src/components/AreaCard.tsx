import type { Cuisine } from '../lib/types';
import type { CityStats, Scored } from '../lib/score';
import { cautions, reasons } from '../lib/insights';
import { pct } from '../lib/format';
import { areaTitle, areaWhere } from './AreaName';

interface Props {
  scored: Scored;
  /** Position in the list being shown (differs from the citywide rank when a borough is chosen). */
  position: number;
  city: CityStats;
  cuisine: Cuisine | null;
  href: string;
  active: boolean;
  onOpen: () => void;
  onHover: (on: boolean) => void;
}

export function AreaCard({ scored, position, city, cuisine, href, active, onOpen, onHover }: Props) {
  const a = scored.area;
  const why = reasons(scored, city, cuisine);
  const watch = cautions(scored, city, cuisine, 2);
  return (
    <li
      className={`card area-card${active ? ' is-active' : ''}`}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
    >
      <div className="area-card-head">
        <span className="rank" aria-hidden="true">{position}</span>
        <div className="area-card-title">
          <h3>
            <a
              href={href}
              onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); onOpen(); }}
              onFocus={() => onHover(true)}
              onBlur={() => onHover(false)}
            >
              <span className="sr-only">Number {position}: </span>{areaTitle(a)}
            </a>
          </h3>
          <p className="muted">{areaWhere(a)}</p>
        </div>
        <div className="match" role="img" aria-label={`Match ${scored.match} out of 100`}>
          <span className="match-value" aria-hidden="true">{scored.match}</span>
          <span className="match-label" aria-hidden="true">match</span>
        </div>
      </div>

      {(scored.goodValue || (scored.rentVsCity != null && scored.rentVsCity <= -0.05)) && (
        <p className="badges">
          {scored.goodValue && <span className="badge badge-value">★ Good value: busy, and rent {pct(scored.rentVsCity ?? 0)} below the city median</span>}
          {!scored.goodValue && scored.rentVsCity != null && scored.rentVsCity <= -0.05 && (
            <span className="badge">Rent {pct(scored.rentVsCity)} below the city median</span>
          )}
        </p>
      )}

      <ul className="points">
        {why.map((r) => <li key={r.key} className="point-good"><span className="point-mark" aria-hidden="true">✓</span><span><span className="sr-only">Good: </span>{r.text}</span></li>)}
        {watch.map((r) => <li key={r.key} className="point-watch"><span className="point-mark" aria-hidden="true">!</span><span><span className="sr-only">Watch out: </span>{r.text}</span></li>)}
      </ul>
      <p className="card-more" aria-hidden="true">See the full plan →</p>
    </li>
  );
}
