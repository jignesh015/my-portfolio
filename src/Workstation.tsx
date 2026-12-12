import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import portfolio from './content/portfolio.json';
import { compact, desktop } from './content/desk-framing.json';
import { LaptopDevice, NotebookDevice } from './DeviceScreens';
import GameLibrary from './GameLibrary';
import { destinations, isPlainClick, portfolioUrl, type DeskDestination, type GameFilter, type Page } from './portfolioRoutes';
import Socials from './Socials';

const WorkstationScene = lazy(() => import('./WorkstationScene'));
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
  const phoneScreen = useRef<HTMLDivElement>(null);
  const deviceScreen = useRef<HTMLDivElement>(null);
  const handheldControls = useRef<HTMLDivElement>(null);
  const backButtonRef = useRef<HTMLButtonElement>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const prevActiveRef = useRef<DeskDestination | null>(activeDestination);

  const [lampOn, setLampOn] = useState(true);
  const busButton = useRef<HTMLButtonElement>(null);
  const [launch, setLaunch] = useState(0);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [settled, setSettled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [compactScreen, setCompactScreen] = useState(false);
  const [useOverlay, setUseOverlay] = useState(false);
  const [focus, setFocus] = useState<DeskDestination | null>(null);
  const [renderedDestination, setRenderedDestination] = useState<DeskDestination | null>(activeDestination);
  const [renderedPage, setRenderedPage] = useState<Page>(page);

  const projected = live && ready && !useOverlay;

  const markReady = useCallback(() => setReady(true), []);
  const markSettled = useCallback(() => setSettled(true), []);
  const showBackground = useCallback(() => {
    setReady(false);
    setSettled(false);
    setLive(false);
  }, []);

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
    const frame = requestAnimationFrame(() => setLive(Boolean(window.WebGL2RenderingContext)));
    motion.addEventListener('change', updateMotion);
    touchTargets.addEventListener('change', updateScreen);
    smallViewport.addEventListener('change', updateOverlay);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', updateMotion);
      touchTargets.removeEventListener('change', updateScreen);
      smallViewport.removeEventListener('change', updateOverlay);
    };
  }, []);

  useEffect(() => {
    if (page.kind !== 'home') {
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
        requestAnimationFrame(() => trigger.focus({ preventScroll: true }));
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
      if (event.defaultPrevented || event.key !== 'Escape') return;
      const popover = document.getElementById(contactPopoverId);
      if (popover?.matches(':popover-open')) return;
      event.preventDefault();
      onBackToDesk();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDestination, onBackToDesk]);

  return (
    <div className="workstation">
      <div
        className="desk-frame"
        data-ready={ready || undefined}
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
                  reducedMotion={reducedMotion}
                  phoneScreen={phoneScreen}
                  deviceScreen={deviceScreen}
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
        <div className="desk-hotspots" inert={!settled || activeDestination !== null}>
          <button className="desk-hotspot" style={hotspotStyle('lamp')} aria-label="Desk lamp"
            aria-pressed={lampOn} onClick={() => setLampOn(on => !on)}>
            <span>Turn {lampOn ? 'off' : 'on'} lamp</span>
          </button>
          <button ref={busButton} className="desk-hotspot" style={hotspotStyle('bus')} onClick={() => setLaunch(n => n + 1)}>
            <span>Launch bus</span>
          </button>
          {destinations.map(id => (
            <a
              key={id}
              className="desk-hotspot"
              style={hotspotStyle(id)}
              href={portfolioUrl(id)}
              onClick={event => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                lastTriggerRef.current = event.currentTarget;
                onNavigate(id);
              }}
              onFocus={() => setFocus(id)}
              onBlur={() => setFocus(null)}
              onPointerEnter={event => {
                if (event.pointerType !== 'touch') setFocus(id);
              }}
              onPointerLeave={() => setFocus(null)}
            >
              <span>{portfolio.sections[id].title}</span>
            </a>
          ))}
        </div>
        <div ref={phoneScreen} className="desk-phone" inert={!ready || activeDestination !== null} data-compact={compactScreen || undefined}>
          <div className="desk-phone-contacts" inert={compactScreen}>
            <h2>{portfolio.contact.label}</h2>
            <Socials />
          </div>
          {compactScreen && <ContactButton className="desk-phone-open" />}
        </div>
        {renderedDestination === 'work' && renderedPage.kind === 'work' && (
          <LaptopDevice
            screenRef={deviceScreen}
            study={renderedPage.study}
            projected={projected}
            onSelectCase={onSelectCase}
          />
        )}
        {renderedDestination === 'games' && renderedPage.kind === 'games' && (
          <GameLibrary
            screenRef={deviceScreen}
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
              <span>Back to desk</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
