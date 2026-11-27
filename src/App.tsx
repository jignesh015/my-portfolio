import { useEffect, useRef } from 'react';
import portfolio from './content/portfolio.json';
import original from './content/site.json';
import { assetUrl } from './assetUrl';
import { destinations, portfolioUrl, type CaseStudy, type Page } from './portfolioRoutes';
import Socials from './Socials';
import Workstation, { ContactButton, contactPopoverId } from './Workstation';
import GameLibrary from './GameLibrary';

function DownloadCV() {
  return <a className="cv-link" href={assetUrl(portfolio.cv)} download>Download CV</a>;
}

function Header({ page }: { page: Page }) {
  return <header className={page.kind === 'home' ? 'masthead masthead-home' : 'masthead'}><div className="site-width masthead-inner">
    <a className="identity" href={portfolioUrl()}><img src={assetUrl('favicon.svg')} width="38" height="32" alt="" /><span>{portfolio.alias}</span></a>
    <nav className="top-nav" aria-label="Main navigation">
      {destinations.map(id => <a href={portfolioUrl(id)} key={id} aria-current={page.kind === id ? 'page' : undefined}>{portfolio.sections[id].short}</a>)}
      {page.kind === 'home' ? <ContactButton /> : <a href="#contact">Contact</a>}
    </nav>
    <DownloadCV />
  </div></header>;
}

function Home() {
  const contactPanel = useRef<HTMLElement>(null);

  useEffect(() => {
    const openContactLink = () => {
      const panel = contactPanel.current;
      if (location.hash === `#${contactPopoverId}` && panel?.showPopover && !panel.matches(':popover-open')) panel.showPopover();
    };
    openContactLink();
    window.addEventListener('hashchange', openContactLink);
    return () => window.removeEventListener('hashchange', openContactLink);
  }, []);

  return <section className="desk-home" id="home" aria-labelledby="home-title">
    <div className="desk-stage">
      <div className="desk-intro">
        <h1 id="home-title">{portfolio.name}</h1>
        <p className="intro-role">{portfolio.role}</p>
        <p className="intro-location">{portfolio.location}</p>
        <p className="intro-text">{portfolio.intro}</p>
        <a className="text-action desktop-work-link" href={portfolioUrl('work')}>Explore professional work</a>
      </div>
      <Workstation />
    </div>
    <nav className="site-width desk-destinations" aria-label="Explore the workstation">
      {destinations.map(id => <a key={id} href={portfolioUrl(id)}>{portfolio.sections[id].short}</a>)}
      <ContactButton />
    </nav>
    <section ref={contactPanel} className="contact-popover" id={contactPopoverId} popover="auto" aria-labelledby="contact-title">
      <h2 id="contact-title">{portfolio.contact.title}</h2>
      <p>{portfolio.contact.description}</p>
      <Socials />
      <button type="button" className="contact-close" aria-label="Close contact" popoverTarget={contactPopoverId} popoverTargetAction="hide">×</button>
    </section>
  </section>;
}

function BackToDesk() {
  return <a className="back-to-desk" href={portfolioUrl()}>Back to desk</a>;
}

function CaseVisual({ study }: { study: CaseStudy }) {
  if (study.id === 'bodymirror') {
    return <figure className="case-visual case-laptop">
      <img src={assetUrl('images/workstation/laptop-bodymirror.webp')} alt="An illustration of body tracking displayed on the workstation laptop." width="960" height="790" />
      <figcaption>Body-tracking illustration</figcaption>
    </figure>;
  }
  if (study.id === 'unity-framework') {
    return <div className="case-visual case-diagram" aria-label="A shared Unity framework supports project-specific content and interactions">
      <span className="diagram-main">Shared Unity framework</span>
      <div className="diagram-branches"><span>Project content</span><span>Project interactions</span></div>
    </div>;
  }
  return <div className="case-visual case-diagram" aria-label="Club Werewolf room systems connect furniture decoration and Steam items">
    <span className="diagram-main">Player rooms</span>
    <div className="diagram-branches"><span>Furniture decoration</span><span>Steam items</span></div>
  </div>;
}

