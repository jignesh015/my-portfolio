import { play, preloadDeskSounds } from './sfx';
import type { Feedback } from './handheld';
import { Component, Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Flock } from './Flock';
import { preload } from 'react-dom';
import { assetUrl } from './assetUrl';
import portfolio from './content/portfolio.json';
import { compact, desktop } from './content/desk-framing.json';
import { LaptopDevice, NotebookDevice } from './DeviceScreens';
import GameLibrary from './GameLibrary';
import { destinations, isPlainClick, portfolioUrl, type DeskDestination, type GameFilter, type Page } from './portfolioRoutes';
import Socials from './Socials';

const WorkstationScene = lazy(() => import('./WorkstationScene'));
const showWorkPlaceholder = true;
const wallpaperLayers = [
  { id: 'landscape', scale: 1.09 },
  { id: 'mountains', scale: 1.22 },
  { id: 'mid-trees', scale: 1.36 },
  { id: 'near-trees', scale: 1.52 },
];
export const contactPopoverId = 'contact';

export function ContactButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className ?? 'contact-trigger'} popoverTarget={contactPopoverId}>
      {portfolio.contact.label}
    </button>
  );
}

function hotspotStyle(id: keyof typeof desktop.bounds): CSSProperties {
  const [left, top, right, bottom] = desktop.bounds[id];
  const [compactLeft, compactTop, compactRight, compactBottom] = compact.bounds[id];
  return {
    '--desk-hitbox': `${top}% ${100 - right}% ${100 - bottom}% ${left}%`,
    '--compact-hitbox': `${compactTop}% ${100 - compactRight}% ${100 - compactBottom}% ${compactLeft}%`,
  } as CSSProperties;
}

class SceneBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

type Props = {
  page: Page;
  onNavigate: (path: string) => void;
  onBackToDesk: () => void;
  onSelectCase: (id: string) => void;
  onSelectGame: (gameId: string, filter: GameFilter) => void;
  onSelectFilter: (filter: GameFilter) => void;
};

