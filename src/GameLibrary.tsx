import { useEffect, useRef, useState, type RefObject } from 'react';
import games from './content/games.json';
import portfolio from './content/portfolio.json';
import site from './content/site.json';
import { assetUrl } from './assetUrl';
import { filterPath, gameFilters, isPlainClick, portfolioUrl, type GameFilter } from './portfolioRoutes';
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
  const selected =
    (gameId ? filtered.find(game => game.id === gameId) ?? games.find(game => game.id === gameId) : undefined) ??
    firstGame(filter);

  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const picker = useRef<HTMLUListElement>(null);
  const stickStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setPlaying(false);
    setFailed(false);
  }, [selected.id, filter]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && playing) {
        event.preventDefault();
        setPlaying(false);
      }
    };
    const onVisibility = () => {
      if (document.hidden) setPlaying(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [playing]);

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

  function changeGame(game: Game) {
    if (game.id === selected.id) return;
    onSelectGame(game.id, filter);
  }

  function changeFilter(next: GameFilter) {
    if (next === filter) return;
    onSelectFilter(next);
  }

  function cycleFilter(direction: number) {
    const index = gameFilters.findIndex(item => item.id === filter);
    changeFilter(gameFilters[(index + direction + gameFilters.length) % gameFilters.length].id);
  }

  function move(direction: number) {
    const index = filtered.findIndex(game => game.id === selected.id);
    if (filtered.length) changeGame(filtered[(Math.max(0, index) + direction + filtered.length) % filtered.length]);
  }

  const controlButton = (name: string, label: string, action: () => void) => (
    <button key={name} className={`device-button control-${name}`} type="button" title={label} aria-label={label} onClick={action} />
  );

  return (
    <>
      <div ref={screenRef} className="desk-device-screen desk-handheld-screen" data-overlay={!projected || undefined}>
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
                  changeFilter(item.id);
                }}
              >
                {item.title}
              </a>
            ))}
          </nav>
        </div>
        <div className="featured-game">
          <div className="game-media">
            {playing ? (
              <video
                key={selected.id}
                src={assetUrl(selected.video)}
                poster={assetUrl(selected.poster)}
                width="640"
                height="480"
                autoPlay
                loop
                muted
                playsInline
                aria-label={selected.alt}
                onError={() => {
                  setFailed(true);
                  setPlaying(false);
                }}
              />
            ) : (
              <img src={assetUrl(selected.poster)} alt={selected.alt} width="320" height="240" />
            )}
          </div>
          <div className="game-copy">
            <p className="detail-label">
              {selected.category}
              {selected.credit && ` · ${selected.credit}`}
            </p>
            <h2 aria-live="polite">{selected.title}</h2>
            <p>{selected.description}</p>
            {failed && <p role="status">{site.work.previewError}</p>}
            <div className="game-actions">
              <button
                className="preview-play"
                type="button"
                aria-pressed={playing}
                onClick={() => {
                  setFailed(false);
                  setPlaying(!playing);
                }}
              >
                <span aria-hidden="true">{playing ? '■' : '▶'}</span>
                {playing ? site.work.stopPreview : site.work.preview}
              </button>
              <a className="text-action" href={trackedUrl(selected.url)} target="_blank" rel="noreferrer">
                {site.work.gameLink}
              </a>
            </div>
          </div>
        </div>
        <ul className="game-picker" ref={picker} aria-label="Choose a game">
          {filtered.map(game => (
            <li key={game.id}>
              <a
                href={gameUrl(game.id)}
                aria-current={game.id === selected.id ? 'true' : undefined}
                onClick={event => {
                  if (!isPlainClick(event)) return;
                  event.preventDefault();
                  changeGame(game);
                }}
              >
                <img src={assetUrl(game.poster)} alt="" width="72" height="48" loading="lazy" />
                <span>{game.title}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {projected && (
        <div ref={controlsRef} className="desk-handheld-controls" aria-label="Handheld controls">
          {controlButton('l', 'Previous filter', () => cycleFilter(-1))}
          {controlButton('r', 'Next filter', () => cycleFilter(1))}
          {['minus', 'up', 'left', 'x', 'y'].map(name => controlButton(name, 'Previous game', () => move(-1)))}
          {['plus', 'down', 'right', 'a', 'b'].map(name => controlButton(name, 'Next game', () => move(1)))}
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
