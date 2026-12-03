// Shapes of the files in public/data, written by pipeline/build.mjs.

export interface Area {
  id: string;
  zips: string[];
  name: string | null;
  boro: Borough;
  center: [number, number];
  km2: number;
  pop: number;
  rent: number | null;
  rentYoY: number | null;
  income: number | null;
  restaurants: number;
  /** Restaurant count by cuisine index (position in Meta.cuisines). */
  cuisines: Record<string, number>;
  gradeA: number | null;
  newPlaces: number;
  /** Average daily subway entries at stations inside or within a short walk; a station near several areas is split between them. */
  riders: number;
  stations: number;
  majorCrime: number;
  majorCrimePrev: number;
  petitLarceny: number;
  storefronts: number;
  vacant: number;
  pending: number;
  outdoor: number;
  congestionZone: boolean;
}

export type Borough = 'Manhattan' | 'Brooklyn' | 'Queens' | 'Bronx' | 'Staten Island';
export const BOROUGHS: Borough[] = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'];

export interface Cuisine { id: string; label: string; count: number }

export interface Source { id: string; name: string; publisher: string; url: string; asOf: string | null }

export interface Meta {
  generatedAt: string;
  city: string;
  cuisines: Cuisine[];
  periods: {
    crime: { from: string; to: string; prevFrom: string; prevTo: string };
    ridership: string;
    rent: string;
    incomeTaxYear: number;
    storefrontYear: string;
    restaurants: string;
  };
  stationReachM: number;
  sources: Source[];
}

export type Ring = [number, number][];
export interface AreaShape { id: string; polygons: Ring[][] }

export interface Rule { id: string; date: string; agency: string; title: string; kind: 'proposed' | 'notice'; url: string }

/** [name, cuisine index, lon, lat, grade, 1 when not yet inspected] */
export type RestaurantRow = [string, number, number | null, number | null, string, 0 | 1];

export interface AreaDetail {
  id: string;
  rentSeries: [string, number][];
  crimeMonths: string[];
  majorCrime: number[];
  petitLarceny: number[];
  crimeByType: { label: string; prev: number; cur: number }[];
  /** daily: riders entering the station; share: the part counted towards this area. */
  stations: { name: string; daily: number; share: number; inside: boolean }[];
  pending: { name: string; type: string; received: string }[];
  restaurants: RestaurantRow[];
}

export interface Dataset { meta: Meta; areas: Area[]; shapes: AreaShape[]; rules: Rule[] }
