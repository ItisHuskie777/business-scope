// The city drawn as SVG: one outline per ZIP area, shaded by match score.
// It is a visual companion to the ranked list, which carries the same
// information as text, so the map itself is hidden from screen readers.
import { useMemo, useRef, useState } from 'react';
import type { AreaShape } from '../lib/types';
import type { Scored } from '../lib/score';
import { boundsOf, makeProjection, shapePath } from '../lib/project';
import { areaTitle } from './AreaName';

const STEPS = 7;
const WIDTH = 720;

interface Props {
  shapes: AreaShape[];
  scored: Scored[];
  /** Areas left out by the borough filter are drawn muted. */
  included: Set<string>;
  top: Scored[];
  activeId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

export function CityMap({ shapes, scored, included, top, activeId, onHover, onSelect }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; id: string } | null>(null);

  const { projection, paths } = useMemo(() => {
    const projection = makeProjection(boundsOf(shapes), WIDTH);
    return { projection, paths: shapes.map((s) => ({ id: s.id, d: shapePath(s, projection) })) };
  }, [shapes]);

  const byId = useMemo(() => new Map(scored.map((s) => [s.area.id, s])), [scored]);
  const { lo, hi } = useMemo(() => {
    const values = scored.filter((s) => included.has(s.area.id)).map((s) => s.match);
    return { lo: Math.min(...values), hi: Math.max(...values) };
  }, [scored, included]);
  const stepOf = (match: number) => (hi === lo ? STEPS : Math.min(STEPS, 1 + Math.floor(((match - lo) / (hi - lo)) * STEPS)));

  const move = (e: React.PointerEvent, id: string) => {
    const box = wrap.current?.getBoundingClientRect();
    if (!box) return;
    setTip({ x: e.clientX - box.left, y: e.clientY - box.top, id });
    onHover(id);
  };
  const leave = () => { setTip(null); onHover(null); };
  const tipArea = tip ? byId.get(tip.id) : null;

  return (
    <div className="map" ref={wrap} aria-hidden="true">
      <svg viewBox={`0 0 ${projection.width} ${projection.height}`} className="map-svg" onPointerLeave={leave}>
        {paths.map(({ id, d }) => {
          const s = byId.get(id);
          const on = s && included.has(id);
          return (
            <path
              key={id}
              d={d}
              className={`map-area${on ? ` seq-${stepOf(s.match)}` : ' map-area-off'}${activeId === id ? ' is-active' : ''}`}
              onPointerMove={on ? (e) => move(e, id) : undefined}
              onPointerLeave={on ? leave : undefined}
              onClick={on ? () => onSelect(id) : undefined}
            />
          );
        })}
        {/* The active outline is drawn again on top so its border is never hidden by neighbours. */}
        {activeId && paths.filter((p) => p.id === activeId).map((p) => <path key="active" d={p.d} className="map-outline" />)}
        {top.map((s) => {
          const [x, y] = projection.point(s.area.center[0], s.area.center[1]);
          return (
            <g key={s.area.id} className={`map-pin${activeId === s.area.id ? ' is-active' : ''}`} transform={`translate(${x.toFixed(1)},${y.toFixed(1)})`}>
              <circle r="13" />
              <text dy="0.36em" textAnchor="middle">{s.rank}</text>
            </g>
          );
        })}
      </svg>
      {tip && tipArea && (
        <div className="tooltip" style={{ left: tip.x, top: tip.y }}>
          <strong>{areaTitle(tipArea.area)}</strong>
          <span>{tipArea.area.boro} · ZIP {tipArea.area.id}</span>
          <span className="tooltip-value">Match {tipArea.match} of 100 · rank {tipArea.rank}</span>
        </div>
      )}
      <div className="map-legend">
        <span>Weaker match</span>
        <span className="map-legend-ramp">{Array.from({ length: STEPS }, (_, i) => <i key={i} className={`seq-bg-${i + 1}`} />)}</span>
        <span>Stronger match</span>
      </div>
    </div>
  );
}
