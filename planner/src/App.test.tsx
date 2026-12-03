// The whole app against the real data snapshot, driven the way a person would.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import App from './App';

function serveSnapshot() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const name = String(url).replace(/^.*\/data\//, '');
    try {
      const body = readFileSync(`public/data/${name}`, 'utf8');
      return { ok: true, status: 200, json: async () => JSON.parse(body) } as Response;
    } catch {
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    }
  }));
}

async function expectAccessible() {
  // Colour contrast needs real layout, which jsdom does not have; it is checked in a browser instead.
  const results = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } });
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

const open = (search = '') => { history.replaceState(null, '', `/${search}`); return render(<App />); };

beforeEach(() => {
  serveSnapshot();
  vi.stubGlobal('scrollTo', vi.fn());
});

describe('home', () => {
  it('asks what you will serve and is accessible', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: /best neighborhood to open your restaurant/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pizza' })).toBeTruthy();
    await expectAccessible();
  });

  it('one tap on a food goes straight to ranked results', async () => {
    const user = userEvent.setup();
    open();
    await user.click(await screen.findByRole('button', { name: 'Pizza' }));
    const h1 = await screen.findByRole('heading', { level: 1, name: /best areas in new york city for pizza places/i });
    expect(document.activeElement).toBe(h1);
    expect(location.search).toBe('?c=pizza');
    expect(screen.getAllByRole('listitem').filter((li) => li.classList.contains('area-card'))).toHaveLength(10);
  });

  it('offers every other cuisine in a menu', async () => {
    const user = userEvent.setup();
    open();
    await user.selectOptions(await screen.findByLabelText('Something else?'), 'Ethiopian');
    expect(await screen.findByRole('heading', { level: 1, name: /ethiopian restaurants/i })).toBeTruthy();
    expect(location.search).toBe('?c=ethiopian');
  });
});

describe('results', () => {
  it('is accessible and announces the top result', async () => {
    open('?c=pizza');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('status').textContent).toMatch(/Showing 10 of 177 areas\. Number 1 is .+ with a match of \d+\./);
    await expectAccessible();
  });

  it('re-ranks when the priority changes and keeps it in the link', async () => {
    const user = userEvent.setup();
    open('?c=pizza');
    await screen.findByRole('heading', { level: 1 });
    const firstBefore = document.querySelector('.area-card h3')!.textContent;
    await user.click(screen.getByRole('radio', { name: /low rent/i }));
    expect(location.search).toBe('?c=pizza&p=rent');
    expect(document.querySelector('.area-card h3')!.textContent).not.toBe(firstBefore);
    // With rent weighted this heavily, no top-ten area should cost more than the city median.
    for (const card of document.querySelectorAll('.area-card')) expect(card.textContent).not.toMatch(/Rent is \d+% above/);
  });

  it('filters to a borough', async () => {
    const user = userEvent.setup();
    open('?c=pizza');
    await screen.findByRole('heading', { level: 1 });
    await user.click(screen.getByRole('radio', { name: 'Bronx' }));
    expect(location.search).toBe('?c=pizza&b=Bronx');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Best areas in Bronx/);
    for (const card of document.querySelectorAll('.area-card')) expect(card.textContent).toMatch(/Bronx · ZIP/);
  });

  it('lets you set your own mix with sliders', async () => {
    open('?c=pizza&w=0-0-0-100-0');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText(/Set your own mix \(in use\)/)).toBeTruthy();
    expect((screen.getByRole('slider', { name: /Lower rent/ }) as HTMLInputElement).value).toBe('100');
  });

  it('shows the full ranking as a table on request', async () => {
    const user = userEvent.setup();
    open('?c=pizza');
    await screen.findByRole('heading', { level: 1 });
    await user.click(screen.getByRole('button', { name: 'Show all 177 areas' }));
    const table = screen.getByRole('table', { name: /Areas ranked 11 to 177/ });
    expect(within(table).getAllByRole('row')).toHaveLength(168);
  });

  it('opens an area plan and Back returns to the results', async () => {
    const user = userEvent.setup();
    open('?c=pizza');
    await screen.findByRole('heading', { level: 1 });
    const link = document.querySelector<HTMLAnchorElement>('.area-card h3 a')!;
    const name = link.textContent!.replace(/^Number 1: /, '');
    await user.click(link);
    expect(await screen.findByRole('heading', { level: 1, name })).toBeTruthy();
    expect(location.search).toMatch(/^\?c=pizza&a=\d{5}$/);
    await user.click(screen.getByRole('link', { name: /back to the results/i }));
    expect(await screen.findByRole('heading', { level: 1, name: /best areas/i })).toBeTruthy();
  });
});

describe('area plan', () => {
  it('shows the plan with charts, rivals and next steps, and is accessible', async () => {
    open('?c=pizza&a=11219');
    expect(await screen.findByRole('heading', { level: 1, name: 'Borough Park' })).toBeTruthy();
    await screen.findByRole('heading', { name: 'Who is already here' });
    for (const name of ['Why it fits', 'Watch out for', 'How the score adds up', 'Key numbers', 'Subway stations nearby', 'Rule changes to know about', 'Your next steps']) {
      expect(screen.getByRole('heading', { name })).toBeTruthy();
    }
    expect(screen.getByRole('img', { name: 'Major crimes each month' })).toBeTruthy();
    await expectAccessible();
  });

  it('offers each chart as a table', async () => {
    const user = userEvent.setup();
    open('?c=pizza&a=11219');
    await screen.findByRole('heading', { name: 'Who is already here' });
    const figure = screen.getByRole('img', { name: 'Major crimes each month' }).closest('figure')!;
    await user.click(within(figure).getByRole('button', { name: 'Show as table' }));
    expect(within(figure).getAllByRole('row')).toHaveLength(13);
  });

  it('explains an unknown ZIP instead of breaking', async () => {
    open('?c=pizza&a=99999');
    expect(await screen.findByRole('heading', { level: 1, name: /could not find that area/i })).toBeTruthy();
  });

  it('still shows the summary when the detail file fails, with a retry', async () => {
    const real = fetch;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/area/') ? ({ ok: false, status: 500 } as Response) : real(url))));
    open('?c=pizza&a=11219');
    expect(await screen.findByRole('heading', { level: 1, name: 'Borough Park' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/did not load/));
    expect(screen.getByRole('heading', { name: 'Key numbers' })).toBeTruthy();
  });
});

describe('about and failures', () => {
  it('lists every source and is accessible', async () => {
    open('?v=about');
    expect(await screen.findByRole('heading', { level: 1, name: 'How it works' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Zillow Observed Rent Index/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /NYPD Complaint Data/ })).toBeTruthy();
    await expectAccessible();
  });

  it('shows a retry when the data cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 } as Response)));
    open();
    expect((await screen.findByRole('alert')).textContent).toMatch(/did not load/);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
