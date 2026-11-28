import { assetUrl } from './assetUrl';
import portfolio from './content/portfolio.json';
import games from './content/games.json';

export type DeskDestination = 'work' | 'games' | 'experience';
export type CaseStudy = (typeof portfolio.cases)[number];
export const gameFilters = [
  { id: 'all', title: 'All games' },
  { id: 'vr', title: 'VR & AR' },
  { id: 'jam', title: 'Game jams' },
] as const;
export type GameFilter = typeof gameFilters[number]['id'];
export type Page = { kind: 'home' | 'experience' } | { kind: 'games'; gameId?: string; filter: GameFilter } | { kind: 'work'; study: CaseStudy };

export const destinations: DeskDestination[] = ['work', 'games', 'experience'];
export const portfolioUrl = (path = '') => assetUrl(path ? `${path}/` : '');
export const filterPath = (filter: GameFilter) => filter === 'all' ? 'games' : `games/filter/${filter}`;
export const currentPath = (pathname: string) => pathname.slice(import.meta.env.BASE_URL.length).replace(/^\/|\/$/g, '');

export function isPlainClick(event: { button: number; metaKey: boolean; altKey: boolean; ctrlKey: boolean; shiftKey: boolean }) {
  return event.button === 0 && !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey;
}

export const staticPaths = ['', ...destinations, ...portfolio.cases.map(({ id }) => `work/${id}`),
  ...games.map(({ id }) => `games/${id}`), ...gameFilters.slice(1).map(({ id }) => filterPath(id))];

export function getPage(path: string): Page {
  const [section, slug, detail] = path.split('/');
  if (section === 'experience') return { kind: section };
  if (section === 'games') {
    const filter = slug === 'filter' ? gameFilters.find(item => item.id === detail)?.id ?? 'all' : 'all';
    return { kind: section, gameId: games.find(game => game.id === slug)?.id, filter };
  }
  if (section === 'work') {
    const study = portfolio.cases.find(item => item.id === slug) ?? portfolio.cases[0];
    return { kind: 'work', study };
  }
  return { kind: 'home' };
}

export function getMeta(path: string) {
  const page = getPage(path);
  if (page.kind === 'work') {
    const label = path === 'work' ? portfolio.sections.work.title : page.study.title;
    return { title: `${label} · ${portfolio.name}`, description: page.study.summary };
  }
  if (page.kind === 'home') {
    return { title: `${portfolio.name} · ${portfolio.role}`, description: portfolio.description };
  }
  const game = page.kind === 'games' ? games.find(item => item.id === page.gameId) : undefined;
  if (game) return { title: `${game.title} · ${portfolio.alias}`, description: game.description };
  if (page.kind === 'games' && page.filter !== 'all') {
    const filter = gameFilters.find(item => item.id === page.filter);
    return { title: `${filter?.title} · ${portfolio.alias}`, description: portfolio.description };
  }
  return { title: `${portfolio.sections[page.kind].title} · ${portfolio.name}`, description: portfolio.description };
}
