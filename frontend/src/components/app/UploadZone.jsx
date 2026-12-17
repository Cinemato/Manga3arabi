import { useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCloudArrowUp } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import { api } from '../../api.js';
import { InkStrip } from './MangaLoader.jsx';
import { Notice, errorText } from './ui.jsx';

const ACCEPT = '.png,.jpg,.jpeg,.webp,.zip,.cbz,image/png,image/jpeg,image/webp,application/zip';

// upload(files, onProgress) defaults to adding the files to projectId; the start page passes its
// own, which creates the chapter first. The whole zone opens the file picker.
export default function UploadZone({ projectId, onAdded, upload, compact = false, large = false }) {
  const { t } = useLanguage();
  const s = t.app.project.upload;
  const input = useRef(null);
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  async function send(fileList) {
    const files = Array.from(fileList ?? []);
    if (files.length === 0 || progress !== null) return;
    setResult(null);
    setError(null);
    setProgress(0);
    try {
      const outcome = upload ? await upload(files, setProgress) : await api.uploadPages(projectId, files, setProgress);
      setResult(outcome);
      onAdded(outcome.added, outcome);
    } catch (err) {
      setError(err);
      if (err.extra?.skipped) setResult({ added: [], skipped: err.extra.skipped });
    } finally {
      setProgress(null);
      if (input.current) input.current.value = '';
    }
  }

  const uploading = progress !== null;

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files); }}
        onClick={(e) => { if (!uploading && e.target !== input.current) input.current?.click(); }}
        className={`relative border-[4px] border-dashed transition-colors
          ${uploading ? '' : 'cursor-pointer hover:bg-manga-panel'}
          ${over ? 'border-manga-red bg-manga-panel' : 'border-manga-ink bg-white'}
          ${compact ? 'px-5 py-4' : large ? 'px-6 py-14 md:py-20' : 'px-6 py-10'}`}
      >
        {uploading ? (
          <div className={`flex flex-col items-center gap-3 ${compact ? '' : 'py-2'}`} role="status">
            <p className="flex items-center gap-3 font-display text-2xl text-manga-ink">
              <InkStrip className="text-manga-red" /> {s.uploading(Math.round(progress * 100))}
            </p>
            <div className="w-full max-w-sm h-3 border-[2px] border-manga-ink bg-white">
              <div className="h-full bg-manga-red transition-[width] duration-200" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
        ) : (
          <div className={`flex items-center gap-4 ${compact ? 'flex-row flex-wrap' : 'flex-col text-center'}`}>
            <span aria-hidden="true" className={`bg-manga-red text-white border-[4px] border-manga-ink flex items-center justify-center shrink-0
              ${compact ? 'w-12 h-12 text-xl' : large ? 'w-20 h-20 text-3xl shadow-[5px_5px_0_#111111]' : 'w-16 h-16 text-2xl shadow-[4px_4px_0_#111111]'}`}>
              <FontAwesomeIcon icon={faCloudArrowUp} />
            </span>
            <div className={compact ? 'min-w-0 flex-1' : ''}>
              <p className={`font-display text-manga-ink leading-tight ${large ? 'text-3xl md:text-4xl' : 'text-2xl'}`}>
                {s.drop}{' '}
                <span className="text-gray-500">{s.or}</span>{' '}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); input.current?.click(); }}
                  className="text-manga-red underline underline-offset-4 decoration-[3px] hover:text-manga-ink transition-colors"
                >
                  {s.pick}
                </button>
              </p>
              <p className="mt-1 text-sm text-gray-600">{s.hint}</p>
            </div>
          </div>
        )}
        <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" tabIndex={-1}
          onChange={(e) => send(e.target.files)} aria-label={s.pick} />
      </div>

      {error && <Notice className="mt-3">{errorText(t, error)}</Notice>}
      {result && (result.added.length > 0 || result.skipped.length > 0) && (
        <Notice tone={result.added.length > 0 ? 'info' : 'error'} className="mt-3">
          {result.added.length > 0 && <p>{s.added(result.added.length)}</p>}
          {result.skipped.length > 0 && (
            <>
              <p className={result.added.length > 0 ? 'mt-1' : ''}>{s.skipped}</p>
              <ul className="mt-1 font-normal space-y-0.5">
                {result.skipped.slice(0, 8).map((file) => (
                  <li key={file.name} className="break-all">
                    <span dir="auto">{file.name}</span>: {s.reasons[file.reason] ?? file.reason}
                  </li>
                ))}
                {result.skipped.length > 8 && <li>+{result.skipped.length - 8}</li>}
              </ul>
            </>
          )}
        </Notice>
      )}
    </div>
  );
}
