import { useEffect, useRef, useState, type MouseEvent } from 'react';
import games from './content/games.json';
import portfolio from './content/portfolio.json';
import site from './content/site.json';
import { assetUrl } from './assetUrl';
import { currentPath, filterPath, gameFilters, getMeta, getPage, portfolioUrl, type GameFilter } from './portfolioRoutes';
import { trackedUrl } from './trackedLink';

type Game = (typeof games)[number];
const featured = games.find(game => game.id === 'spell-bind') ?? games[0];
const gameUrl = (id: string) => portfolioUrl(`games/${id}`);

function matchesFilter(game: Game, filter: GameFilter) {
  const category = game.category?.toLowerCase() ?? '';
  return filter === 'all' || (filter === 'vr' ? category.includes('virtual reality') : category.includes('game jam'));
}

function firstGame(filter: GameFilter) {
  return matchesFilter(featured, filter) ? featured : games.find(game => matchesFilter(game, filter)) ?? featured;
}

function isPlainClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey;
}

export default function GameLibrary({ gameId, initialFilter }: { gameId?: string; initialFilter: GameFilter }) {
  const [selected, setSelected] = useState(() => games.find(game => game.id === gameId) ?? firstGame(initialFilter));
  const [filter, setFilter] = useState<GameFilter>(initialFilter);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const picker = useRef<HTMLUListElement>(null);
  const stickStart = useRef<{ x: number; y: number } | null>(null);
  const filtered = games.filter(game => matchesFilter(game, filter));

  function showGame(game: Game) {
    setPlaying(false);
    setFailed(false);
    setSelected(game);
  }

  function changeGame(game: Game) {
    if (game.id === selected.id) return;
    showGame(game);
    window.history.pushState({ filter }, '', gameUrl(game.id));
    document.title = `${game.title} · ${portfolio.alias}`;
  }

  function followGame(event: MouseEvent<HTMLAnchorElement>, game: Game) {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    changeGame(game);
  }

  function changeFilter(next: GameFilter) {
    if (next === filter) return;
    setFilter(next);
    showGame(firstGame(next));
    const path = filterPath(next);
    window.history.pushState(null, '', portfolioUrl(path));
    document.title = getMeta(path).title;
  }

  function cycleFilter(direction: number) {
    const index = gameFilters.findIndex(item => item.id === filter);
    changeFilter(gameFilters[(index + direction + gameFilters.length) % gameFilters.length].id);
  }

  function move(direction: number) {
    const index = filtered.findIndex(game => game.id === selected.id);
    if (filtered.length) changeGame(filtered[(Math.max(0, index) + direction + filtered.length) % filtered.length]);
  }

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const path = currentPath(location.pathname);
      const page = getPage(path);
      if (page.kind !== 'games') return;
      const previousFilter = gameFilters.find(item => item.id === event.state?.filter)?.id ?? page.filter;
      const game = games.find(item => item.id === page.gameId);
      showGame(game ?? firstGame(previousFilter));
      setFilter(previousFilter);
      document.title = getMeta(path).title;
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setPlaying(false); };
    const onVisibility = () => { if (document.hidden) setPlaying(false); };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    const list = picker.current;
    const current = list?.querySelector<HTMLAnchorElement>('[aria-current="true"]');
    if (!list || !current) return;
    const bounds = list.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right) {
      list.scrollLeft += item.left - bounds.left - (bounds.width - item.width) / 2;
    }
  }, [selected.id, filter]);

  const controlButton = (name: string, label: string, action: () => void) => (
    <button key={name} className={`device-button control-${name}`} type="button" title={label} aria-label={label} onClick={action} />
  );

  return <section className="game-library" aria-labelledby="game-library-title">
    <div className="game-device">
      <img className="game-device-frame" src={assetUrl('images/workstation/handheld-frame.webp')} width="1440" height="650" alt="" />
      <div className="game-screen">
        <div className="game-toolbar">
          <h1 id="game-library-title">{portfolio.sections.games.title}</h1>
          <nav className="game-filters" aria-label="Filter games">
            {gameFilters.map(item => <a key={item.id} href={portfolioUrl(filterPath(item.id))} aria-current={item.id === filter ? 'true' : undefined}
              onClick={event => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                changeFilter(item.id);
              }}>{item.title}</a>)}
          </nav>
        </div>
        <div className="featured-game">
          <div className="game-media">
            {playing
              ? <video key={selected.id} src={assetUrl(selected.video)} poster={assetUrl(selected.poster)} width="640" height="480"
                  autoPlay loop muted playsInline aria-label={selected.alt} onError={() => { setFailed(true); setPlaying(false); }} />
              : <img src={assetUrl(selected.poster)} alt={selected.alt} width="320" height="240" />}
          </div>
          <div className="game-copy">
            <p className="detail-label">{selected.category}{selected.credit && ` · ${selected.credit}`}</p>
            <h2 aria-live="polite">{selected.title}</h2>
            <p>{selected.description}</p>
            {failed && <p role="status">{site.work.previewError}</p>}
            <div className="game-actions">
              <button className="preview-play" type="button" aria-pressed={playing} onClick={() => { setFailed(false); setPlaying(!playing); }}>
                <span aria-hidden="true">{playing ? '■' : '▶'}</span>{playing ? site.work.stopPreview : site.work.preview}
              </button>
              <a className="text-action" href={trackedUrl(selected.url)} target="_blank" rel="noreferrer">{site.work.gameLink}</a>
            </div>
          </div>
        </div>
        <ul className="game-picker" ref={picker} aria-label="Choose a game">
          {filtered.map(game => <li key={game.id}><a href={gameUrl(game.id)} aria-current={game.id === selected.id ? 'true' : undefined} onClick={event => followGame(event, game)}>
            <img src={assetUrl(game.poster)} alt="" width="72" height="48" loading="lazy" />
            <span>{game.title}</span>
          </a></li>)}
        </ul>
      </div>
      <div className="hardware-controls" aria-label="Handheld controls">
        {controlButton('l', 'Previous filter', () => cycleFilter(-1))}
        {controlButton('r', 'Next filter', () => cycleFilter(1))}
        {['minus', 'up', 'left', 'x', 'y'].map(name => controlButton(name, 'Previous game', () => move(-1)))}
        {['plus', 'down', 'right', 'a', 'b'].map(name => controlButton(name, 'Next game', () => move(1)))}
        {['left-stick', 'right-stick'].map(name => <button key={name} type="button" className={`device-button control-${name}`}
          aria-label="Thumbstick: drag or use arrow keys to browse" title="Drag the thumbstick to browse"
          onPointerDown={event => {
            stickStart.current = { x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerCancel={() => { stickStart.current = null; }}
          onPointerUp={event => {
            const start = stickStart.current;
            stickStart.current = null;
            if (!start) return;
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            const offset = Math.abs(dx) >= Math.abs(dy) ? dx : dy;
            if (Math.abs(offset) > 8) move(offset > 0 ? 1 : -1);
          }}
          onKeyDown={event => {
            const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
            if (direction) { event.preventDefault(); move(direction); }
          }} />)}
      </div>
    </div>
  </section>;
}