export default function Workstation({
  page,
  onNavigate,
  onBackToDesk,
  onSelectCase,
  onSelectGame,
  onSelectFilter,
}: Props) {
  const activeDestination: DeskDestination | null = page.kind === 'home' ? null : page.kind;
  const lockScreen = useRef<HTMLDivElement>(null);
  const [phoneLabel, setPhoneLabel] = useState('');
  const phoneScreen = useRef<HTMLDivElement>(null);
  const deviceScreen = useRef<HTMLDivElement>(null);
  const feedback = useRef<Feedback | null>(null);
  const handheldControls = useRef<HTMLDivElement>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const restoringTriggerRef = useRef(false);
  const [restoredTrigger, setRestoredTrigger] = useState<string | null>(null);
  const prevActiveRef = useRef<DeskDestination | null>(activeDestination);

  const [lampOn, setLampOn] = useState(true);
  const busButton = useRef<HTMLButtonElement>(null);
  const [launch, setLaunch] = useState(0);
  const wallpaperRef = useRef<HTMLDivElement>(null);
  const [wallpaper, setWallpaper] = useState<'loading' | 'revealing' | 'visible' | 'failed'>('loading');
  const [failed, setFailed] = useState(false);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [showLoadingText, setShowLoadingText] = useState(false);
  const [entered, setEntered] = useState(activeDestination !== null);
  const [flying, setFlying] = useState(false);
  const finishFlight = useCallback(() => setFlying(false), []);
  const [settled, setSettled] = useState(false);
  const [localTime, setLocalTime] = useState('');
  const [localDate, setLocalDate] = useState('');
  const [reducedMotion, setReducedMotion] = useState(false);
  const [compactScreen, setCompactScreen] = useState(false);
  const [useOverlay, setUseOverlay] = useState(false);
  const [focus, setFocus] = useState<DeskDestination | null>(null);
  const [renderedDestination, setRenderedDestination] = useState<DeskDestination | null>(activeDestination);
  const [renderedPage, setRenderedPage] = useState<Page>(page);

  const projected = live && ready && !useOverlay;

  useEffect(() => {
    if (!ready) return;
    const updateTime = () => {
      const now = new Date();
      setLocalTime(new Intl.DateTimeFormat(undefined, {
        hour: 'numeric', minute: '2-digit',
      }).format(now));
      setLocalDate(new Intl.DateTimeFormat('en-GB', {
        weekday: 'short', day: 'numeric', month: 'short',
      }).format(now));
    };
    updateTime();
    const timer = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(timer);
  }, [ready]);

  useEffect(() => {
    if (ready || failed || entered || activeDestination !== null || showLoadingText) return;
    const reveal = () => setShowLoadingText(true);
    const onKeyDown = (event: KeyboardEvent) => {
      if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) reveal();
    };
    window.addEventListener('click', reveal);
    window.addEventListener('wheel', reveal, { passive: true });
    window.addEventListener('touchmove', reveal, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', reveal);
      window.removeEventListener('wheel', reveal);
      window.removeEventListener('touchmove', reveal);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [ready, failed, entered, activeDestination, showLoadingText]);

  useEffect(() => {
    if (!flying) return;
    if (reducedMotion || activeDestination !== null) {
      setFlying(false);
      setEntered(true);
      return;
    }
    const timer = window.setTimeout(() => setEntered(true), 1000);
    return () => window.clearTimeout(timer);
  }, [flying, reducedMotion, activeDestination]);

  useEffect(() => {
    if (wallpaper !== 'loading' || !wallpaperRef.current) return;
    const images = Array.from(wallpaperRef.current.querySelectorAll('img'));
    let cancelled = false;
    let frame = 0;
    const timeout = window.setTimeout(() => setWallpaper('failed'), 6000);
    Promise.all(images.map(image => image.decode())).then(
      () => {
        if (cancelled) return;
        window.clearTimeout(timeout);
        // SVG decode doesn't rasterize the scaled layers. Give the compositor
        // a few frames to paint and upload them before starting the clock.
        let remaining = 8;
        const prepare = () => {
          if (--remaining > 0) frame = requestAnimationFrame(prepare);
          else setWallpaper('revealing');
        };
        if (reducedMotion || entered) setWallpaper('visible');
        else frame = requestAnimationFrame(prepare);
      },
      () => { if (!cancelled) setWallpaper('failed'); },
    );
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timeout);
    };
  }, [wallpaper, reducedMotion, entered]);

  useEffect(() => {
    if (wallpaper !== 'revealing' || !wallpaperRef.current) return;
    if (reducedMotion || entered) {
      setWallpaper('visible');
      return;
    }
    // Transform and opacity can run on the compositor even when the main thread is busy.
    // Linear x and cubic y reproduce the original 1 - (1 - t)^3 easing.
    const duration = 1150;
    const animations = Array.from(wallpaperRef.current.querySelectorAll('img')).flatMap((image, index) => {
      const timing = { delay: index * 200, fill: 'both' as const };
      return [
        image.animate(
          [{ transform: `scale(${wallpaperLayers[index].scale})` }, { transform: 'scale(1)' }],
          { ...timing, duration, easing: 'cubic-bezier(.333333, 1, .666667, 1)' },
        ),
        image.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, duration: duration / 2.2 }),
      ];
    });
    let cancelled = false;
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (!cancelled) setWallpaper('visible');
    });
    return () => {
      cancelled = true;
      animations.forEach(animation => animation.cancel());
    };
  }, [wallpaper, reducedMotion, entered]);

  const markReady = useCallback(() => setReady(true), []);
  useEffect(() => {
    if (settled || failed) preloadDeskSounds();
  }, [settled, failed]);

  const markSettled = useCallback(() => setSettled(true), []);
  const showBackground = useCallback(() => {
    setFailed(true);
    setReady(false);
    setSettled(false);
    setLive(false);
  }, []);

  useEffect(() => {
    if (failed || live) return;
    if (wallpaper === 'failed' || activeDestination || reducedMotion) {
      setLive(true);
      return;
    }
    if (wallpaper !== 'visible' || !wallpaperRef.current) return;

    // The final parallax frame starts the ::after fade. Let it paint before
    // mounting WebGL, even when the scene module and models are already cached.
    let cancelled = false;
    let frame = requestAnimationFrame(async () => {
      const fades = wallpaperRef.current?.getAnimations({ subtree: true })
        .filter(animation => 'transitionProperty' in animation && animation.transitionProperty === 'opacity') ?? [];
      await Promise.allSettled(fades.map(fade => fade.finished));
      if (!cancelled) frame = requestAnimationFrame(() => setLive(true));
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [wallpaper, activeDestination, reducedMotion, failed, live]);

  const handleZoomSettled = useCallback((destination: DeskDestination | null) => {
    if (destination === null) {
      setRenderedDestination(null);
    } else {
      requestAnimationFrame(() => backButtonRef.current?.focus({ preventScroll: true }));
    }
  }, []);

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const touchTargets = matchMedia('(max-width: 980px), (max-height: 650px), (pointer: coarse)');
    const smallViewport = matchMedia('(max-width: 839px), (max-height: 520px)');
    const updateMotion = () => setReducedMotion(motion.matches);
    const updateScreen = () => setCompactScreen(touchTargets.matches);
    const updateOverlay = () => setUseOverlay(smallViewport.matches);
    updateMotion();
    updateScreen();
    updateOverlay();
    // Download models during the fade, leaving module evaluation and WebGL for afterwards.
    if (window.WebGL2RenderingContext) {
      for (const path of [portfolio.desk.model, 'models/night.glb']) {
        preload(assetUrl(path), { as: 'fetch', crossOrigin: 'anonymous' });
      }
    } else showBackground();
    motion.addEventListener('change', updateMotion);
    touchTargets.addEventListener('change', updateScreen);
    smallViewport.addEventListener('change', updateOverlay);
    return () => {
      motion.removeEventListener('change', updateMotion);
      touchTargets.removeEventListener('change', updateScreen);
      smallViewport.removeEventListener('change', updateOverlay);
    };
  }, [showBackground]);

  useEffect(() => {
    if (page.kind !== 'home') {
      setEntered(true);
      setRenderedPage(page);
      setRenderedDestination(page.kind);
      setFocus(null);
    } else if (!projected || reducedMotion) {
      setRenderedDestination(null);
    }
  }, [page, projected, reducedMotion]);

  useEffect(() => {
    const prev = prevActiveRef.current;
    prevActiveRef.current = activeDestination;
    if (prev === null && activeDestination !== null) {
      if (!lastTriggerRef.current && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
        lastTriggerRef.current = document.activeElement;
      }
      if (!projected || reducedMotion) {
        requestAnimationFrame(() => backButtonRef.current?.focus({ preventScroll: true }));
      }
    } else if (prev !== null && activeDestination === null) {
      const trigger = lastTriggerRef.current;
      lastTriggerRef.current = null;
      if (trigger?.isConnected) {
        requestAnimationFrame(() => {
          restoringTriggerRef.current = true;
          setRestoredTrigger(trigger.dataset.destination ?? null);
          trigger.focus({ preventScroll: true });
          restoringTriggerRef.current = false;
        });
      }
    }
  }, [activeDestination, projected, reducedMotion]);

  useEffect(() => {
    if (!projected) {
      for (const ref of [deviceScreen, handheldControls]) {
        const el = ref.current;
        if (!el) continue;
        el.style.transform = '';
        el.style.opacity = '';
        el.style.pointerEvents = '';
      }
    }
  }, [projected, renderedDestination]);

  useEffect(() => {
    if (activeDestination === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (event.key !== 'Escape' && event.key !== ' ')) return;
      if (event.key === ' ') {
        const target = event.target;
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
            (target instanceof HTMLElement && (target.isContentEditable ||
              target.closest('input, textarea, select, [role="textbox"]')))) return;
      }
      const popover = document.getElementById(contactPopoverId);
      if (popover?.matches(':popover-open')) return;
      event.preventDefault();
      if (event.repeat) return;
      onBackToDesk();
    };
    const onSpace = (event: KeyboardEvent) => { if (event.key === ' ') onKeyDown(event); };
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onKeyDown(event); };
    window.addEventListener('keydown', onSpace, true);
    window.addEventListener('keydown', onEscape);
    return () => {
      window.removeEventListener('keydown', onSpace, true);
      window.removeEventListener('keydown', onEscape);
    };
  }, [activeDestination, onBackToDesk]);

  return (
    <div className="workstation">
      <div
        className="desk-frame"
        data-failed={failed || undefined}
        data-ready={ready || undefined}
        data-settled={settled || undefined}
        style={
          {
            '--desk-aspect': desktop.aspect,
            '--compact-aspect': compact.aspect,
          } as CSSProperties
        }
      >
        {live && (
          <div className="desk-webgl" aria-hidden="true">
            <SceneBoundary onFailure={showBackground}>
              <Suspense fallback={null}>
                <WorkstationScene
                  lampOn={lampOn}
                  launch={launch}
                  busButton={busButton}
                  focus={focus}
                  activeDestination={activeDestination}
                  renderedDestination={renderedDestination}
                  projected={projected}
                  entered={entered}
                  entranceSettled={settled}
                  reducedMotion={reducedMotion}
                  lockScreen={lockScreen}
                  phoneScreen={phoneScreen}
                  deviceScreen={deviceScreen}
                  feedback={feedback}
                  handheldControls={handheldControls}
                  onReady={markReady}
                  onSettled={markSettled}
                  onZoomSettled={handleZoomSettled}
                  onFailure={showBackground}
                />
              </Suspense>
            </SceneBoundary>
          </div>
        )}
        <div ref={lockScreen} className="desk-intro" inert={activeDestination !== null}>
          {wallpaper !== 'failed' && (
            <div ref={wallpaperRef} className="desk-wallpaper" data-phase={wallpaper}>
              {wallpaperLayers.map(({ id, scale }) => (
                <Fragment key={id}>
                  {id === 'mid-trees' && flying && <Flock onFinish={finishFlight} />}
                  <img className={`desk-${id}`} src={assetUrl(`models/dusk.svg#${id}`)} alt=""
                    style={wallpaper === 'loading' ? { transform: `scale(${scale})` } : undefined} />
                </Fragment>
              ))}
            </div>
          )}
          <h1 id="home-title">{portfolio.name}</h1>
          <div className="intro-details">
            <p>Senior Unity Developer &middot; Game Dev &middot; XR &middot; C#</p>
            <p className="intro-text">{portfolio.intro}</p>
          </div>
          <time className="desk-lock-date">{localDate}</time>
          <time className="desk-lock-time">{localTime}</time>
        </div>
        {!failed && (live || wallpaper === 'visible') && !settled && activeDestination === null && (
          <button
            type="button"
            className="desk-enter"
            aria-label={ready ? 'Explore the desk' : 'Loading the desk'}
            aria-busy={!ready}
            disabled={!ready || flying || entered}
            onClick={() => {
              play('chime');
              if (reducedMotion || wallpaper !== 'visible') setEntered(true);
              else setFlying(true);
            }}
          >
            <span className="desk-enter-prompt" aria-hidden="true">
              <span className="desk-enter-loader">
                {showLoadingText && <span className="desk-enter-loading-text">Loading<span>...</span></span>}
              </span>
              <svg viewBox="0 0 64 72" fill="none" stroke="currentColor" strokeWidth="2.2"
                strokeLinecap="round" strokeLinejoin="round">
                <circle cx="26" cy="21" r="8" opacity=".55" />
                <g className="desk-enter-action">
                  <circle className="desk-enter-pulse" cx="26" cy="21" r="13" />
                  <path className="desk-enter-hand" fill="#141532"
                    d="M22 41V22a4 4 0 0 1 8 0v13a4 4 0 0 1 8 0v3a4 4 0 0 1 8 0v3a4 4 0 0 1 8 0v8c0 10-6 16-16 16h-2c-8 0-12-4-16-9l-9-12c-3-4 2-9 6-6l5 5Z" />
                </g>
              </svg>
            </span>
          </button>
        )}
        <div className="desk-hotspots" inert={!settled || activeDestination !== null}>
          <button className="desk-hotspot" style={hotspotStyle('lamp')} aria-label="Desk lamp"
            aria-pressed={lampOn} onClick={() => { play('click'); setLampOn(on => !on); }}>
            <span className="desk-callout">Turn {lampOn ? 'off' : 'on'} lamp</span>
          </button>
          <button ref={busButton} className="desk-hotspot" style={hotspotStyle('bus')} onClick={() => { play('bus'); setLaunch(n => n + 1); }}>
            <span className="desk-callout" data-side="left" data-below>Launch bus</span>
          </button>
          {destinations.map(id => (
            <a
              key={id}
              className="desk-hotspot"
              data-destination={id}
              data-restored-focus={restoredTrigger === id || undefined}
              style={hotspotStyle(id)}
              href={portfolioUrl(id)}
              onClick={event => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                lastTriggerRef.current = event.currentTarget;
                onNavigate(id);
              }}
              onFocus={() => {
                if (!restoringTriggerRef.current) {
                  setRestoredTrigger(null);
                  setFocus(id);
                }
              }}
              onBlur={() => { setRestoredTrigger(null); setFocus(null); }}
              onPointerEnter={event => {
                // Hover doesn't move keyboard focus. Keep the restored callout hidden until blur.
                if (event.pointerType !== 'touch') setFocus(id);
              }}
              onPointerLeave={() => setFocus(null)}
            >
              <span className="desk-callout" data-side={id === 'experience' ? 'left' : undefined} data-below={id === 'games' || undefined}>{portfolio.sections[id].title}</span>
            </a>
          ))}
          {!compactScreen && phoneLabel && (
            <div className="phone-callout" aria-hidden="true">
              <span className="desk-callout" data-side="left">{phoneLabel}</span>
            </div>
          )}
        </div>
        <div ref={phoneScreen} className="desk-phone" inert={!settled || activeDestination !== null}
          data-preparing={wallpaper === 'visible' && !entered && !failed || undefined}
          data-compact={compactScreen || undefined}>
          <div className="desk-phone-contacts" inert={compactScreen}>
            <h2>{portfolio.contact.label}</h2>
            <Socials onHighlight={setPhoneLabel} />
          </div>
          {compactScreen && <ContactButton className="desk-phone-open" />}
        </div>
        {renderedDestination === 'work' && renderedPage.kind === 'work' && (showWorkPlaceholder ? (
          <div ref={deviceScreen} className="desk-device-screen desk-laptop-screen" data-overlay={!projected || undefined}>
            <div className="work-placeholder">
              <div>
                {(settled || failed) && (
                  <img src={assetUrl('images/workstation/coffee-break.svg')} alt=""
                    width="400" height="360" fetchPriority="low" decoding="async" />
                )}
              </div>
              <h1>This page<br /> is under<br /> development</h1>
            </div>
          </div>
        ) : (
          <LaptopDevice
            screenRef={deviceScreen}
            study={renderedPage.study}
            projected={projected}
            onSelectCase={onSelectCase}
          />
        ))}
        {renderedDestination === 'games' && renderedPage.kind === 'games' && (
          <GameLibrary
            screenRef={deviceScreen}
            feedback={feedback}
            controlsRef={handheldControls}
            gameId={renderedPage.gameId}
            filter={renderedPage.filter}
            projected={projected}
            onSelectGame={onSelectGame}
            onSelectFilter={onSelectFilter}
            onBackToDesk={onBackToDesk}
          />
        )}
        {renderedDestination === 'experience' && (
          <NotebookDevice screenRef={deviceScreen} projected={projected} />
        )}
        {activeDestination !== null && (
          <div className="desk-back-bar">
            <button ref={backButtonRef} type="button" className="desk-back-button" onClick={onBackToDesk}>
              <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12.5 4.5 7 10l5.5 5.5" />
              </svg>
              <span>Back <small>[Space]</small></span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
