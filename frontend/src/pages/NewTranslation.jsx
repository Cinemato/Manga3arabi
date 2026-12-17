import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faClockRotateLeft } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../i18n.jsx';
import { api, RETENTION_DAYS } from '../api.js';
import UploadZone from '../components/app/UploadZone.jsx';
import { AppTabs, CreditLine } from '../components/app/AppNav.jsx';
import { ChoiceChips, PageHeading, useForwardIcon } from '../components/app/ui.jsx';

const ARCHIVE = /\.(zip|cbz)$/i;

// One archive names the chapter after itself; loose pages (001.png...) get a dated name,
// which the reader can change in the chapter's settings.
function titleFor(files, lang, t) {
  if (files.length === 1 && ARCHIVE.test(files[0].name)) {
    return files[0].name.replace(ARCHIVE, '').replace(/[_]+/g, ' ').trim().slice(0, 120);
  }
  const date = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { day: 'numeric', month: 'long' }).format(new Date());
  return t.app.start.defaultTitle(date);
}

export default function NewTranslation() {
  const { lang, t } = useLanguage();
  const s = t.app.start;
  const p = t.app.project;
  const navigate = useNavigate();
  const forward = useForwardIcon();
  const [sourceLanguage, setSource] = useState('auto');
  const [arabicStyle, setStyle] = useState('msa');

  // Creates the chapter, then uploads into it. A chapter that ends up with no pages is
  // removed again, so a wrong file leaves nothing behind.
  async function upload(files, onProgress) {
    const project = await api.createProject({ title: titleFor(files, lang, t) || t.app.start.defaultTitle(''), sourceLanguage, arabicStyle });
    try {
      const outcome = await api.uploadPages(project.id, files, onProgress);
      if (outcome.added.length === 0) await api.deleteProject(project.id).catch(() => {});
      return { ...outcome, projectId: project.id };
    } catch (err) {
      await api.deleteProject(project.id).catch(() => {});
      throw err;
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 md:py-14">
      <AppTabs />

      <PageHeading>{s.title}</PageHeading>
      <p className="mt-2 text-gray-700 text-lg">{s.sub}</p>

      <div className="mt-6">
        <UploadZone
          large
          upload={upload}
          onAdded={(added, outcome) => added.length > 0 && navigate(`/projects/${outcome.projectId}`)}
        />
      </div>

      <div className="mt-4">
        <CreditLine />
      </div>

      <section className="mt-8 border-t-[4px] border-manga-ink pt-6" aria-labelledby="start-options">
        <h2 id="start-options" className="font-display text-2xl text-manga-ink">{s.options}</h2>
        <p className="mt-1 mb-4 text-sm text-gray-600">{s.optionsHint}</p>
        <div className="grid gap-6">
          <ChoiceChips name="source" label={p.sourceLabel} value={sourceLanguage} onChange={setSource}
            options={Object.entries(p.sources).map(([value, label]) => ({ value, label }))} />
          <ChoiceChips name="style" label={p.styleLabel} value={arabicStyle} onChange={setStyle}
            options={Object.entries(p.styles).map(([value, label]) => ({ value, label }))} />
        </div>
      </section>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-gray-600 max-w-prose">{s.retention(RETENTION_DAYS)}</p>
        <Link to="/projects" className="hidden lg:inline-flex items-center gap-2 font-display text-xl text-manga-ink hover:text-manga-red transition-colors">
          <FontAwesomeIcon icon={faClockRotateLeft} className="text-base" /> {s.history}
          <FontAwesomeIcon icon={forward} className="text-sm" />
        </Link>
      </div>
    </div>
  );
}
