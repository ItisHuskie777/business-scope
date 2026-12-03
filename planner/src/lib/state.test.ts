import { describe, expect, it } from 'vitest';
import { formatState, parseState } from './state';
import { PRIORITIES } from './score';

describe('view state in the URL', () => {
  it('starts on the home screen with defaults', () => {
    expect(parseState('')).toEqual({ view: 'home', cuisine: null, priority: 'balanced', weights: PRIORITIES.balanced.weights, borough: null, area: null });
  });

  it.each([
    '', '?c=pizza', '?c=pizza&p=rent', '?c=pizza&b=Staten+Island', '?c=thai&p=safe&b=Queens&a=11101',
    '?v=results', '?v=about', '?c=pizza&w=10-20-30-40-0', '?v=about&c=pizza&p=busy',
  ])('round-trips %j', (search) => {
    expect(formatState(parseState(search))).toBe(search);
  });

  it('ignores values it does not understand instead of failing', () => {
    const s = parseState('?c=<script>&p=nonsense&b=Jersey&a=abc&w=1-2&v=zzz');
    expect(s).toMatchObject({ view: 'home', cuisine: null, priority: 'balanced', borough: null, area: null });
  });

  it('uses custom weights when a valid mix is in the link', () => {
    const s = parseState('?c=pizza&p=rent&w=0-0-0-100-0');
    expect(s.priority).toBe('custom');
    expect(s.weights.rent).toBe(100);
  });

  it('opens an area page when an area is given', () => {
    expect(parseState('?c=pizza&a=10002').view).toBe('area');
  });
});
