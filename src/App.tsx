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
  const contactPanel = useRef<HTMLElement>(null);
  const isZoomed = page.kind !== 'home';

  const navigatePath = useCallback((path: string, filter?: GameFilter) => {
    const next = getPage(path);
    setPage(next.kind === 'games' && filter ? { ...next, filter } : next);
    window.history.pushState({ filter }, '', portfolioUrl(path));
    document.title = getMeta(path).title;
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const path = currentPath(location.pathname);
      const next = getPage(path);
      if (next.kind === 'games' && next.gameId) next.filter = history.state?.filter ?? 'all';
      setPage(next);
      document.title = getMeta(path).title;
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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
    </>
  );
}
