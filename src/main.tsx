import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
import { currentPath, getPage, portfolioUrl } from './portfolioRoutes';
import './portfolio.css';

const root = document.getElementById('root')!;
const path = currentPath(location.pathname);
const page = getPage(path);
const oldDestination = page.kind === 'home' ? ({ '#work': 'games', '#about': 'experience' } as Record<string, string>)[location.hash] : undefined;
if (oldDestination) location.replace(portfolioUrl(oldDestination));
else if (root.querySelector('main')) hydrateRoot(root, <App page={page} />);
else createRoot(root).render(<App page={page} />);

// Opt-in, localhost-only measurements. This module is never fetched by normal visitors.
if (location.hostname === '127.0.0.1' && new URLSearchParams(location.search).has('audit')) {
  void import('./audit');
}
