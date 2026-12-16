import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowsLeftRight, faChevronLeft, faChevronRight, faCompress, faDownload, faExpand, faFile,
  faMagnifyingGlassMinus, faMagnifyingGlassPlus, faScroll,
} from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../i18n.jsx';
import { api } from '../api.js';
import { QuickLoader } from '../components/app/MangaLoader.jsx';
import { useBackIcon } from '../components/app/ui.jsx';

/*
 * The reader is the one place the interface steps back: an ink ground, the page, and a thin bar.
 * Translated manga reads right to left, so the next page is always to the left: the left arrow
 * key, a tap on the left half, or a swipe to the right turns forward, whatever the UI language.
 */

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

function imageFor(page, view) {
  if (view === 'original' || page.status !== 'done' || !page.translatedUrl) return page.originalUrl;
  return page.translatedUrl;
}

// Original on the left, Arabic on the right, like the landing demo. Forced LTR on purpose.
function CompareImage({ page, imgStyle, label }) {
  const [position, setPosition] = useState(50);
  const frame = useRef(null);

  const moveTo = useCallback((clientX) => {
    const box = frame.current.getBoundingClientRect();
    setPosition(Math.min(100, Math.max(0, ((clientX - box.left) / box.width) * 100)));
  }, []);

  function onPointerDown(event) {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    moveTo(event.clientX);
  }

  function onKeyDown(event) {
    const steps = { ArrowLeft: -5, ArrowRight: 5 };
    if (event.key in steps) {
      event.preventDefault();
      event.stopPropagation();
      setPosition((p) => Math.min(100, Math.max(0, p + steps[event.key])));
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      event.stopPropagation();
      setPosition(event.key === 'Home' ? 0 : 100);
    }
  }

  return (
    <div
      ref={frame}
      dir="ltr"
      className="relative w-fit max-w-full mx-auto select-none touch-none cursor-ew-resize"
      onPointerDown={onPointerDown}
      onPointerMove={(e) => e.buttons === 1 && moveTo(e.clientX)}
      onClick={(e) => e.stopPropagation()}
    >
      <img src={page.translatedUrl} alt="" className="block h-auto" style={imgStyle} draggable="false" />
      <img
        src={page.originalUrl}
        alt=""
        draggable="false"
        className="absolute inset-0 w-full h-full"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      />
      <div className="absolute inset-y-0 w-1 bg-white ring-2 ring-manga-ink -translate-x-1/2 pointer-events-none" style={{ left: `${position}%` }} />
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        onKeyDown={onKeyDown}
        className="compare-knob absolute top-1/2 w-12 h-12 bg-manga-red text-white border-[4px] border-manga-ink shadow-[3px_3px_0_#111111] flex items-center justify-center"
        style={{ left: `${position}%` }}
      >
        <FontAwesomeIcon icon={faArrowsLeftRight} />
      </div>
    </div>
  );
}

function PageImage({ page, view, zoom, fit, onExpired, label }) {
  const sizing = fit === 'height'
    ? { maxHeight: `calc((100vh - 7rem) * ${zoom})`, width: 'auto', maxWidth: zoom <= 1 ? '100%' : 'none' }
    : { width: `min(100%, ${Math.round(820 * zoom)}px)` };

  if (view === 'compare' && page.status === 'done' && page.translatedUrl) {
    return <CompareImage page={page} label={label} imgStyle={sizing} />;
  }
  return (
    <img
      src={imageFor(page, view)}
      alt=""
      className="block mx-auto h-auto select-none"
      style={sizing}
      draggable="false"
      onError={onExpired}
    />
  );
}