function Work({ study }: { study: CaseStudy }) {
  return <section className="site-width content-page work-page" aria-labelledby="case-title">
    <BackToDesk />
    <div className="section-heading">
      <p>{portfolio.sections.work.title}</p>
      <nav className="case-nav" aria-label="Case studies">
        {portfolio.cases.map(item => <a href={portfolioUrl(`work/${item.id}`)} key={item.id} aria-current={study.id === item.id ? 'page' : undefined}>{item.label}</a>)}
      </nav>
    </div>
    <article className="case-study">
      <header className="case-lead">
        <p className="detail-label">{study.company} · {study.category}</p>
        <h1 id="case-title">{study.title}</h1>
        <p className="case-summary">{study.summary}</p>
        <ul className="technology" aria-label="Technologies">{study.stack.map(item => <li key={item}>{item}</li>)}</ul>
      </header>
      <CaseVisual study={study} />
      <div className="case-body">
        <section><h2>The problem</h2><p>{study.problem}</p></section>
        <section><h2>What I worked on</h2><p>{study.contribution}</p><p>{study.detail}</p></section>
        {'link' in study && study.link && <a className="text-action" href={study.link.url}>{study.link.label}</a>}
      </div>
    </article>
  </section>;
}

function Experience() {
  return <section className="site-width content-page experience-page" aria-labelledby="experience-title">
    <BackToDesk />
    <div className="experience-heading">
      <div><h1 id="experience-title">Experience</h1><p>Game development, XR, and real-time 3D work in India and the UK.</p><DownloadCV /></div>
      <img src={assetUrl('images/workstation/experience-notebook.webp')} width="680" height="680" alt="" />
    </div>
    <div className="experience-content">
      <section aria-labelledby="roles-title"><h2 id="roles-title">Roles</h2>
        <ol className="career-list">{portfolio.experience.map(role => <li key={role.company}>
          <p className="detail-label">{role.dates}</p>
          <div><h3>{role.company}</h3><p className="career-role">{role.role}</p><p>{role.summary}</p></div>
        </li>)}</ol>
      </section>
      <aside>
        <section aria-labelledby="education-title"><h2 id="education-title">Education</h2>
          {portfolio.education.map(item => <div className="education-entry" key={item.school}><h3>{item.title}</h3><p>{item.school}</p><p className="detail-label">{item.detail}</p></div>)}
        </section>
        <section aria-labelledby="skills-title"><h2 id="skills-title">Skills</h2>
          <p>Unity and C# for gameplay, XR interactions and real-time 3D.</p>
          <p>MediaPipe body tracking, Mirror multiplayer, Steamworks integration, and Unity content delivery.</p>
        </section>
        <section className="personal-note" aria-labelledby="off-desk"><img src={assetUrl(original.about.imageSmall)} width="72" height="72" alt={original.about.imageAlt} loading="lazy" /><div><h2 id="off-desk">Away from the desk</h2><p>{original.about.paragraphs[1]}</p></div></section>
      </aside>
    </div>
  </section>;
}

export default function App({ page }: { page: Page }) {
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <Header page={page} />
    <main id="main" className={page.kind === 'home' ? 'home-main' : undefined} tabIndex={-1}>
      {page.kind === 'home' && <Home />}
      {page.kind === 'work' && <Work study={page.study} />}
      {page.kind === 'games' && <div className="site-width content-page games-page"><BackToDesk /><GameLibrary gameId={page.gameId} initialFilter={page.filter} /></div>}
      {page.kind === 'experience' && <Experience />}
    </main>
    {page.kind !== 'home' && <footer className="portfolio-footer" id="contact"><div className="site-width footer-inner">
      <div><h2>{portfolio.contact.title}</h2><p>{portfolio.contact.description}</p></div>
      <Socials />
    </div></footer>}
  </>;
}
