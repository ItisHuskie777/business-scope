// Every restaurant in one area as a dot inside the area's outline, with the
// places that would compete directly drawn larger. The same places are listed
// as text next to it, so this drawing is hidden from screen readers.
import { useMemo, useRef, useState } from 'react';
import type { AreaShape, RestaurantRow } from '../lib/types';
import { boundsOf, makeProjection, shapePath } from '../lib/project';

interface Props { shape: AreaShape; restaurants: RestaurantRow[]; cuisineIndex: number | null; rivalLabel: string }

export function AreaDots({ shape, restaurants, cuisineIndex, rivalLabel }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; name: string } | null>(null);
  const { projection, d, others, rivals } = useMemo(() => {
    const projection = makeProjection(boundsOf([shape]), 440, 14);
    const placed = restaurants.filter((r) => r[2] != null && r[3] != null).map((r) => {
      const [x, y] = projection.point(r[2]!, r[3]!);
      return { x, y, name: r[0], rival: cuisineIndex != null && r[1] === cuisineIndex };
    }).filter((p) => p.x >= 0 && p.x <= projection.width && p.y >= 0 && p.y <= projection.height);
    return { projection, d: shapePath(shape, projection), others: placed.filter((p) => !p.rival), rivals: placed.filter((p) => p.rival) };
  }, [shape, restaurants, cuisineIndex]);

  const show = (e: React.PointerEvent, name: string) => {
    const box = wrap.current?.getBoundingClientRect();
    if (box) setTip({ x: e.clientX - box.left, y: e.clientY - box.top, name });
  };

  return (
    <div className="dots" ref={wrap} aria-hidden="true">
      <svg viewBox={`0 0 ${projection.width} ${projection.height}`} className="dots-svg">
        <path d={d} className="dots-outline" />
        {others.map((p, i) => <circle key={i} className="dot-other" cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r="2.4" />)}
        {rivals.map((p, i) => (
          <circle
            key={i} className="dot-rival" cx={p.x.toFixed(1)} cy={p.y.toFixed(1)} r="5.5"
            onPointerMove={(e) => show(e, p.name)} onPointerLeave={() => setTip(null)}
          />
        ))}
      </svg>
      {tip && <div className="tooltip" style={{ left: tip.x, top: tip.y }}><strong>{tip.name}</strong></div>}
      <ul className="legend">
        {cuisineIndex != null && <li><i className="key key-dot-rival" />{rivalLabel} ({rivals.length})</li>}
        <li><i className="key key-dot-other" />{cuisineIndex != null ? 'Other restaurants' : 'Restaurants'} ({others.length})</li>
      </ul>
    </div>
  );
}
