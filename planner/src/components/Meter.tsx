// A 0-100 factor score as a labelled bar. The number is always printed, so the
// bar's colour and length never carry the value alone.
import { FACTOR_LABEL, type FactorId } from '../lib/score';

const WORD = (v: number) => (v >= 80 ? 'Excellent' : v >= 62 ? 'Good' : v > 35 ? 'Average' : v > 15 ? 'Weak' : 'Poor');

export function Meter({ factor, value, detail }: { factor: FactorId; value: number | null; detail?: string }) {
  return (
    <div className="meter">
      <div className="meter-head">
        <span className="meter-label">{FACTOR_LABEL[factor]}</span>
        <span className="meter-value">{value == null ? 'No data' : `${WORD(value)} · ${Math.round(value)}`}</span>
      </div>
      <div className="meter-track" role="presentation">
        {value != null && <div className="meter-fill" style={{ width: `${Math.max(2, value)}%` }} />}
      </div>
      {detail && <p className="meter-detail">{detail}</p>}
    </div>
  );
}
