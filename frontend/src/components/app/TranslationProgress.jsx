import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../i18n.jsx';
import MangaLoader from './MangaLoader.jsx';

function clock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/*
 * Long wait: shown on the project page while pages are queued or being translated.
 * The batch is counted from the moment work started here: pages in flight then (plus any added
 * later) make the batch, and each one that leaves the queue counts as finished.
 */
export default function TranslationProgress({ pages }) {
  const { t } = useLanguage();
  const p = t.app.loader.progress;
  const inFlight = pages.filter((page) => page.status === 'queued' || page.status === 'processing');
  const working = pages.find((page) => page.status === 'processing');

  const batch = useRef(inFlight.length);
  if (inFlight.length > batch.current) batch.current = inFlight.length;
  const finished = batch.current - inFlight.length;

  const started = useRef(Date.now());
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - started.current) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <section
      aria-labelledby="progress-title"
      className="mt-6 bg-white border-[4px] border-manga-ink shadow-[6px_6px_0_#111111] p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-6"
    >
      <div className="shrink-0">
        <MangaLoader size="sm" caption={false} label={p.title} />
      </div>
      <div className="flex-1 min-w-0 w-full">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="progress-title" className="font-display text-3xl text-manga-ink">{p.title}</h2>
          <span className="text-sm font-bold text-gray-600 tabular-nums">{p.elapsed(clock(elapsed))}</span>
        </div>
        <p className="mt-1 font-display text-xl text-manga-red tabular-nums" aria-live="polite">
          {p.count(finished, batch.current)}
        </p>
        <div className="mt-3 h-4 border-[3px] border-manga-ink bg-white" aria-hidden="true">
          <div
            className="h-full bg-manga-red transition-[width] duration-300"
            style={{ width: `${batch.current ? (finished / batch.current) * 100 : 0}%` }}
          />
        </div>
        <p className="mt-3 text-sm font-bold text-manga-ink">
          {working
            ? p.current(working.number, t.app.project.stage[working.stage] ?? t.app.project.status.processing)
            : p.queued}
        </p>
        <p className="mt-1 text-sm text-gray-600 leading-relaxed max-w-prose">{p.hint}</p>
      </div>
    </section>
  );
}
