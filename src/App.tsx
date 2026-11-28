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
} from './portfolioRoutes';
import Socials from './Socials';
import Workstation, { ContactButton, contactPopoverId } from './Workstation';

function DownloadCV() {
  return <a className="cv-link" href={assetUrl(portfolio.cv)} download>Download CV</a>;
}

function Header({
  page,
  isZoomed,
  onNavigate,
}: {
  page: Page;
  isZoomed: boolean;
  onNavigate: (path: string) => void;
}) {
  return (
    <header className="masthead masthead-home" data-zoomed={isZoomed || undefined} inert={isZoomed || undefined}>
      <div className="site-width masthead-inner">
        <a
          className="identity"
          href={portfolioUrl()}
          onClick={event => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            onNavigate('');
          }}
        >
          <img src={assetUrl('favicon.svg')} width="38" height="32" alt="" />
          <span>{portfolio.alias}</span>
        </a>
        <nav className="top-nav" aria-label="Main navigation">
          {destinations.map(id => (
            <a
              href={portfolioUrl(id)}
              key={id}
              aria-current={page.kind === id ? 'page' : undefined}
              onClick={event => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                onNavigate(id);
              }}
            >
              {portfolio.sections[id].short}
            </a>
          ))}
          <ContactButton />
        </nav>
        <DownloadCV />
      </div>
    </header>
  );
}

export default function App({ page: initialPage }: { page: Page }) {
  const [page, setPage] = useState<Page>(initialPage);
  const contactPanel = useRef<HTMLElement>(null);
  const isZoomed = page.kind !== 'home';

  const navigatePath = useCallback((path: string) => {
    setPage(getPage(path));
    window.history.pushState(null, '', portfolioUrl(path));
    document.title = getMeta(path).title;
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const path = currentPath(location.pathname);
      setPage(getPage(path));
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
      <Header page={page} isZoomed={isZoomed} onNavigate={navigatePath} />
      <main id="main" className="home-main" tabIndex={-1}>
        <section className="desk-home" id="home" aria-labelledby="home-title" data-zoomed={isZoomed || undefined}>
          <div className="desk-stage">
            <div className="desk-intro" inert={isZoomed || undefined}>
              <h1 id="home-title">{portfolio.name}</h1>
              <p className="intro-role">{portfolio.role}</p>
              <p className="intro-location">{portfolio.location}</p>
              <p className="intro-text">{portfolio.intro}</p>
              <a
                className="text-action desktop-work-link"
                href={portfolioUrl('work')}
                onClick={event => {
                  if (!isPlainClick(event)) return;
                  event.preventDefault();
                  navigatePath('work');
                }}
              >
                Explore professional work
              </a>
            </div>
            <Workstation
              page={page}
              onNavigate={navigatePath}
              onBackToDesk={() => navigatePath('')}
              onSelectCase={id => navigatePath(`work/${id}`)}
              onSelectGame={id => navigatePath(`games/${id}`)}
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
            <button type="button" className="contact-close" aria-label="Close contact" popoverTarget={contactPopoverId} popoverTargetAction="hide">×</button>
          </section>
        </section>
      </main>
    </>
  );
}
