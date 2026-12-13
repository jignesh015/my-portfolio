import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import games from './content/games.json';
import portfolio from './content/portfolio.json';
import site from './content/site.json';
import { assetUrl } from './assetUrl';
import { filterPath, gameFilters, isPlainClick, portfolioUrl, type GameFilter } from './portfolioRoutes';
import { trackedUrl } from './trackedLink';

type Game = (typeof games)[number];
function matchesFilter(game: Game, filter: GameFilter) {
  const category = game.category?.toLowerCase() ?? '';
  return filter === 'all' || (filter === 'vr' ? category.includes('virtual reality') : category.includes('game jam'));
}

type Props = {
  gameId?: string;
  filter: GameFilter;
  screenRef?: RefObject<HTMLDivElement | null>;
  controlsRef?: RefObject<HTMLDivElement | null>;
  projected?: boolean;
  onSelectGame: (gameId: string, filter: GameFilter) => void;
  onSelectFilter: (filter: GameFilter) => void;
  onBackToDesk?: () => void;
};

export default function GameLibrary({
  gameId,
  filter,
  screenRef,
  controlsRef,
  projected = false,
  onSelectGame,
  onSelectFilter,
  onBackToDesk,
}: Props) {
  const filtered = games.filter(game => matchesFilter(game, filter));

  const selected = games.find(game => game.id === gameId);
  const [preview, setPreview] = useState<Game>();
  const grid = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLSpanElement>(null);
  const [mounted, setMounted] = useState(false);
  const previous = useRef(gameId);
  const stickStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => setMounted(true), []);

  // Use local layout coordinates because the handheld is transformed in 3D.
  useLayoutEffect(() => {
    const panel = popup.current;
    const list = grid.current;
    const tile = panel?.parentElement;
    if (!panel || !list || !tile) return;
    const position = () => {
      const half = panel.offsetHeight / 2 + 3;
      const top = list.scrollTop - tile.offsetTop;
      panel.style.top = Math.max(top + half, Math.min(tile.offsetHeight * .45, top + list.clientHeight - half)) + 'px';
    };
    position();
    list.addEventListener('scroll', position);
    const observer = new ResizeObserver(position);
    observer.observe(list);
    observer.observe(panel);
    return () => {
      observer.disconnect();
      list.removeEventListener('scroll', position);
    };
  }, [preview, selected]);

  useEffect(() => {
    setPreview(undefined);
    if (gameId) back.current?.focus({ preventScroll: true });
    else if (previous.current) {
      grid.current?.querySelector<HTMLButtonElement>(`[data-game="${previous.current}"]`)?.focus({ preventScroll: true });
    }
    previous.current = gameId;
  }, [gameId, filter]);

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || (!selected && !preview)) return;
      event.preventDefault();
      if (selected) onSelectFilter(filter);
      else setPreview(undefined);
    }
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [selected, preview, filter, onSelectFilter]);

  function cycleFilter(direction: number) {
    const index = gameFilters.findIndex(item => item.id === filter);
    onSelectFilter(gameFilters[(index + direction + gameFilters.length) % gameFilters.length].id);
  }

  function move(direction: number) {
    const index = filtered.indexOf(selected ?? preview ?? filtered[0]);
    const next = filtered[(index + direction + filtered.length) % filtered.length];
    if (selected) onSelectGame(next.id, filter);
    else {
      setPreview(next);
      grid.current?.children[filtered.indexOf(next)]?.scrollIntoView({ block: 'nearest' });
    }
  }

  const controlButton = (name: string, label: string, action: () => void) => (
    <button key={name} className={`device-button control-${name}`} type="button" title={label} aria-label={label} onClick={action} />
  );

  return (
    <>
      <div ref={screenRef} className="desk-device-screen desk-handheld-screen" data-overlay={!projected || undefined}>
        {selected ? (
          <div className="game-toolbar">
            <button ref={back} className="game-back" onClick={() => onSelectFilter(filter)}>← Back to grid</button>
            <a className="game-open" href={trackedUrl(selected.url)} target="_blank" rel="noopener noreferrer">
              {site.work.gameLink} ↗
            </a>
          </div>
        ) : (
          <div className="game-toolbar">
            <h1 id="game-library-title">{portfolio.sections.games.title}</h1>
            <nav className="game-filters" aria-label="Filter games">
              {gameFilters.map(item => (
                <a
                  key={item.id}
                  href={portfolioUrl(filterPath(item.id))}
                  aria-current={item.id === filter ? 'true' : undefined}
                  onClick={event => {
                    if (!isPlainClick(event)) return;
                    event.preventDefault();
                    onSelectFilter(item.id);
                  }}
                >
                  {item.title}
                </a>
              ))}
            </nav>
          </div>
        )}
        <div className="game-grid" ref={grid} hidden={!!selected} onPointerLeave={() => setPreview(undefined)}>
          {filtered.map(game => {
            const active = !selected && preview === game;
            return (
              <button key={game.id} data-game={game.id} className="game-tile" aria-label={game.title}
                onPointerEnter={event => { if (event.pointerType !== 'touch') setPreview(game); }}
                onPointerLeave={() => setPreview(undefined)}
                onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setPreview(game); }}
                onBlur={() => setPreview(undefined)}
                onClick={() => onSelectGame(game.id, filter)}>
                <span className="game-media">
                  <img loading="lazy" src={assetUrl(game.poster)} alt="" />
                  {active && <video src={assetUrl(game.video)} poster={assetUrl(game.poster)} autoPlay muted loop playsInline
                    onError={event => { event.currentTarget.hidden = true; }} />}
                  <span className="game-index">{String(games.indexOf(game) + 1).padStart(2, '0')}</span>
                </span>
                <span>{game.title}</span>
                {active && (
                  <span ref={popup} className="game-popup" aria-hidden="true">
                    <strong>{game.title}</strong>
                    <span className="detail-label">{game.category}</span>
                    {game.description}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {selected && (
          <article className="game-detail" key={selected.id} tabIndex={0}>
            <div className="featured-game">
              <div className="game-media">
                {mounted ? <video src={assetUrl(selected.video)} poster={assetUrl(selected.poster)} aria-label={selected.alt}
                  autoPlay muted loop playsInline controls /> : <img src={assetUrl(selected.poster)} alt={selected.alt} />}
              </div>
              <div className="game-copy">
                <p className="detail-label">{selected.category}{selected.credit && ` · ${selected.credit}`}</p>
                <h1>{selected.title}</h1>
                <p>{selected.description}</p>
              </div>
            </div>
          </article>
        )}
      </div>
      {projected && (
        <div ref={controlsRef} className="desk-handheld-controls" aria-label="Handheld controls">
          {controlButton('l', 'Previous filter', () => cycleFilter(-1))}
          {controlButton('r', 'Next filter', () => cycleFilter(1))}
          {['minus', 'up', 'left', 'x', 'y'].map(name => controlButton(name, 'Previous game', () => move(-1)))}
          {['plus', 'down', 'right'].map(name => controlButton(name, 'Next game', () => move(1)))}
          {controlButton('a', 'Open game', () => { if (!selected) onSelectGame((preview ?? filtered[0]).id, filter); })}
          {controlButton('b', 'Back', () => selected ? onSelectFilter(filter) : onBackToDesk?.())}
          {onBackToDesk && controlButton('home', 'Back to desk', onBackToDesk)}
          {['left-stick', 'right-stick'].map(name => (
            <button
              key={name}
              type="button"
              className={`device-button control-${name}`}
              aria-label="Thumbstick: drag or use arrow keys to browse"
              title="Drag the thumbstick to browse"
              onPointerDown={event => {
                stickStart.current = { x: event.clientX, y: event.clientY };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerCancel={() => {
                stickStart.current = null;
              }}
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
                if (direction) {
                  event.preventDefault();
                  move(direction);
                }
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
