import type { Area } from '../lib/types';

/** "Astoria (Central)" or, when the city has no name for the area, "ZIP 11697". */
export const areaTitle = (a: Area): string => a.name ?? `ZIP ${a.id}`;

/** "Queens · ZIP 11102" (lists merged ZIP codes when there are several). */
export const areaWhere = (a: Area): string => `${a.boro} · ZIP ${a.zips.length > 1 ? a.zips.join(', ') : a.id}`;
