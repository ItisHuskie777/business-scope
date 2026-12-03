// "What matters most?" and "Which part of the city?": the two questions that
// re-rank the results. Both are radio groups, so arrow keys move between options.
import { useId } from 'react';
import { FACTORS, FACTOR_LABEL, PRIORITIES, PRIORITY_IDS, type FactorId, type PriorityId, type Weights } from '../lib/score';
import { BOROUGHS, type Borough } from '../lib/types';

interface Props {
  priority: PriorityId | 'custom';
  weights: Weights;
  borough: Borough | null;
  onPriority: (p: PriorityId) => void;
  onWeights: (w: Weights) => void;
  onBorough: (b: Borough | null) => void;
}

const ICON: Record<PriorityId, string> = { balanced: '⚖️', rent: '💵', busy: '🚶', open: '🎯', safe: '🛡️' };

export function Controls({ priority, weights, borough, onPriority, onWeights, onBorough }: Props) {
  const name = useId();
  const total = FACTORS.reduce((s, f) => s + weights[f], 0);
  return (
    <div className="controls">
      <fieldset className="choice-group">
        <legend>What matters most to you?</legend>
        <div className="choices">
          {PRIORITY_IDS.map((id) => (
            <label key={id} className="choice">
              <input type="radio" name={`${name}-p`} checked={priority === id} onChange={() => onPriority(id)} />
              <span className="choice-body">
                <span className="choice-icon" aria-hidden="true">{ICON[id]}</span>
                <span className="choice-label">{PRIORITIES[id].label}</span>
                <span className="choice-hint">{PRIORITIES[id].hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="choice-group">
        <legend>Which part of the city?</legend>
        <div className="chips">
          {[null, ...BOROUGHS].map((b) => (
            <label key={b ?? 'all'} className="chip">
              <input type="radio" name={`${name}-b`} checked={borough === b} onChange={() => onBorough(b)} />
              <span>{b ?? 'Anywhere'}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <details className="advanced" open={priority === 'custom' ? true : undefined}>
        <summary>Set your own mix{priority === 'custom' ? ' (in use)' : ''}</summary>
        <p className="muted">Slide to say how much each thing counts. The list updates as you move.</p>
        {FACTORS.map((f: FactorId) => (
          <label key={f} className="slider">
            <span className="slider-label">{FACTOR_LABEL[f]}</span>
            <input
              type="range" min={0} max={100} step={5} value={weights[f]}
              onChange={(e) => {
                const next = { ...weights, [f]: Number(e.target.value) };
                // All zeros would make every area score the same; ignore that last step.
                if (FACTORS.some((k) => next[k] > 0)) onWeights(next);
              }}
            />
            <span className="slider-value">{total ? Math.round((weights[f] / total) * 100) : 0}%</span>
          </label>
        ))}
      </details>
    </div>
  );
}
