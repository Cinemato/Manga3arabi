import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBolt, faBookOpen, faDownload, faLanguage, faRotateRight, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../i18n.jsx';
import { useAuth } from '../auth.jsx';
import { api, safeFileName } from '../api.js';
import { FullScreenLoader } from '../components/app/MangaLoader.jsx';
import UploadZone from '../components/app/UploadZone.jsx';
import PageCard from '../components/app/PageCard.jsx';
import TranslationProgress from '../components/app/TranslationProgress.jsx';
import SettingsPanel from '../components/app/SettingsPanel.jsx';
import { Button, ConfirmAction, Notice, errorText, useBackIcon, useCountdown } from '../components/app/ui.jsx';

const POLL_MS = 2500;

function countPages(pages) {
  const counts = { total: pages.length, uploaded: 0, queued: 0, processing: 0, done: 0, failed: 0 };
  pages.forEach((p) => { counts[p.status] += 1; });
  return counts;
}

function CreditLine() {
  const { t } = useLanguage();
  const { credits } = useAuth();
  const resets = useCountdown(credits?.resetsAt);
  if (!credits) return null;
  const out = credits.remaining === 0;
  return (
    <p className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold ${out ? 'text-manga-red' : 'text-gray-700'}`}>
      <span className={`w-7 h-7 flex items-center justify-center border-[3px] border-manga-ink text-manga-ink ${out ? 'bg-white' : 'bg-manga-yellow'}`}>
        <FontAwesomeIcon icon={faBolt} className="text-xs" />
      </span>
      <span className="tabular-nums">{out ? t.app.project.creditsOut : t.app.project.creditsLeft(credits.remaining, credits.allowance)}</span>
      <span className="font-normal text-gray-500">{t.app.project.creditsReset(resets)}</span>
    </p>
  );
}

export default function Project() {
  const { id } = useParams();
  const { t } = useLanguage();
  const s = t.app.project;
  const navigate = useNavigate();
  const back = useBackIcon();
  const { setCredits, refreshCredits } = useAuth();

  const [project, setProject] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [downloading, setDownloading] = useState(null);

  const load = useCallback(async (signal) => {
    try {
      setProject(await api.project(id, signal));
    } catch (err) {
      if (err.name !== 'AbortError') setLoadError(err);
    }
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const projectRef = useRef(project);
  projectRef.current = project;

  const pages = project?.pages ?? [];
  const counts = countPages(pages);
  const active = counts.queued + counts.processing > 0;
  const waiting = counts.uploaded + counts.failed;

  // Poll the light status endpoint while anything is queued or in progress.
  const wasActive = useRef(false);
  useEffect(() => {
    if (!active) {
      if (wasActive.current) {
        wasActive.current = false;
        load(); // pick up download links and text counts
        refreshCredits();
      }
      return undefined;
    }
    wasActive.current = true;
    const controller = new AbortController();
    const timer = setInterval(async () => {
      try {
        const status = await api.status(id, controller.signal);
        const byId = new Map(status.pages.map((p) => [p.id, p]));
        const current = projectRef.current;
        if (!current) return;
        let finished = false;
        const nextPages = current.pages.map((page) => {
          const next = byId.get(page.id);
          if (!next) return page;
          if (next.status === 'done' && page.status !== 'done') finished = true;
          return {
            ...page,
            status: next.status,
            stage: next.stage,
            errorCode: next.errorCode,
            translatedUrl: next.translatedUrl ?? page.translatedUrl,
          };
        });
        setProject((latest) => latest && { ...latest, pages: nextPages });
        if (finished) refreshCredits();
      } catch {
        // Keep polling; a blip should not stop progress.
      }
    }, POLL_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [active, id, load, refreshCredits]);

  async function translate(request = {}) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await api.translate(id, request);
      setCredits(result.credits);
      setMessage({ tone: 'info', text: s.queued(result.queued, result.notQueuedForCredits) });
      await load();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(t, err) });
      if (err.code === 'no_credits') refreshCredits();
    } finally {
      setBusy(false);
    }
  }

  async function movePage(page, step) {
    const order = [...pages].sort((a, b) => a.number - b.number);
    const from = order.findIndex((p) => p.id === page.id);
    const to = from + step;
    if (to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    const renumbered = order.map((p, index) => ({ ...p, number: index + 1 }));
    const previous = project.pages;
    setProject((current) => ({ ...current, pages: renumbered }));
    try {
      await api.reorderPages(id, renumbered.map((p) => p.id));
    } catch (err) {
      setProject((current) => ({ ...current, pages: previous }));
      setMessage({ tone: 'error', text: errorText(t, err) });
    }
  }

  async function deletePage(page) {
    setBusy(true);
    try {
      await api.deletePage(id, page.id);
      await load();
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(t, err) });
    } finally {
      setBusy(false);
    }
  }

  async function download(format) {
    setDownloading(format);
    setMessage(null);
    try {
      await api.downloadArchive(id, format, safeFileName(project.title));
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(t, err) });
    } finally {
      setDownloading(null);
    }
  }

  async function deleteProject() {
    setBusy(true);
    try {
      await api.deleteProject(id);
      navigate('/projects', { replace: true });
    } catch (err) {
      setMessage({ tone: 'error', text: errorText(t, err) });
      setBusy(false);
    }
  }

  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
        <Notice>{loadError.code === 'not_found' ? s.notFound : errorText(t, loadError)}</Notice>
        <Link to="/projects" className="mt-6 inline-flex items-center gap-2 font-display text-xl text-manga-ink hover:text-manga-red">
          <FontAwesomeIcon icon={back} className="text-base" /> {s.back}
        </Link>
      </div>
    );
  }
  if (!project) return <FullScreenLoader />;

  const sorted = [...pages].sort((a, b) => a.number - b.number);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 md:py-10">
      <Link to="/projects" className="inline-flex items-center gap-2 text-sm font-bold text-gray-600 hover:text-manga-red transition-colors">
        <FontAwesomeIcon icon={back} /> {s.back}
      </Link>

      <div className="mt-3 grid gap-8 lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-start">
        <div className="min-w-0">
          {/* Title and actions */}
          <header className="border-b-[4px] border-manga-ink pb-6">
            <h1 dir="auto" className="user-text text-start font-display text-4xl md:text-5xl leading-tight text-manga-ink break-words">{project.title}</h1>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold text-gray-600 tabular-nums">
              <span>{t.app.projects.pages(counts.total)}</span>
              {counts.done > 0 && <span className="text-manga-red">{t.app.projects.done(counts.done, counts.total)}</span>}
              {counts.failed > 0 && <span className="text-manga-red">{t.app.projects.failed(counts.failed)}</span>}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                icon={faLanguage}
                busy={busy}
                disabled={waiting === 0}
                onClick={() => translate()}
              >
                {busy ? s.translating : waiting > 0 ? s.translateCount(waiting) : s.translate}
              </Button>
              {counts.total > 0 && (
                <Link
                  to={`/projects/${id}/read`}
                  className="font-display text-xl inline-flex items-center gap-2.5 px-5 py-2 border-[4px] border-manga-ink bg-white text-manga-ink shadow-manga hover:bg-manga-panel"
                >
                  <FontAwesomeIcon icon={faBookOpen} className="text-[0.8em]" /> {s.read}
                </Link>
              )}
              {counts.done > 0 && (
                <div className="flex items-center" role="group" aria-label={s.download}>
                  <Button variant="ghost" icon={faDownload} busy={downloading === 'zip'} disabled={downloading !== null} onClick={() => download('zip')}>
                    {s.downloadZip}
                  </Button>
                  <Button variant="ghost" busy={downloading === 'cbz'} disabled={downloading !== null} onClick={() => download('cbz')} className="-ms-1">
                    {s.downloadCbz}
                  </Button>
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <CreditLine />
              {waiting === 0 && counts.done > 0 && !active && (
                <ConfirmAction question={s.retranslateConfirm} confirmLabel={s.retranslate} onConfirm={() => translate({ retranslate: true })} busy={busy}>
                  {(ask) => (
                    <button type="button" onClick={ask} className="text-sm font-bold text-gray-600 underline underline-offset-4 decoration-2 hover:text-manga-red">
                      <FontAwesomeIcon icon={faRotateRight} className="me-1.5" />{s.retranslate}
                    </button>
                  )}
                </ConfirmAction>
              )}
            </div>

            {message && <Notice tone={message.tone} className="mt-4">{message.text}</Notice>}
          </header>

          {active && <TranslationProgress pages={pages} />}

          {/* Pages */}
          <section className="mt-8" aria-labelledby="pages-title">
            <div className="flex items-baseline gap-3 mb-4">
              <h2 id="pages-title" className="font-display text-3xl text-manga-ink">{s.pagesTitle}</h2>
              <span className="font-display text-2xl text-gray-400 tabular-nums">{counts.total}</span>
            </div>

            <UploadZone
              projectId={id}
              compact={counts.total > 0}
              onAdded={(added) => added.length > 0 && load()}
            />

            {counts.total === 0 ? (
              <p className="mt-4 text-gray-600 max-w-prose">{s.emptyPages}</p>
            ) : (
              <ol className="mt-6 grid gap-x-5 gap-y-7 grid-cols-2 sm:grid-cols-3 xl:grid-cols-4">
                {sorted.map((page) => (
                  <PageCard
                    key={page.id}
                    page={page}
                    total={counts.total}
                    projectId={id}
                    busy={busy}
                    onMove={movePage}
                    onDelete={deletePage}
                    onRetry={(p) => translate({ pageIds: [p.id] })}
                    onRetranslate={(p) => translate({ pageIds: [p.id], retranslate: true })}
                  />
                ))}
              </ol>
            )}
          </section>
        </div>

        {/* Settings */}
        <aside className="space-y-6">
          <SettingsPanel key={project.id} project={project} onSaved={(updated) => setProject(updated)} />
          <div className="border-[4px] border-manga-ink bg-white p-5">
            <h2 className="font-display text-2xl text-manga-ink mb-3">{s.danger}</h2>
            <ConfirmAction question={s.deleteConfirm} confirmLabel={s.deleteProject} onConfirm={deleteProject} busy={busy}>
              {(ask) => <Button variant="danger" size="sm" icon={faTrash} onClick={ask}>{s.deleteProject}</Button>}
            </ConfirmAction>
          </div>
        </aside>
      </div>
    </div>
  );
}
