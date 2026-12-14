import { play, readMute, setMute } from './sfx';
import { useCallback, useEffect, useRef, useState } from 'react';
import portfolio from './content/portfolio.json';
import { assetUrl } from './assetUrl';
import {
  currentPath,
  destinations,
  filterPath,
  getMeta,
  getPage,
  isPlainClick,
  portfolioUrl,
  type Page,
  type GameFilter,
} from './portfolioRoutes';
import Socials from './Socials';
import Workstation, { ContactButton, contactPopoverId } from './Workstation';

export default function App({ page: initialPage }: { page: Page }) {
  const [page, setPage] = useState<Page>(initialPage);
  const [muted, setMuted] = useState(false);
  useEffect(() => setMuted(readMute()), []);
  const toggleSound = useCallback(() => {
    const next = !muted;
    setMute(next);
    setMuted(next);
  }, [muted]);
  useEffect(() => {
    const onMuteKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'm' || event.defaultPrevented || event.repeat ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement &&
          (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;
      event.preventDefault();
      toggleSound();
    };
    window.addEventListener('keydown', onMuteKey);
    return () => window.removeEventListener('keydown', onMuteKey);
  }, [toggleSound]);
  const contactPanel = useRef<HTMLElement>(null);
  const isZoomed = page.kind !== 'home';

  const changePage = useCallback((next: Page) => {
    if (page.kind === 'home' && next.kind !== 'home') {
      play(next.kind === 'experience' ? 'book' : 'device');
    } else if (page.kind === 'experience' && next.kind === 'home') {
      play('bookClose');
    } else if (next.kind === 'home' && (page.kind === 'games' || page.kind === 'work')) {
      play('return');
    }
    setPage(next);
  }, [page.kind]);

  const navigatePath = useCallback((path: string, filter?: GameFilter) => {
    const next = getPage(path);
    changePage(next.kind === 'games' && filter ? { ...next, filter } : next);
    window.history.pushState({ filter }, '', portfolioUrl(path));
    document.title = getMeta(path).title;
  }, [changePage]);

  useEffect(() => {
    const onPopState = () => {
      const path = currentPath(location.pathname);
      const next = getPage(path);
      if (next.kind === 'games' && next.gameId) next.filter = history.state?.filter ?? 'all';
      changePage(next);
      document.title = getMeta(path).title;
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [changePage]);

  useEffect(() => {
    const openContactLink = () => {
      const panel = contactPanel.current;
      if (location.hash === `#${contactPopoverId}` && panel?.showPopover && !panel.matches(':popover-open')) panel.showPopover();
    };
    openContactLink();
    window.addEventListener('hashchange', openContactLink);
    return () => window.removeEventListener('hashchange', openContactLink);
  }, []);

  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <main id="main" className="home-main" tabIndex={-1}>
        <section className="desk-home" id="home" aria-labelledby="home-title" data-zoomed={isZoomed || undefined}>
          <div className="desk-stage">
            <Workstation
              page={page}
              onNavigate={navigatePath}
              onBackToDesk={() => navigatePath('')}
              onSelectCase={id => navigatePath(`work/${id}`)}
              onSelectGame={(id, filter) => navigatePath(`games/${id}`, filter)}
              onSelectFilter={filter => navigatePath(filterPath(filter))}
            />
          </div>
          <nav className="site-width desk-destinations" aria-label="Explore the workstation" inert={isZoomed || undefined}>
            {destinations.map(id => (
              <a
                key={id}
                href={portfolioUrl(id)}
                onClick={event => {
                  if (!isPlainClick(event)) return;
                  event.preventDefault();
                  navigatePath(id);
                }}
              >
                {portfolio.sections[id].short}
              </a>
            ))}
            <ContactButton />
          </nav>
          <section ref={contactPanel} className="contact-popover" id={contactPopoverId} popover="auto" aria-labelledby="contact-title">
            <h2 id="contact-title">{portfolio.contact.title}</h2>
            <p>{portfolio.contact.description}</p>
            <Socials />
            <a className="cv-link" href={assetUrl(portfolio.cv)} download>Download CV</a>
            <button type="button" className="contact-close" aria-label="Close contact" popoverTarget={contactPopoverId} popoverTargetAction="hide">×</button>
          </section>
        </section>
      </main>
      <button className="desk-sound" type="button" aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
        title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
        onClick={toggleSound}>
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3Z" />
          <path d={muted ? 'M16 9l6 6m0-6-6 6' : 'M16 9q3 3 0 6m3-9q6 6 0 12'} />
        </svg>
        <span>{muted ? 'Unmute' : 'Mute'} <small>[M]</small></span>
      </button>
    </>
  );
}
