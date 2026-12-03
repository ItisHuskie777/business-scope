// Loading the data snapshot. Files are static JSON next to the app.
import { useEffect, useState } from 'react';
import type { Area, AreaDetail, AreaShape, Dataset, Meta, Rule } from './types';

const base = `${import.meta.env.BASE_URL}data/`;

async function getJson<T>(name: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(base + name, { signal });
  if (!res.ok) throw new Error(`Could not load ${name} (${res.status})`);
  return (await res.json()) as T;
}

export async function loadDataset(signal?: AbortSignal): Promise<Dataset> {
  const [meta, areas, shapes, rules] = await Promise.all([
    getJson<Meta>('meta.json', signal), getJson<Area[]>('areas.json', signal),
    getJson<AreaShape[]>('geo.json', signal), getJson<Rule[]>('rules.json', signal),
  ]);
  return { meta, areas, shapes, rules };
}

export type Loadable<T> = { status: 'loading' } | { status: 'error'; error: Error } | { status: 'ready'; data: T };

/** Run an async loader whenever key changes; a stale response never overwrites a newer one. */
export function useLoad<T>(key: string, loader: (signal: AbortSignal) => Promise<T>): [Loadable<T>, () => void] {
  const [state, setState] = useState<Loadable<T> & { key?: string }>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    setState({ status: 'loading' });
    loader(ctl.signal).then(
      (data) => { if (!ctl.signal.aborted) setState({ status: 'ready', data }); },
      (error: unknown) => { if (!ctl.signal.aborted) setState({ status: 'error', error: error instanceof Error ? error : new Error(String(error)) }); },
    );
    return () => ctl.abort();
    // The loader is recreated on every render; key and attempt say when to rerun it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  return [state, () => setAttempt((n) => n + 1)];
}

export const loadAreaDetail = (id: string, signal?: AbortSignal): Promise<AreaDetail> => getJson<AreaDetail>(`area/${id}.json`, signal);
