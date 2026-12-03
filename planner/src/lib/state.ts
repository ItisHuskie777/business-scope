// The whole view lives in the query string, so every screen has a link that
// can be shared, bookmarked and reloaded, and the Back button always works.
import { useCallback, useEffect, useState } from 'react';
import { PRIORITIES, parseWeights, formatWeights, type PriorityId, type Weights } from './score';
import { BOROUGHS, type Borough } from './types';

export interface ViewState {
  /** 'home' until a search has been started. */
  view: 'home' | 'results' | 'area' | 'about';
  cuisine: string | null;
  priority: PriorityId | 'custom';
  weights: Weights;
  borough: Borough | null;
  area: string | null;
}

const isPriority = (v: string | null): v is PriorityId => v != null && Object.hasOwn(PRIORITIES, v);

export function parseState(search: string): ViewState {
  const q = new URLSearchParams(search);
  const custom = parseWeights(q.get('w'));
  const p = q.get('p');
  const priority: ViewState['priority'] = custom ? 'custom' : isPriority(p) ? p : 'balanced';
  const boro = q.get('b');
  const area = /^\d{5}$/.test(q.get('a') ?? '') ? q.get('a') : null;
  const cuisine = /^[a-z0-9-]{1,60}$/.test(q.get('c') ?? '') ? q.get('c') : null;
  const v = q.get('v');
  const view: ViewState['view'] = v === 'about' ? 'about' : area ? 'area' : v === 'results' || cuisine ? 'results' : 'home';
  return {
    view,
    cuisine,
    priority,
    weights: custom ?? { ...PRIORITIES[priority === 'custom' ? 'balanced' : priority].weights },
    borough: BOROUGHS.find((b) => b === boro) ?? null,
    area,
  };
}

export function formatState(s: ViewState): string {
  const q = new URLSearchParams();
  if (s.view === 'about') q.set('v', 'about');
  else if (s.view === 'results' && !s.cuisine) q.set('v', 'results');
  if (s.cuisine) q.set('c', s.cuisine);
  if (s.priority === 'custom') q.set('w', formatWeights(s.weights));
  else if (s.priority !== 'balanced') q.set('p', s.priority);
  if (s.borough) q.set('b', s.borough);
  if (s.view === 'area' && s.area) q.set('a', s.area);
  const text = q.toString();
  return text ? `?${text}` : '';
}

/** Href for a state, relative to the page, for real links (open in new tab works). */
export const hrefFor = (s: ViewState): string => formatState(s) || location.pathname;

export function useViewState(): [ViewState, (next: ViewState, opts?: { replace?: boolean }) => void] {
  const [state, setState] = useState(() => parseState(location.search));

  useEffect(() => {
    const onPop = () => setState(parseState(location.search));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((next: ViewState, opts?: { replace?: boolean }) => {
    const url = `${location.pathname}${formatState(next)}`;
    if (opts?.replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
    setState(next);
  }, []);

  return [state, navigate];
}
