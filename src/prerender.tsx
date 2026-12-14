import { renderToString } from 'react-dom/server';
import App from './App';
import { getPage } from './portfolioRoutes';
export { getMeta, staticPaths } from './portfolioRoutes';
export function render(path: string) { return renderToString(<App page={getPage(path)} />); }
