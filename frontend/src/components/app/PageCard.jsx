import { Link } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronLeft, faChevronRight, faClock, faDownload, faRotateRight, faTrash, faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import { InkStrip } from './MangaLoader.jsx';
import { ConfirmAction } from './ui.jsx';

const STAGES = ['extracting', 'translating', 'rendering'];

function StageMeter({ stage }) {
  const { t } = useLanguage();
  const at = Math.max(0, STAGES.indexOf(stage));
  return (
    <div className="absolute inset-x-0 bottom-0 bg-manga-ink text-white px-2.5 py-2" role="status">
      <p className="flex items-center gap-2 text-xs font-bold">
        <InkStrip className="text-manga-yellow" />
        <span className="truncate">{t.app.project.stage[stage] ?? t.app.project.status.processing}</span>
      </p>
      <div className="mt-1.5 grid grid-cols-3 gap-1" aria-hidden="true">
        {STAGES.map((name, index) => (
          <span key={name} className={`h-1.5 ${index <= at ? 'bg-manga-red' : 'bg-gray-600'}`} />
        ))}
      </div>
    </div>
  );
}

function ToolButton({ icon, label, onClick, href, disabled, danger }) {
  const cls = `flex-1 min-w-0 h-9 flex items-center justify-center border-s-[3px] first:border-s-0 border-manga-ink transition-colors
    ${danger ? 'text-manga-red hover:bg-manga-red hover:text-white' : 'text-manga-ink hover:bg-manga-yellow'}`;
  if (href !== undefined) {
    return href
      ? <a href={href} aria-label={label} title={label} className={cls}><FontAwesomeIcon icon={icon} /></a>
      : <span aria-hidden="true" className={`${cls} text-gray-300 hover:bg-transparent`}><FontAwesomeIcon icon={icon} /></span>;
  }
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className={`${cls} disabled:text-gray-300 disabled:hover:bg-transparent disabled:cursor-not-allowed`}>
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

export default function PageCard({ page, total, projectId, busy, onMove, onDelete, onRetry, onRetranslate }) {
  const { lang, t } = useLanguage();
  const s = t.app.project;
  const locked = page.status === 'queued' || page.status === 'processing';
  const image = page.status === 'done' && page.translatedUrl ? page.translatedUrl : page.originalUrl;
  // Earlier is toward reading start: right in Arabic.
  const earlierIcon = lang === 'ar' ? faChevronRight : faChevronLeft;
  const laterIcon = lang === 'ar' ? faChevronLeft : faChevronRight;

  return (
    <li className="flex flex-col">
      <div className="relative aspect-[3/4] border-[4px] border-manga-ink bg-manga-panel overflow-hidden">
        <Link to={`/projects/${projectId}/read?page=${page.number}`} aria-label={`${s.openPage}: ${s.pageN(page.number)}`} className="block w-full h-full">
          <img src={image} alt="" loading="lazy" className="w-full h-full object-cover object-top transition-transform duration-200 hover:scale-[1.03]" />
        </Link>

        <span className="absolute top-0 start-0 min-w-9 h-9 px-1.5 flex items-center justify-center bg-manga-ink text-white font-display text-xl tabular-nums">
          {page.number}
        </span>

        {page.status === 'done' && (
          <span key="done" className="stamp-in absolute top-2 end-2 font-display text-lg bg-manga-red text-white border-[3px] border-manga-ink px-2.5 shadow-[3px_3px_0_#111111]">
            {s.status.done}
          </span>
        )}
        {page.status === 'done' && page.textBlocks === 0 && (
          <span className="absolute bottom-2 start-2 text-xs font-bold bg-white text-manga-ink border-[2px] border-manga-ink px-2 py-0.5">
            {s.noText}
          </span>
        )}
        {page.status === 'queued' && (
          <span className="absolute bottom-0 inset-x-0 flex items-center gap-2 bg-white text-manga-ink border-t-[3px] border-manga-ink px-2.5 py-2 text-xs font-bold">
            <FontAwesomeIcon icon={faClock} /> {s.status.queued}
          </span>
        )}
        {page.status === 'processing' && <StageMeter stage={page.stage} />}
        {page.status === 'failed' && (
          <div className="absolute inset-x-0 bottom-0 bg-white border-t-[3px] border-manga-red p-2.5">
            <p className="flex items-start gap-1.5 text-xs font-bold text-manga-red leading-snug">
              <FontAwesomeIcon icon={faTriangleExclamation} className="mt-0.5" />
              <span>{t.app.errors[page.errorCode] ?? t.app.errors.unexpected}</span>
            </p>
            <button
              type="button"
              onClick={() => onRetry(page)}
              disabled={busy}
              className="mt-2 w-full font-display text-base bg-manga-red text-white border-[3px] border-manga-ink py-0.5 hover:bg-manga-ink transition-colors disabled:opacity-60"
            >
              <FontAwesomeIcon icon={faRotateRight} className="me-1.5 text-sm" />{s.retryPage}
            </button>
          </div>
        )}
      </div>

      <ConfirmAction question={s.deletePageConfirm} confirmLabel={s.deletePage} onConfirm={() => onDelete(page)} busy={busy}>
        {(ask) => (
          <div className="flex border-[4px] border-t-0 border-manga-ink bg-white" role="toolbar" aria-label={s.pageN(page.number)}>
            <ToolButton icon={faDownload} label={s.downloadPage} href={page.status === 'done' ? page.downloadUrl : null} />
            <ToolButton icon={faRotateRight} label={s.retranslatePage} onClick={() => onRetranslate(page)} disabled={busy || page.status !== 'done'} />
            <ToolButton icon={earlierIcon} label={s.moveEarlier} onClick={() => onMove(page, -1)} disabled={busy || page.number === 1} />
            <ToolButton icon={laterIcon} label={s.moveLater} onClick={() => onMove(page, 1)} disabled={busy || page.number === total} />
            <ToolButton icon={faTrash} label={s.deletePage} onClick={ask} disabled={busy || locked} danger />
          </div>
        )}
      </ConfirmAction>
    </li>
  );
}