function BarButton({ icon, label, onClick, active = false, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={`w-9 h-9 shrink-0 flex items-center justify-center border-[2px] transition-colors disabled:opacity-35 disabled:cursor-not-allowed
        ${active ? 'bg-white text-manga-ink border-white' : 'bg-transparent text-white border-gray-600 hover:border-white'}`}
    >
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

export default function Reader() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { t } = useLanguage();
  const r = t.app.reader;
  const back = useBackIcon();

  const [project, setProject] = useState(null);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState(() => localStorage.getItem('reader-mode') ?? 'page');
  const [view, setView] = useState('translated');
  const [zoomIndex, setZoomIndex] = useState(2);
  const [fullscreen, setFullscreen] = useState(false);
  const root = useRef(null);
  const scroller = useRef(null);
  const lastReload = useRef(0);

  const pages = project ? [...project.pages].sort((a, b) => a.number - b.number) : [];
  const total = pages.length;
  const index = Math.min(Math.max(0, (Number(params.get('page')) || 1) - 1), Math.max(0, total - 1));
  const page = pages[index];
  const zoom = ZOOMS[zoomIndex];

  const load = useCallback(() => api.project(id).then(setProject).catch(setError), [id]);
  useEffect(() => { load(); }, [load]);

  // Signed image links expire; fetch fresh ones, at most every 20 s.
  const onExpired = useCallback(() => {
    if (Date.now() - lastReload.current < 20000) return;
    lastReload.current = Date.now();
    load();
  }, [load]);

  const goTo = useCallback((next) => {
    if (next < 0 || next >= total) return;
    setParams((p) => { p.set('page', String(next + 1)); return p; }, { replace: true });
    if (mode === 'scroll') {
      scroller.current?.querySelector(`[data-page="${next}"]`)?.scrollIntoView({ block: 'start' });
    } else {
      scroller.current?.scrollTo({ top: 0 });
    }
  }, [total, mode, setParams]);

  useEffect(() => { localStorage.setItem('reader-mode', mode); }, [mode]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else root.current?.requestFullscreen?.();
  }, []);

  useEffect(() => {
    const update = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  // Keyboard: RTL page turns, zoom, fullscreen.
  useEffect(() => {
    function onKey(event) {
      if (event.target.closest('input, textarea, [role="slider"]')) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key;
      if (mode === 'page' && (key === 'ArrowLeft' || key === 'PageDown' || (key === ' ' && !event.shiftKey))) {
        event.preventDefault();
        goTo(index + 1);
      } else if (mode === 'page' && (key === 'ArrowRight' || key === 'PageUp' || (key === ' ' && event.shiftKey))) {
        event.preventDefault();
        goTo(index - 1);
      } else if (key === 'Home' && mode === 'page') goTo(0);
      else if (key === 'End' && mode === 'page') goTo(total - 1);
      else if (key === '+' || key === '=') setZoomIndex((z) => Math.min(ZOOMS.length - 1, z + 1));
      else if (key === '-') setZoomIndex((z) => Math.max(0, z - 1));
      else if (key === '0') setZoomIndex(2);
      else if (key === 'f' || key === 'F') toggleFullscreen();
      else if (key === 'c' || key === 'C') setView((v) => (v === 'compare' ? 'translated' : 'compare'));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, index, total, goTo, toggleFullscreen]);

  // Scroll mode: the page nearest the top of the view is the current one.
  useEffect(() => {
    if (mode !== 'scroll' || !scroller.current) return undefined;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) {
        const n = Number(visible.target.dataset.page);
        setParams((p) => { p.set('page', String(n + 1)); return p; }, { replace: true });
      }
    }, { root: scroller.current, rootMargin: '0px 0px -60% 0px' });
    scroller.current.querySelectorAll('[data-page]').forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [mode, total, setParams]);

  // When switching to scroll mode, start at the current page.
  useEffect(() => {
    if (mode === 'scroll') {
      scroller.current?.querySelector(`[data-page="${index}"]`)?.scrollIntoView({ block: 'start' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, Boolean(project)]);

  // Preload the neighbours in page mode.
  useEffect(() => {
    if (mode !== 'page') return;
    [pages[index + 1], pages[index - 1]].forEach((p) => {
      if (p) new Image().src = imageFor(p, view);
    });
  }, [mode, index, view, pages]);

  // Touch: swipe right turns forward (RTL), swipe left goes back.
  const touch = useRef(null);
  function onTouchStart(event) {
    if (event.touches.length !== 1 || zoom > 1) { touch.current = null; return; }
    touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }
  function onTouchEnd(event) {
    if (!touch.current || mode !== 'page') return;
    const dx = event.changedTouches[0].clientX - touch.current.x;
    const dy = event.changedTouches[0].clientY - touch.current.y;
    touch.current = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) goTo(dx > 0 ? index + 1 : index - 1);
  }

  // Tap the left half for the next page, the right half for the previous one.
  function onStageClick(event) {
    if (mode !== 'page' || zoom > 1) return;
    const box = event.currentTarget.getBoundingClientRect();
    goTo(event.clientX - box.left < box.width / 2 ? index + 1 : index - 1);
  }

  if (error) {
    return (
      <div className="min-h-screen bg-manga-ink text-white flex flex-col items-center justify-center gap-6 px-6 text-center">
        <p className="font-display text-3xl">{t.app.errors[error.code] ?? t.app.errors.unexpected}</p>
        <Link to={`/projects/${id}`} className="font-display text-xl bg-manga-red text-white px-5 py-2 border-[4px] border-white">{r.back}</Link>
      </div>
    );
  }

  if (!project) {
    return (
      <QuickLoader tone="dark" className="min-h-screen bg-manga-ink" />
    );
  }

  const views = [
    { value: 'translated', label: r.viewTranslated },
    { value: 'original', label: r.viewOriginal },
    { value: 'compare', label: r.viewCompare },
  ];

  return (
    <div ref={root} className="h-dvh flex flex-col bg-manga-ink text-white overflow-hidden">
      {/* Bar */}
      <header className="shrink-0 border-b-[3px] border-gray-700">
        <div className="px-3 sm:px-4 h-14 flex items-center gap-2 sm:gap-3">
          <Link
            to={`/projects/${id}`}
            aria-label={r.back}
            title={r.back}
            className="w-9 h-9 shrink-0 flex items-center justify-center border-[2px] border-gray-600 hover:border-white transition-colors"
          >
            <FontAwesomeIcon icon={back} />
          </Link>
          <h1 dir="auto" className="user-text hidden md:block text-start font-display text-xl truncate min-w-0 flex-1">{project.title}</h1>
          <span className="font-display text-xl tabular-nums shrink-0 md:order-none" aria-live="polite">
            {total > 0 && r.page(index + 1, total)}
          </span>

          <div className="ms-auto md:ms-0 flex items-center gap-1.5 sm:gap-2">
            <div role="radiogroup" aria-label={r.view} className="flex border-[2px] border-gray-600">
              {views.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={view === option.value}
                  onClick={() => setView(option.value)}
                  className={`px-2 sm:px-3 h-8 text-xs sm:text-sm font-bold transition-colors
                    ${view === option.value ? 'bg-manga-red text-white' : 'text-gray-300 hover:text-white'}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <span className="hidden sm:block w-px h-6 bg-gray-700" aria-hidden="true" />
            <BarButton icon={mode === 'page' ? faScroll : faFile} label={mode === 'page' ? r.modeScroll : r.modePage}
              onClick={() => setMode(mode === 'page' ? 'scroll' : 'page')} />
            <span className="hidden sm:contents">
              <BarButton icon={faMagnifyingGlassMinus} label={r.zoomOut} onClick={() => setZoomIndex((z) => Math.max(0, z - 1))} disabled={zoomIndex === 0} />
              <button
                type="button"
                onClick={() => setZoomIndex(2)}
                title={r.zoomReset}
                className="w-12 text-xs font-bold tabular-nums text-gray-300 hover:text-white"
              >
                {Math.round(zoom * 100)}%
              </button>
              <BarButton icon={faMagnifyingGlassPlus} label={r.zoomIn} onClick={() => setZoomIndex((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoomIndex === ZOOMS.length - 1} />
            </span>
            <BarButton icon={fullscreen ? faCompress : faExpand} label={fullscreen ? r.exitFullscreen : r.fullscreen} onClick={toggleFullscreen} />
            {page?.status === 'done' && page.downloadUrl ? (
              <a
                href={page.downloadUrl}
                aria-label={r.download}
                title={r.download}
                className="w-9 h-9 shrink-0 flex items-center justify-center border-[2px] border-gray-600 hover:border-white transition-colors"
              >
                <FontAwesomeIcon icon={faDownload} />
              </a>
            ) : (
              <BarButton icon={faDownload} label={r.download} disabled />
            )}
          </div>
        </div>
      </header>

      {total === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center">
          <p className="font-display text-3xl">{r.empty}</p>
          <Link to={`/projects/${id}`} className="font-display text-xl bg-manga-red text-white px-5 py-2 border-[4px] border-white">{r.toProject}</Link>
        </div>
      ) : mode === 'page' ? (
        <div
          ref={scroller}
          className="reader-scroll relative flex-1 overflow-auto"
          onClick={onStageClick}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <div className="min-h-full flex items-center justify-center p-3 sm:p-4">
            <PageImage key={page.id} page={page} view={view} zoom={zoom} fit="height" onExpired={onExpired} label={r.compareHandle} />
          </div>
          {view !== 'original' && page.status !== 'done' && (
            <p className="absolute top-3 inset-x-0 mx-auto w-fit max-w-[90%] bg-white text-manga-ink text-sm font-bold border-[3px] border-manga-ink px-3 py-1.5">
              {r.notTranslated}
            </p>
          )}
          {/* Side arrows for mouse users; the next page sits on the left */}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); goTo(index + 1); }}
            disabled={index >= total - 1}
            aria-label={r.next}
            title={r.next}
            className="hidden md:flex fixed left-4 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center bg-manga-ink text-white border-[3px] border-white hover:bg-manga-red disabled:opacity-0 transition-colors"
          >
            <FontAwesomeIcon icon={faChevronLeft} />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); goTo(index - 1); }}
            disabled={index <= 0}
            aria-label={r.prev}
            title={r.prev}
            className="hidden md:flex fixed right-4 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center bg-manga-ink text-white border-[3px] border-white hover:bg-manga-red disabled:opacity-0 transition-colors"
          >
            <FontAwesomeIcon icon={faChevronRight} />
          </button>
        </div>
      ) : (
        <div ref={scroller} className="reader-scroll flex-1 overflow-auto">
          <div className="py-4 space-y-2">
            {pages.map((p, i) => (
              <div key={p.id} data-page={i} className="relative px-2">
                <PageImage page={p} view={view} zoom={zoom} fit="width" onExpired={onExpired} label={r.compareHandle} />
              </div>
            ))}
            <p className="py-10 text-center font-display text-2xl text-gray-400">{r.end}</p>
          </div>
        </div>
      )}

      {/* Chapter progress: fills from the right, the way the chapter reads */}
      {total > 0 && (
        <div className="shrink-0 h-1.5 bg-gray-800 flex flex-row-reverse" dir="ltr" aria-hidden="true">
          <div className="h-full bg-manga-red transition-[width] duration-200" style={{ width: `${((index + 1) / total) * 100}%` }} />
        </div>
      )}
    </div>
  );
}
