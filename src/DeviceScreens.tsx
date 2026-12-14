import { play } from './sfx';
import { useEffect, useRef, useState, type RefObject } from 'react';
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

function Career({ start, end }: { start: number; end?: number }) {
  return (
    <ol className="career-list" start={start + 1}>
      {portfolio.experience.slice(start, end).map(role => (
        <li key={role.company}>
          <h2>{role.company}</h2>
          <p className="job-line">{role.role} · {role.dates}</p>
          <p>{role.summary}</p>
        </li>
      ))}
    </ol>
  );
}

const bookmarks = [
  { label: 'Experience', path: 'M3 8L21 7 21 20 3 21Z M8 7V4L15 3 16 7 M3 11Q12 15 21 11 M11 12V15H13V12' },
  { label: 'About me', path: 'M12 3C5 3 6 13 12 12S18 3 12 3 M3 21C4 11 20 11 21 20Z' },
  { label: 'Download CV', path: 'M12 2L11.5 15 M6 10L12 16 18 9 M3 16L3 21 21 20 21 16' },
];

export function NotebookDevice({
  screenRef,
  projected,
}: {
  screenRef?: RefObject<HTMLDivElement | null>;
  projected: boolean;
}) {
  const [page, setPage] = useState(0);
  const [single, setSingle] = useState(false);
  const touch = useRef(0);
  const wheel = useRef({ time: 0, delta: 0, turned: false });
  const section = Math.floor(page / 2);
  const current = single ? page : section * 2;
  const step = single ? 1 : 2;
  const last = single ? 3 : 2;

  useEffect(() => {
    const query = window.matchMedia('(max-aspect-ratio: 1/1)');
    const update = () => setSingle(!projected && query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [projected]);

  function goTo(next: number) {
    if (next === current) return;
    play('page');
    setPage(next);
  }

  function turn(direction: number) {
    goTo(Math.max(0, Math.min(last, current + direction * step)));
  }

  const pages = [
    <>
      <h1>Experience</h1>
      <Career start={0} end={3} />
    </>,
    <Career start={3} />,
    <>
      <h1>About me</h1>
      <figure className="notebook-photo">
        <img src={assetUrl(original.about.imageSmall)} alt={original.about.imageAlt} width="184" height="184" />
        <figcaption>{portfolio.name} · {portfolio.location}</figcaption>
      </figure>
      <p>{portfolio.intro}</p>
      <p>{original.about.paragraphs[1]}</p>
    </>,
    <>
      <h2 className="ink-heading">Education</h2>
      {portfolio.education.map(item => (
        <div key={item.school}>
          <h3>{item.title}</h3>
          <p>{item.school}</p>
          <p>{item.detail}</p>
        </div>
      ))}
      <h2 className="ink-heading">Skills</h2>
      <p>Unity &amp; C# for gameplay, XR interactions and real-time 3D.</p>
      <p>MediaPipe body tracking, Mirror multiplayer, Steamworks integration and Unity content delivery.</p>
    </>,
  ];

  return (
    <div ref={screenRef} className="desk-device-screen desk-notebook-screen" data-overlay={!projected || undefined}
      onWheel={event => {
        if (event.ctrlKey || !event.deltaY) return;
        const gesture = wheel.current;
        if (event.timeStamp - gesture.time > 160 || gesture.delta * event.deltaY < 0) {
          gesture.delta = 0;
          gesture.turned = false;
        }
        gesture.time = event.timeStamp;
        if (gesture.turned) return;
        gesture.delta += event.deltaY * (event.deltaMode ? 40 : 1);
        if (Math.abs(gesture.delta) >= 36) {
          turn(Math.sign(gesture.delta));
          gesture.turned = true;
        }
      }}
      onTouchStart={event => { touch.current = event.touches[0].clientX; }}
      onTouchEnd={event => {
        const dx = touch.current - event.changedTouches[0].clientX;
        if (Math.abs(dx) > 45) turn(Math.sign(dx));
      }}
      onKeyDown={event => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          turn(event.key === 'ArrowRight' ? 1 : -1);
        }
      }}>
      <div className="notebook-spread" data-single={single || undefined}>
        {pages.map((content, index) => (
          <section key={index} className="notebook-page"
            data-before={index < current || undefined}
            data-after={index >= current + step || undefined}
            aria-hidden={index < current || index >= current + step}>
            {content}
            <span className="folio">{index + 1} / 4</span>
          </section>
        ))}
        <button className="page-edge previous" aria-label="Previous page" disabled={!current} onClick={() => turn(-1)}>←</button>
        <button className="page-edge next" aria-label="Next page" disabled={current === last} onClick={() => turn(1)}>→</button>
        <nav aria-label="Notebook bookmarks" className="bookmarks">
          {bookmarks.map(({ label, path }, index) => {
            const tab = <><svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>{label}</>;
            return index === 2
              ? <a key={label} href={assetUrl(portfolio.cv)} download>{tab}</a>
              : <button key={label} aria-pressed={section === index} onClick={() => goTo(index * 2)}>{tab}</button>;
          })}
        </nav>
        <span className="notebook-status" aria-live="polite">{bookmarks[section].label}, page {current + 1} of 4</span>
      </div>
    </div>
  );
}
