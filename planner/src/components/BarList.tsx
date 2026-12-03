// Horizontal bars for a short ranked list, with the value printed at the tip.
export interface Bar { label: string; value: number; note?: string; highlight?: boolean }

export function BarList({ bars, caption, unit }: { bars: Bar[]; caption: string; unit: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <table className="bars">
      <caption className="sr-only">{caption}</caption>
      <thead className="sr-only"><tr><th scope="col">Name</th><th scope="col">{unit}</th></tr></thead>
      <tbody>
        {bars.map((b) => (
          <tr key={b.label} className={b.highlight ? 'is-highlight' : undefined}>
            <th scope="row">{b.label}{b.highlight && <span className="sr-only"> (your choice)</span>}</th>
            <td>
              <span className="bar-track" aria-hidden="true"><span className="bar-fill" style={{ width: `${(b.value / max) * 100}%` }} /></span>
              <span className="bar-value">{b.value.toLocaleString('en-US')}{b.note ? <span className="muted"> {b.note}</span> : null}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
