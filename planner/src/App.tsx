import { useEffect, useState } from 'react';
import { loadDataset, useLoad } from './lib/data';
import { hrefFor, useViewState, type ViewState } from './lib/state';
import { PRIORITIES } from './lib/score';
import { Home } from './views/Home';
import { Results } from './views/Results';
import { AreaPage } from './views/AreaPage';
import { About } from './views/About';

type Theme = 'light' | 'dark' | null;

function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    try { const t = localStorage.getItem('theme'); return t === 'light' || t === 'dark' ? t : null; } catch { return null; }
  });
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme; else delete document.documentElement.dataset.theme;
    try { if (theme) localStorage.setItem('theme', theme); else localStorage.removeItem('theme'); } catch { /* private mode */ }
  }, [theme]);
  const toggle = () => {
    const systemDark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
    const current = theme ?? (systemDark ? 'dark' : 'light');
    setTheme(current === 'dark' ? 'light' : 'dark');
  };
  return [theme, toggle];
}

const HOME: ViewState = { view: 'home', cuisine: null, priority: 'balanced', weights: { ...PRIORITIES.balanced.weights }, borough: null, area: null };

export default function App() {
  const [data, retry] = useLoad('dataset', loadDataset);
  const [state, navigate] = useViewState();
  const [, toggleTheme] = useTheme();

  const go = (next: ViewState) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    navigate(next);
    window.scrollTo(0, 0);
  };
  const aboutState: ViewState = { ...state, view: 'about', area: null };

  return (
    <>
      <a className="skip-link" href="#main">Skip to the main content</a>
      <header className="site-header no-print">
        <a className="brand" href={hrefFor(HOME)} onClick={go(HOME)}>
          <span className="brand-mark" aria-hidden="true">◎</span> Business Scope
        </a>
        <nav aria-label="Main">
          <a href={hrefFor(HOME)} onClick={go(HOME)} aria-current={state.view === 'home' ? 'page' : undefined}>Home</a>
          <a href={hrefFor(aboutState)} onClick={go(aboutState)} aria-current={state.view === 'about' ? 'page' : undefined}>How it works</a>
          <button type="button" className="icon-button" onClick={toggleTheme} aria-label="Switch between light and dark colours">◐</button>
        </nav>
      </header>

      <main id="main">
        {data.status === 'loading' && <p role="status" className="card loading">Loading the city’s data…</p>}
        {data.status === 'error' && (
          <div className="card" role="alert">
            <h1>The data did not load</h1>
            <p>Check your connection and try again.</p>
            <button type="button" className="button" onClick={retry}>Try again</button>
          </div>
        )}
        {data.status === 'ready' && (
          state.view === 'about' ? <About data={data.data} />
            : state.view === 'area' ? <AreaPage key={state.area} data={data.data} state={state} navigate={navigate} />
              : state.view === 'results' ? <Results data={data.data} state={state} navigate={navigate} />
                : <Home data={data.data} onPick={(id) => { navigate({ ...HOME, view: 'results', cuisine: id }); window.scrollTo(0, 0); }} />
        )}
      </main>

      <footer className="site-footer no-print">
        <p>
          Built on open data from New York City, New York State, the MTA, the IRS and Zillow Research.{' '}
          <a href={hrefFor(aboutState)} onClick={go(aboutState)}>Method and sources</a> ·{' '}
          <a href="https://github.com/ItisHuskie777/business-scope">Source code</a>
        </p>
        <p className="muted">A planning aid, not professional advice. Visit an area and talk to people there before you sign a lease.</p>
      </footer>
    </>
  );
}
