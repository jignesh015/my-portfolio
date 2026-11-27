import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import portfolio from './content/portfolio.json';
import { compact, desktop } from './content/desk-framing.json';
import { destinations, portfolioUrl, type DeskDestination } from './portfolioRoutes';
import Socials from './Socials';

const WorkstationScene = lazy(() => import('./WorkstationScene'));
export const contactPopoverId = 'contact';

export function ContactButton({ className }: { className?: string }) {
  return <button type="button" className={className ?? 'contact-trigger'} popoverTarget={contactPopoverId}>
    {portfolio.contact.label}
  </button>;
}

function hotspotStyle(id: DeskDestination): CSSProperties {
  const [left, top, right, bottom] = desktop.bounds[id];
  const [compactLeft, compactTop, compactRight, compactBottom] = compact.bounds[id];
  return {
    '--desk-hitbox': `${top}% ${100 - right}% ${100 - bottom}% ${left}%`,
    '--compact-hitbox': `${compactTop}% ${100 - compactRight}% ${100 - compactBottom}% ${compactLeft}%`,
  } as CSSProperties;
}

class SceneBoundary extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function Workstation() {
  const phoneScreen = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [settled, setSettled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [compactScreen, setCompactScreen] = useState(false);
  const [focus, setFocus] = useState<DeskDestination | null>(null);
  const markReady = useCallback(() => setReady(true), []);
  const markSettled = useCallback(() => setSettled(true), []);
  const showBackground = useCallback(() => {
    setReady(false);
    setSettled(false);
    setLive(false);
  }, []);

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const touchTargets = matchMedia('(max-width: 980px), (max-height: 650px), (pointer: coarse)');
    const updateMotion = () => setReducedMotion(motion.matches);
    const updateScreen = () => setCompactScreen(touchTargets.matches);
    updateMotion();
    updateScreen();
    const frame = requestAnimationFrame(() => setLive(Boolean(window.WebGL2RenderingContext)));
    motion.addEventListener('change', updateMotion);
    touchTargets.addEventListener('change', updateScreen);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', updateMotion);
      touchTargets.removeEventListener('change', updateScreen);
    };
  }, []);

  return <div className="workstation">
    <div className="desk-frame" data-ready={ready || undefined} style={{
      '--desk-aspect': desktop.aspect,
      '--compact-aspect': compact.aspect,
    } as CSSProperties}>
      {live && <div className="desk-webgl" aria-hidden="true">
        <SceneBoundary onFailure={showBackground}>
          <Suspense fallback={null}><WorkstationScene focus={focus} reducedMotion={reducedMotion} phoneScreen={phoneScreen}
            onReady={markReady} onSettled={markSettled} onFailure={showBackground} /></Suspense>
        </SceneBoundary>
      </div>}
      <div className="desk-hotspots" inert={!settled}>
        {destinations.map(id => <a key={id} className="desk-hotspot" style={hotspotStyle(id)} href={portfolioUrl(id)}
          onFocus={() => setFocus(id)} onBlur={() => setFocus(null)}
          onPointerEnter={event => { if (event.pointerType !== 'touch') setFocus(id); }} onPointerLeave={() => setFocus(null)}>
          <span>{portfolio.sections[id].title}</span>
        </a>)}
      </div>
      <div ref={phoneScreen} className="desk-phone" inert={!ready} data-compact={compactScreen || undefined}>
        <div className="desk-phone-contacts" inert={compactScreen}>
          <h2>{portfolio.contact.label}</h2>
          <Socials />
        </div>
        {compactScreen && <ContactButton className="desk-phone-open" />}
      </div>
    </div>
  </div>;
}
