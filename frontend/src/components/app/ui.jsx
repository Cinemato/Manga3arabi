import { useEffect, useId, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faArrowRight, faTriangleExclamation, faCircleCheck } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import { InkStrip } from './MangaLoader.jsx';

// Forward arrow in reading direction.
export function useForwardIcon() {
  const { lang } = useLanguage();
  return lang === 'ar' ? faArrowLeft : faArrowRight;
}
export function useBackIcon() {
  const { lang } = useLanguage();
  return lang === 'ar' ? faArrowRight : faArrowLeft;
}

const VARIANTS = {
  primary: 'bg-manga-red text-white border-manga-ink shadow-manga',
  ghost: 'bg-white text-manga-ink border-manga-ink shadow-manga hover:bg-manga-panel',
  ink: 'bg-manga-ink text-white border-manga-ink shadow-manga-red',
  danger: 'bg-white text-manga-red border-manga-red hover:bg-manga-red hover:text-white',
};

const SIZES = {
  lg: 'text-2xl px-7 py-2.5',
  md: 'text-xl px-5 py-1.5',
  sm: 'text-lg px-3 py-0.5',
};

// Stamped block buttons. While busy the label stays (so the width holds) under an ink strip.
export function Button({ variant = 'primary', size = 'md', busy = false, icon, iconEnd, className = '', children, disabled, ...rest }) {
  const off = disabled || busy;
  return (
    <button
      type="button"
      disabled={off}
      aria-busy={busy || undefined}
      className={`font-display inline-flex items-center justify-center gap-2.5 border-[4px] transition-colors
        disabled:cursor-not-allowed disabled:bg-white disabled:text-gray-400 disabled:border-gray-400 disabled:shadow-none disabled:translate-x-0 disabled:translate-y-0
        aria-busy:bg-manga-ink aria-busy:text-white aria-busy:border-manga-ink
        ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {busy ? <InkStrip className="text-base" /> : icon && <FontAwesomeIcon icon={icon} className="text-[0.8em]" />}
      <span>{children}</span>
      {iconEnd && !busy && <FontAwesomeIcon icon={iconEnd} className="text-[0.8em]" />}
    </button>
  );
}

// Small square icon control with a visible tooltip label for screen readers.
export function IconButton({ icon, label, className = '', tone = 'light', ...rest }) {
  const tones = {
    light: 'bg-white text-manga-ink border-manga-ink hover:bg-manga-yellow',
    dark: 'bg-manga-ink text-white border-white hover:bg-white hover:text-manga-ink',
    danger: 'bg-white text-manga-red border-manga-ink hover:bg-manga-red hover:text-white',
  };
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`w-9 h-9 shrink-0 inline-flex items-center justify-center border-[3px] transition-colors
        disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent ${tones[tone]} ${className}`}
      {...rest}
    >
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

export function Field({ label, hint, error, children, className = '' }) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-bold text-manga-ink mb-1.5">{label}</label>
      {children({ id, 'aria-describedby': hint || error ? hintId : undefined, 'aria-invalid': error ? true : undefined })}
      {(error || hint) && (
        <p id={hintId} className={`mt-1.5 text-xs ${error ? 'font-bold text-manga-red' : 'text-gray-500'}`}>{error || hint}</p>
      )}
    </div>
  );
}

export const inputClass = `w-full bg-white border-[3px] border-manga-ink px-3 py-2 text-base text-manga-ink
  placeholder:text-gray-500 focus:outline-none focus-visible:outline-[3px] focus-visible:outline-manga-red
  aria-[invalid=true]:border-manga-red`;

// Single choice as chips, like the landing page's source selector.
export function ChoiceChips({ label, value, options, onChange, name }) {
  return (
    <fieldset>
      <legend className="block text-sm font-bold text-manga-ink mb-2">{label}</legend>
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label
              key={option.value}
              className={`relative cursor-pointer px-3 py-1 border-[3px] border-manga-ink text-sm font-bold transition-colors
                has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-manga-red has-[:focus-visible]:outline-offset-[3px]
                ${selected ? 'bg-manga-ink text-white' : 'bg-white text-manga-ink hover:bg-manga-yellow'}`}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function Notice({ tone = 'error', children, className = '' }) {
  const error = tone === 'error';
  return (
    <div
      role={error ? 'alert' : 'status'}
      className={`flex items-start gap-3 border-[3px] px-4 py-3 text-sm font-bold
        ${error ? 'border-manga-red bg-white text-manga-red' : 'border-manga-ink bg-white text-manga-ink'} ${className}`}
    >
      <FontAwesomeIcon icon={error ? faTriangleExclamation : faCircleCheck} className="mt-1 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// Destructive action that asks inline instead of opening a dialog.
export function ConfirmAction({ question, confirmLabel, onConfirm, children, busy }) {
  const { t } = useLanguage();
  const [asking, setAsking] = useState(false);
  if (!asking) return children(() => setAsking(true));
  return (
    <div role="group" className="border-[3px] border-manga-red p-3 bg-white">
      <p className="text-sm font-bold text-manga-red mb-3">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" size="sm" busy={busy} onClick={onConfirm} autoFocus>{confirmLabel}</Button>
        <Button variant="ghost" size="sm" onClick={() => setAsking(false)} disabled={busy}>{t.app.common.cancel}</Button>
      </div>
    </div>
  );
}

export function errorText(t, error) {
  return t.app.errors[error?.code] ?? t.app.errors.unexpected;
}

// "in 5h 20m" until a moment, refreshed each minute.
export function useCountdown(until) {
  const { t } = useLanguage();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  if (!until) return '';
  const minutes = Math.max(1, Math.round((new Date(until).getTime() - now) / 60000));
  return t.app.time.in(Math.floor(minutes / 60), minutes % 60);
}

export function PageHeading({ children, className = '' }) {
  return <h1 className={`font-display text-4xl md:text-5xl leading-tight text-manga-ink ${className}`}>{children}</h1>;
}
