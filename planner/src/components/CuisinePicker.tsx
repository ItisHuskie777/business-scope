// Step one: what will you serve? Big tiles for the common answers and a plain
// native menu for everything else, so it works the same with touch, mouse,
// keyboard and a screen reader.
import { useId } from 'react';
import type { Meta } from '../lib/types';
import { emojiOf, featuredCuisines, selectableCuisines, shortLabel } from '../lib/cuisines';

interface Props {
  meta: Meta;
  value: string | null;
  /** null means "any kind of restaurant". */
  onPick: (cuisineId: string | null) => void;
  /** True once a choice has been made, so "any" can be shown as selected. */
  chosen: boolean;
}

export function CuisinePicker({ meta, value, onPick, chosen }: Props) {
  const selectId = useId();
  const featured = featuredCuisines(meta);
  const inTiles = value != null && featured.some((c) => c.id === value);
  return (
    <div className="picker">
      <ul className="tiles">
        {featured.map((c) => (
          <li key={c.id}>
            <button type="button" className="tile" aria-pressed={value === c.id} onClick={() => onPick(c.id)}>
              <span className="tile-emoji" aria-hidden="true">{emojiOf(c.id)}</span>
              <span className="tile-label">{shortLabel(c)}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="tile" aria-pressed={chosen && value == null} onClick={() => onPick(null)}>
            <span className="tile-emoji" aria-hidden="true">🍴</span>
            <span className="tile-label">Not sure yet</span>
          </button>
        </li>
      </ul>
      <div className="picker-more">
        <label htmlFor={selectId}>Something else?</label>
        <select
          id={selectId}
          value={inTiles || value == null ? '' : value}
          onChange={(e) => { if (e.target.value) onPick(e.target.value); }}
        >
          <option value="">Choose from all {selectableCuisines(meta).length} kinds of food…</option>
          {selectableCuisines(meta).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>
    </div>
  );
}
