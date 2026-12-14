import HandheldButton, { type Direction } from './HandheldButton';
import type { Control, Feedback } from './handheld';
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
  feedback?: RefObject<Feedback | null>;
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
  feedback,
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
  const [hovered, setHovered] = useState<Game>();
  const popup = useRef<HTMLDivElement>(null);
  const lastHoverEnd = useRef(-Infinity);
  const [mounted, setMounted] = useState(false);
  const previous = useRef(gameId);
  const video = useRef<HTMLVideoElement>(null);
  const [cursor, setCursor] = useState<Game>();
  const current = selected ?? preview ?? (cursor && filtered.includes(cursor) ? cursor : filtered[0]);

  useEffect(() => setMounted(true), []);

  // Keep a single panel in grid coordinates, independent of the 3D screen transform.
  useLayoutEffect(() => {
    const panel = popup.current;
    const list = grid.current;
    const tile = list?.querySelector<HTMLElement>('[data-hovered]');
    if (!panel || !list || !tile || !hovered) return;

    // Preserve the in-flight position across the narrow gaps between tiles.
    const from = getComputedStyle(panel).transform;
    panel.getAnimations().forEach(animation => animation.cancel());
    const position = () => {
      const width = tile.offsetWidth;
      panel.style.width = width + 'px';
      const x = tile.offsetLeft + width * 2 + 10 <= list.clientWidth
        ? tile.offsetLeft + width + 10 : tile.offsetLeft - width - 10;
      const height = panel.offsetHeight;
      const y = Math.max(list.scrollTop + 5, Math.min(tile.offsetTop + tile.offsetHeight * .45 - height / 2,
        list.scrollTop + list.clientHeight - height - 5));
      panel.style.transform = `translate(${x}px, ${y}px)`;
    };
    position();
    const to = panel.style.transform;
    if (performance.now() - lastHoverEnd.current < 300 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      panel.animate({ transform: [from, to] }, { duration: 260, easing: 'cubic-bezier(.22,.64,.42,1)' });
      panel.animate([
        { transform: 'scale(1)', offset: .55, easing: 'ease-out' },
        { transform: 'scale(1.035)', offset: .8, easing: 'ease-in-out' },
        { transform: 'scale(1)' },
      ], { duration: 260, composite: 'add' });
    }
    const observer = new ResizeObserver(position);
    observer.observe(list);
    observer.observe(panel);
    list.addEventListener('scroll', position);
    return () => {
      lastHoverEnd.current = performance.now();
      observer.disconnect();
      list.removeEventListener('scroll', position);
    };
  }, [hovered]);

  useLayoutEffect(() => {
    setHovered(undefined);
    setPreview(undefined);
    if (selected) {
      setCursor(selected);
      back.current?.focus({ preventScroll: true });
    } else if (previous.current && filtered.some(game => game.id === previous.current)) {
      const tile = grid.current?.querySelector<HTMLButtonElement>(`[data-game="${previous.current}"]`);
      tile?.focus({ preventScroll: true });
      if (projected) tile?.scrollIntoView({ block: 'nearest' });
    } else {
      setCursor(undefined);
      grid.current?.scrollTo(0, 0);
    }
    previous.current = gameId;
  }, [gameId, filter, selected]);

  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || (!selected && !preview)) return;
      event.preventDefault();
      if (selected) onSelectFilter(filter);
      else { setHovered(undefined); setPreview(undefined); }
    }
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [selected, preview, filter, onSelectFilter]);

  function cycleFilter(direction: number) {
    const index = gameFilters.findIndex(item => item.id === filter);
    onSelectFilter(gameFilters[(index + direction + gameFilters.length) % gameFilters.length].id);
  }

  function previewGame(game: Game) {
    setCursor(game);
    setPreview(game);
  }

  function move(direction: Direction) {
    const index = filtered.indexOf(current);
    const step = direction === 'up' || direction === 'left' ? -1 : 1;
    const count = filtered.length;
    let next = (index + step + count) % count;
    // The projected screen has three columns. Clamp the last row to its final tile.
    if (!selected && count > 3 && (direction === 'up' || direction === 'down')) {
      const rows = Math.ceil(count / 3);
      const row = (Math.floor(index / 3) + step + rows) % rows;
      next = Math.min(row * 3 + index % 3, count - 1);
    }
    if (selected) onSelectGame(filtered[next].id, filter);
    else {
      grid.current?.children[next]?.scrollIntoView({ block: 'nearest' });
      previewGame(filtered[next]);
    }
  }

  function activate() {
    if (!selected) return onSelectGame(current.id, filter);
    const player = video.current;
    if (player?.paused) void player.play().catch(() => {});
    else player?.pause();
  }

  function togglePreview() {
    if (selected) return activate();
    setCursor(current);
    setPreview(preview ? undefined : current);
  }

  const controlButton = (name: Control, label: string, action: () => void) => (
    <HandheldButton key={name} name={name} label={label} action={action} feedback={feedback} />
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
        <div className="game-grid" ref={grid} hidden={!!selected}>
          {filtered.map(game => {
            const active = !selected && preview === game;
            return (
              <button key={game.id} data-game={game.id} data-current={(projected && cursor === game) || undefined} className="game-tile" aria-label={game.title}
                data-hovered={hovered === game || undefined}
                onPointerEnter={event => {
                  if (event.pointerType === 'touch') return;
                  setHovered(game);
                  previewGame(game);
                }}
                onPointerLeave={() => { setHovered(undefined); setPreview(undefined); }}
                onFocus={event => { if (event.currentTarget.matches(':focus-visible')) previewGame(game); }}
                onBlur={() => setPreview(current => current === game ? undefined : current)}
                onClick={() => onSelectGame(game.id, filter)}>
                <span className="game-media">
                  <img loading="lazy" src={assetUrl(game.poster)} alt="" />
                  {active && <video src={assetUrl(game.video)} poster={assetUrl(game.poster)} autoPlay muted loop playsInline
                    onError={event => { event.currentTarget.hidden = true; }} />}
                  <span className="game-index">{String(games.indexOf(game) + 1).padStart(2, '0')}</span>
                </span>
                <span>{game.title}</span>
              </button>
            );
          })}
          <div ref={popup} className="game-popup" hidden={!hovered} aria-hidden="true">
            <strong>{hovered?.title}</strong>
            <span className="detail-label">{hovered?.category}</span>
            {hovered?.description}
          </div>
        </div>
        {selected && (
          <article className="game-detail" key={selected.id} tabIndex={0}>
            <div className="featured-game">
              <div className="game-media">
                {mounted ? <video ref={video} src={assetUrl(selected.video)} poster={assetUrl(selected.poster)} aria-label={selected.alt}
                  autoPlay muted loop playsInline /> : <img src={assetUrl(selected.poster)} alt={selected.alt} />}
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
          {(['up', 'down', 'left', 'right'] as const).map(direction =>
            controlButton(direction, 'Move ' + direction, () => move(direction)))}
          {(['l', 'zl', 'y'] as const).map(name => controlButton(name, 'Previous filter', () => cycleFilter(-1)))}
          {(['r', 'zr', 'x'] as const).map(name => controlButton(name, 'Next filter', () => cycleFilter(1)))}
          {controlButton('minus', 'Previous game', () => move('left'))}
          {controlButton('plus', 'Next game', () => move('right'))}
          {controlButton('a', selected ? 'Play or pause video' : 'Open game', activate)}
          {controlButton('b', 'Back', () => selected ? onSelectFilter(filter) : preview ? setPreview(undefined) : onBackToDesk?.())}
          {controlButton('capture', 'Toggle game preview', togglePreview)}
          {controlButton('auxiliary', 'Show all games from the start', () => {
            if (selected || filter !== 'all') onSelectFilter('all');
            previewGame(games[0]);
            grid.current?.scrollTo(0, 0);
          })}
          {onBackToDesk && controlButton('home', 'Back to desk', onBackToDesk)}
          {(['left-stick', 'right-stick'] as const).map(name => (
            <HandheldButton key={name} name={name} feedback={feedback} scrollTarget={grid} action={activate}
              label={name + ': drag vertically or use up/down to scroll, press to ' + (selected ? 'play or pause' : 'open')} />
          ))}
        </div>
      )}
    </>
  );
}
