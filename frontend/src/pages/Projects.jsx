import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faImage, faTriangleExclamation, faHourglassHalf } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../i18n.jsx';
import { api, RETENTION_DAYS } from '../api.js';
import { FullScreenLoader, InkStrip } from '../components/app/MangaLoader.jsx';
import { Notice, PageHeading, errorText } from '../components/app/ui.jsx';
import { AppTabs } from '../components/app/AppNav.jsx';

const DAY_MS = 24 * 60 * 60 * 1000;

// Whole days left before the chapter is deleted automatically.
export function daysLeft(expiresAt) {
  return Math.floor((new Date(expiresAt).getTime() - Date.now()) / DAY_MS);
}

// "Deleted on 12 Jan", or a countdown in the last week, in red.
export function ExpiryNote({ expiresAt, className = '' }) {
  const { lang, t } = useLanguage();
  const s = t.app.projects;
  const days = daysLeft(expiresAt);
  const soon = days <= 7;
  return (
    <p className={`flex items-start gap-1.5 text-xs leading-snug ${soon ? 'font-bold text-manga-red' : 'text-gray-500'} ${className}`}>
      <FontAwesomeIcon icon={faHourglassHalf} className="mt-[0.2em] text-[0.9em]" />
      {soon ? s.expiresSoon(days) : s.expires(formatDate(lang, expiresAt, false))}
    </p>
  );
}

export function formatDate(lang, value, withYear = true) {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { day: 'numeric', month: 'short', ...(withYear && { year: 'numeric' }) })
    .format(new Date(value));
}

function ProjectCard({ project }) {
  const { t } = useLanguage();
  const s = t.app.projects;
  const { total, done, failed, queued, processing } = project.pages;
  const working = queued + processing;
  const finished = total > 0 && done === total;

  return (
    <Link
      to={`/projects/${project.id}`}
      className="group block bg-white border-[4px] border-manga-ink transition-transform hover:-translate-y-1 focus-visible:-translate-y-1"
    >
      <div className="relative aspect-[3/4] bg-manga-panel border-b-[4px] border-manga-ink overflow-hidden">
        {project.coverUrl ? (
          <img src={project.coverUrl} alt="" loading="lazy" className="w-full h-full object-cover object-top" />
        ) : (
          <div className="w-full h-full halftone flex flex-col items-center justify-center gap-2 text-gray-500">
            <FontAwesomeIcon icon={faImage} className="text-3xl" />
            <span className="text-sm font-bold">{s.noCover}</span>
          </div>
        )}
        {finished && (
          <span className="stamp-in absolute top-3 end-3 font-display text-xl bg-manga-red text-white border-[3px] border-manga-ink px-3 py-0.5 shadow-[3px_3px_0_#111111]">
            {t.app.project.status.done}
          </span>
        )}
        {working > 0 && (
          <span className="absolute bottom-3 start-3 flex items-center gap-2 bg-manga-ink text-white text-xs font-bold px-2.5 py-1.5">
            <InkStrip /> {s.working}
          </span>
        )}
      </div>
      <div className="p-4">
        <h2 dir="auto" className="user-text text-start font-display text-2xl leading-tight text-manga-ink group-hover:text-manga-red transition-colors line-clamp-2 break-words">
          {project.title}
        </h2>
        <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-gray-600">
          <span>{s.pages(total)}</span>
          <span className="font-bold">{t.app.project.styles[project.arabicStyle]}</span>
        </p>
        {total > 0 && (
          <div className="mt-3">
            <div className="h-3 border-[2px] border-manga-ink bg-white" aria-hidden="true">
              <div className="h-full bg-manga-red" style={{ width: `${(done / total) * 100}%` }} />
            </div>
            <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs font-bold text-gray-600 tabular-nums">
              <span>{s.done(done, total)}</span>
              {failed > 0 && (
                <span className="text-manga-red"><FontAwesomeIcon icon={faTriangleExclamation} className="me-1" />{s.failed(failed)}</span>
              )}
            </p>
          </div>
        )}
        <ExpiryNote expiresAt={project.expiresAt} className="mt-2" />
      </div>
    </Link>
  );
}

function EmptyState() {
  const { t } = useLanguage();
  const s = t.app.projects;
  return (
    <div className="mt-6">
      <div className="bg-white border-[4px] border-manga-ink p-8 md:p-10 max-w-2xl">
        <h2 className="font-display text-3xl md:text-4xl text-manga-ink">{s.emptyTitle}</h2>
        <p className="mt-2 text-gray-700 leading-relaxed max-w-prose">{s.emptyBody}</p>
        <Link to="/translate" className="mt-6 font-display text-2xl inline-flex items-center gap-3 px-6 py-2.5 border-[4px] border-manga-ink bg-manga-red text-white shadow-manga hover:bg-manga-ink transition-colors">
          <FontAwesomeIcon icon={faPlus} className="text-[0.75em]" /> {s.create}
        </Link>
      </div>
    </div>
  );
}

export default function Projects() {
  const { t } = useLanguage();
  const s = t.app.projects;
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState(null);

  function load() {
    setError(null);
    api.projects().then(setProjects).catch(setError);
  }
  useEffect(load, []);

  if (!projects && !error) return <FullScreenLoader />;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-14">
      <AppTabs />
      <div className="mb-8">
        <PageHeading>{s.title}</PageHeading>
        <p className="mt-2 text-sm text-gray-600 max-w-prose">{t.app.start.retention(RETENTION_DAYS)}</p>
      </div>

      {error && (
        <Notice>
          {errorText(t, error)}{' '}
          <button type="button" onClick={load} className="underline underline-offset-4 decoration-2">{s.retry}</button>
        </Notice>
      )}

      {projects?.length === 0 && <EmptyState />}

      {projects?.length > 0 && (
        <ul className="grid gap-6 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {projects.map((project) => (
            <li key={project.id}><ProjectCard project={project} /></li>
          ))}
        </ul>
      )}
    </div>
  );
}
