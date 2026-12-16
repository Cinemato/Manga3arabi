import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faImage, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../i18n.jsx';
import { api } from '../api.js';
import { FullScreenLoader, InkStrip } from '../components/app/MangaLoader.jsx';
import { Button, ChoiceChips, Field, Notice, PageHeading, errorText, inputClass } from '../components/app/ui.jsx';

export function formatDate(lang, value) {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(value));
}

function NewProjectForm({ onCancel, onCreated }) {
  const { t } = useLanguage();
  const s = t.app.projects;
  const p = t.app.project;
  const [title, setTitle] = useState('');
  const [sourceLanguage, setSource] = useState('auto');
  const [arabicStyle, setStyle] = useState('msa');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onCreated(await api.createProject({ title: title.trim(), sourceLanguage, arabicStyle }));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="bg-white border-[4px] border-manga-ink shadow-[6px_6px_0_#111111] p-6 md:p-8 mb-10">
      <h2 className="font-display text-3xl text-manga-ink mb-5">{s.newTitle}</h2>
      <div className="grid gap-6 md:grid-cols-2">
        <Field label={s.nameLabel} className="md:col-span-2 max-w-xl">
          {(props) => (
            <input {...props} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120}
              placeholder={s.namePlaceholder} className={inputClass} />
          )}
        </Field>
        <ChoiceChips name="source" label={p.sourceLabel} value={sourceLanguage} onChange={setSource}
          options={Object.entries(p.sources).map(([value, label]) => ({ value, label }))} />
        <ChoiceChips name="style" label={p.styleLabel} value={arabicStyle} onChange={setStyle}
          options={Object.entries(p.styles).map(([value, label]) => ({ value, label }))} />
      </div>
      {error && <Notice className="mt-5">{errorText(t, error)}</Notice>}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button type="submit" busy={busy} disabled={!title.trim()}>{s.createSubmit}</Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>{s.cancel}</Button>
      </div>
    </form>
  );
}

function ProjectCard({ project }) {
  const { lang, t } = useLanguage();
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
        <p className="mt-2 text-xs text-gray-500">{s.updated} {formatDate(lang, project.updatedAt)}</p>
      </div>
    </Link>
  );
}

function EmptyState({ onCreate }) {
  const { t } = useLanguage();
  const s = t.app.projects;
  return (
    <div className="mt-6">
      <div className="bg-white border-[4px] border-manga-ink p-8 md:p-10 max-w-2xl">
        <h2 className="font-display text-3xl md:text-4xl text-manga-ink">{s.emptyTitle}</h2>
        <p className="mt-2 text-gray-700 leading-relaxed max-w-prose">{s.emptyBody}</p>
        <Button size="lg" icon={faPlus} onClick={onCreate} className="mt-6">{s.create}</Button>
      </div>
    </div>
  );
}

export default function Projects() {
  const { t } = useLanguage();
  const s = t.app.projects;
  const navigate = useNavigate();
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);

  function load() {
    setError(null);
    api.projects().then(setProjects).catch(setError);
  }
  useEffect(load, []);

  if (!projects && !error) return <FullScreenLoader />;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 md:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <PageHeading>{s.title}</PageHeading>
        {projects?.length > 0 && !creating && (
          <Button size="lg" icon={faPlus} onClick={() => setCreating(true)}>{s.create}</Button>
        )}
      </div>

      {creating && (
        <NewProjectForm onCancel={() => setCreating(false)} onCreated={(project) => navigate(`/projects/${project.id}`)} />
      )}

      {error && (
        <Notice>
          {errorText(t, error)}{' '}
          <button type="button" onClick={load} className="underline underline-offset-4 decoration-2">{s.retry}</button>
        </Notice>
      )}

      {projects?.length === 0 && !creating && <EmptyState onCreate={() => setCreating(true)} />}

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
