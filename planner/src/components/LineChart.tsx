// A small line chart: one or two series over evenly spaced labels, with a
// crosshair tooltip and a table view of the same numbers.
import { useEffect, useId, useMemo, useRef, useState } from 'react';

export interface Series { name: string; values: (number | null)[]; tone: 'primary' | 'muted' }

interface Props {
  title: string;
  /** One sentence describing the chart for screen readers. */
  summary: string;
  labels: string[];
  /** Longer labels for the tooltip and table; defaults to labels. */
  fullLabels?: string[];
  series: Series[];
  format: (n: number) => string;
  /** Label every nth tick on the x axis. */
  tickEvery?: number;
  zeroBased?: boolean;
  height?: number;
}

function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.999; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

function useWidth(fallback: number): [React.RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => { if (entry) setWidth(Math.max(260, Math.round(entry.contentRect.width))); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

export function LineChart({ title, summary, labels, fullLabels = labels, series, format, tickEvery = 1, zeroBased = false, height = 220 }: Props) {
  const [ref, width] = useWidth(600);
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();
  const summaryId = useId();

  const m = { top: 12, right: 16, bottom: 26, left: 48 };
  const innerW = width - m.left - m.right;
  const innerH = height - m.top - m.bottom;
  const n = labels.length;

  const { ticks, y } = useMemo(() => {
    const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
    const lo = zeroBased ? 0 : Math.min(...all);
    const hi = Math.max(...all);
    const ticks = niceTicks(lo, hi);
    const t0 = ticks[0]!, t1 = ticks[ticks.length - 1]!;
    return { ticks, y: (v: number) => m.top + innerH - ((v - t0) / (t1 - t0)) * innerH };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, zeroBased, innerH]);
  const x = (i: number) => m.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);

  const pathOf = (values: (number | null)[]) => {
    let d = '', pen = false;
    values.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const lastIndex = (values: (number | null)[]) => { for (let i = values.length - 1; i >= 0; i -= 1) if (values[i] != null) return i; return -1; };

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - box.left) / box.width;
    setHover(Math.max(0, Math.min(n - 1, Math.round(ratio * (n - 1)))));
  };
  const tipLeft = hover == null ? 0 : x(hover);
  const flip = tipLeft > width * 0.6;

  return (
    <figure className="chart">
      <figcaption className="chart-head">
        <span id={titleId} className="chart-title">{title}</span>
        <button type="button" className="link-button" aria-pressed={asTable} onClick={() => setAsTable((v) => !v)}>
          {asTable ? 'Show chart' : 'Show as table'}
        </button>
      </figcaption>
      {series.length > 1 && (
        <ul className="legend" aria-hidden={asTable ? undefined : 'true'}>
          {series.map((s) => <li key={s.name}><i className={`key key-${s.tone}`} />{s.name}</li>)}
        </ul>
      )}
      {asTable ? (
        <div className="table-scroll">
          <table className="data-table">
            <caption className="sr-only">{title}</caption>
            <thead><tr><th scope="col">Month</th>{series.map((s) => <th key={s.name} scope="col">{s.name}</th>)}</tr></thead>
            <tbody>
              {labels.map((_, i) => (
                <tr key={i}><th scope="row">{series.length > 1 ? labels[i] : fullLabels[i]}</th>{series.map((s) => <td key={s.name}>{s.values[i] == null ? '–' : format(s.values[i]!)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart-plot" ref={ref}>
          <p id={summaryId} className="sr-only">{summary}</p>
          <svg width={width} height={height} role="img" aria-labelledby={titleId} aria-describedby={summaryId}>
            {ticks.map((t) => (
              <g key={t}>
                <line className="grid" x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} />
                <text className="tick" x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end">{format(t)}</text>
              </g>
            ))}
            {labels.map((l, i) => (i % tickEvery === 0 ? (
              <text key={i} className="tick" x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{l}</text>
            ) : null))}
            {hover != null && <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={m.top} y2={m.top + innerH} />}
            {[...series].sort((a) => (a.tone === 'muted' ? -1 : 1)).map((s) => {
              const li = lastIndex(s.values);
              return (
                <g key={s.name} className={`line-${s.tone}`}>
                  <path className="line" d={pathOf(s.values)} />
                  {li >= 0 && <circle className="dot" cx={x(li)} cy={y(s.values[li]!)} r="4.5" />}
                  {hover != null && s.values[hover] != null && <circle className="dot" cx={x(hover)} cy={y(s.values[hover]!)} r="4.5" />}
                </g>
              );
            })}
            <rect className="hit" x={m.left} y={m.top} width={innerW} height={innerH} onPointerMove={onMove} onPointerLeave={() => setHover(null)} />
          </svg>
          {hover != null && (
            <div className={`tooltip chart-tip${flip ? ' is-flipped' : ''}`} style={{ left: tipLeft, top: m.top }}>
              <strong>{series.length > 1 ? labels[hover] : fullLabels[hover]}</strong>
              {series.map((s) => (
                <span key={s.name} className="tooltip-row">
                  {series.length > 1 && <i className={`key key-${s.tone}`} />}
                  <span className="tooltip-value">{s.values[hover] == null ? 'No data' : format(s.values[hover]!)}</span>
                  {series.length > 1 && <span>{s.name}</span>}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
