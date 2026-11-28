import type { RefObject } from 'react';
import portfolio from './content/portfolio.json';
import original from './content/site.json';
import { assetUrl } from './assetUrl';
import { isPlainClick, portfolioUrl, type CaseStudy } from './portfolioRoutes';

function CaseVisual({ study }: { study: CaseStudy }) {
  if (study.id === 'bodymirror') {
    return (
      <figure className="case-visual case-laptop">
        <img
          src={assetUrl('images/workstation/laptop-bodymirror.webp')}
          alt="An illustration of body tracking displayed on the workstation laptop."
          width="960"
          height="790"
        />
        <figcaption>Body-tracking illustration</figcaption>
      </figure>
    );
  }
  if (study.id === 'unity-framework') {
    return (
      <div className="case-visual case-diagram" aria-label="A shared Unity framework supports project-specific content and interactions">
        <span className="diagram-main">Shared Unity framework</span>
        <div className="diagram-branches">
          <span>Project content</span>
          <span>Project interactions</span>
        </div>
      </div>
    );
  }
  return (
    <div className="case-visual case-diagram" aria-label="Club Werewolf room systems connect furniture decoration and Steam items">
      <span className="diagram-main">Player rooms</span>
      <div className="diagram-branches">
        <span>Furniture decoration</span>
        <span>Steam items</span>
      </div>
    </div>
  );
}

export function LaptopDevice({
  screenRef,
  study,
  projected,
  onSelectCase,
}: {
  screenRef?: RefObject<HTMLDivElement | null>;
  study: CaseStudy;
  projected: boolean;
  onSelectCase: (id: string) => void;
}) {
  return (
    <div ref={screenRef} className="desk-device-screen desk-laptop-screen" data-overlay={!projected || undefined}>
      <div className="laptop-topbar">
        <p className="laptop-section-label">{portfolio.sections.work.title}</p>
        <nav className="laptop-case-tabs" aria-label="Case studies">
          {portfolio.cases.map(item => (
            <a
              key={item.id}
              href={portfolioUrl(`work/${item.id}`)}
              aria-current={study.id === item.id ? 'page' : undefined}
              onClick={event => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                onSelectCase(item.id);
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </div>
      <article className="laptop-case-body">
        <div className="laptop-case-copy">
          <p className="detail-label">{study.company} · {study.category}</p>
          <h1 id="case-title">{study.title}</h1>
          <p className="case-summary">{study.summary}</p>
          <ul className="technology" aria-label="Technologies">
            {study.stack.map(item => <li key={item}>{item}</li>)}
          </ul>
          <section>
            <h2>The problem</h2>
            <p>{study.problem}</p>
          </section>
          <section>
            <h2>What I worked on</h2>
            <p>{study.contribution}</p>
            <p>{study.detail}</p>
          </section>
          {'link' in study && study.link && (
            <a className="text-action" href={study.link.url} target="_blank" rel="noreferrer">
              {study.link.label}
            </a>
          )}
        </div>
        <CaseVisual study={study} />
      </article>
    </div>
  );
}

export function NotebookDevice({
  screenRef,
  projected,
}: {
  screenRef?: RefObject<HTMLDivElement | null>;
  projected: boolean;
}) {
  return (
    <div ref={screenRef} className="desk-device-screen desk-notebook-screen" data-overlay={!projected || undefined}>
      <div className="notebook-spread">
        <div className="notebook-page notebook-page-left">
          <header className="notebook-header">
            <h1 id="experience-title">Experience</h1>
            <p>Game development, XR, and real-time 3D work in India and the UK.</p>
          </header>
          <section aria-labelledby="roles-title">
            <h2 id="roles-title">Roles</h2>
            <ol className="career-list">
              {portfolio.experience.map(role => (
                <li key={role.company}>
                  <p className="detail-label">{role.dates}</p>
                  <div>
                    <h3>{role.company}</h3>
                    <p className="career-role">{role.role}</p>
                    <p>{role.summary}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <div className="notebook-page notebook-page-right">
          <section aria-labelledby="education-title">
            <h2 id="education-title">Education</h2>
            {portfolio.education.map(item => (
              <div className="education-entry" key={item.school}>
                <h3>{item.title}</h3>
                <p>{item.school}</p>
                <p className="detail-label">{item.detail}</p>
              </div>
            ))}
          </section>
          <section aria-labelledby="skills-title">
            <h2 id="skills-title">Skills</h2>
            <p>Unity and C# for gameplay, XR interactions and real-time 3D.</p>
            <p>MediaPipe body tracking, Mirror multiplayer, Steamworks integration, and Unity content delivery.</p>
          </section>
          <section className="personal-note" aria-labelledby="off-desk">
            <img
              src={assetUrl(original.about.imageSmall)}
              width="72"
              height="72"
              alt={original.about.imageAlt}
              loading="lazy"
            />
            <div>
              <h2 id="off-desk">Away from the desk</h2>
              <p>{original.about.paragraphs[1]}</p>
            </div>
          </section>
          <div className="notebook-cv">
            <a className="cv-link" href={assetUrl(portfolio.cv)} download>Download CV</a>
          </div>
        </div>
      </div>
    </div>
  );
}
