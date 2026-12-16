import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { faArrowRightFromBracket, faTrash } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../i18n.jsx';
import { useAuth } from '../auth.jsx';
import { api } from '../api.js';
import { Button, ChoiceChips, Field, Notice, PageHeading, errorText, inputClass, useCountdown } from '../components/app/ui.jsx';

// One small panel per daily page: red used, ink in progress, white still free.
function CreditTally({ credits }) {
  const cells = Array.from({ length: credits.allowance }, (_, i) =>
    i < credits.used ? 'used' : i < credits.used + credits.reserved ? 'reserved' : 'free');
  const tone = { used: 'bg-manga-red', reserved: 'bg-manga-ink', free: 'bg-white' };
  return (
    <div className="flex flex-wrap gap-1.5" aria-hidden="true">
      {cells.map((state, i) => (
        <span key={i} className={`w-5 h-7 border-[2px] border-manga-ink ${tone[state]}`} />
      ))}
    </div>
  );
}

function Legend({ className, label, value }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`w-4 h-5 border-[2px] border-manga-ink ${className}`} aria-hidden="true" />
      <span className="text-sm text-gray-700">{label}</span>
      <span className="font-display text-xl text-manga-ink tabular-nums">{value}</span>
    </div>
  );
}

export default function Account() {
  const { lang, t, setLang } = useLanguage();
  const s = t.app.account;
  const { user, credits, refreshCredits, signOut } = useAuth();
  const navigate = useNavigate();
  const resets = useCountdown(credits?.resetsAt);
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => { refreshCredits(); }, [refreshCredits]);

  async function deleteAccount(event) {
    event.preventDefault();
    setDeleting(true);
    setError(null);
    try {
      await api.deleteAccount(password);
      signOut();
      navigate('/', { replace: true });
    } catch (err) {
      setError(err);
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 md:py-14">
      <PageHeading className="mb-8">{s.title}</PageHeading>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <section className="bg-white border-[4px] border-manga-ink p-6 md:p-8" aria-labelledby="credits-title">
          <h2 id="credits-title" className="font-display text-3xl text-manga-ink">{s.credits}</h2>
          {credits ? (
            <>
              <p className="mt-3 flex flex-wrap items-baseline gap-x-3">
                <span className="font-display text-6xl leading-none text-manga-red tabular-nums">{credits.remaining}</span>
                <span className="text-lg font-bold text-manga-ink">{s.of(credits.allowance)}</span>
              </p>
              <p className="mt-1 text-sm text-gray-600">{s.resets(resets)}</p>
              <div className="mt-6"><CreditTally credits={credits} /></div>
              <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                <Legend className="bg-manga-red" label={s.used} value={credits.used} />
                <Legend className="bg-manga-ink" label={s.reserved} value={credits.reserved} />
                <Legend className="bg-white" label={s.remaining} value={credits.remaining} />
              </div>
            </>
          ) : (
            <div className="mt-4 h-24 halftone border-[2px] border-manga-ink" aria-hidden="true" />
          )}
          <p className="mt-6 text-sm text-gray-600 leading-relaxed max-w-prose">{s.creditsBody}</p>
        </section>

        <div className="space-y-8">
          <section className="bg-white border-[4px] border-manga-ink p-6" aria-labelledby="profile-title">
            <h2 id="profile-title" className="font-display text-2xl text-manga-ink">{s.profile}</h2>
            <dl className="mt-4 space-y-3">
              <div>
                <dt className="text-sm font-bold text-gray-600">{s.name}</dt>
                <dd className="text-manga-ink break-words">{user?.displayName}</dd>
              </div>
              <div>
                <dt className="text-sm font-bold text-gray-600">{s.email}</dt>
                <dd className="text-manga-ink break-all" dir="ltr" style={{ textAlign: 'start' }}>{user?.email}</dd>
              </div>
            </dl>
            <div className="mt-6">
              <ChoiceChips name="ui-lang" label={s.language} value={lang} onChange={setLang}
                options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
            </div>
            <Button variant="ghost" icon={faArrowRightFromBracket} onClick={() => { signOut(); navigate('/'); }} className="mt-6 w-full">
              {s.signOut}
            </Button>
          </section>
        </div>
      </div>

      <section className="mt-12 border-[4px] border-manga-red bg-white p-6 md:p-8 max-w-2xl" aria-labelledby="danger-title">
        <h2 id="danger-title" className="font-display text-2xl text-manga-red">{s.danger}</h2>
        <p className="mt-2 text-gray-700 leading-relaxed">{s.dangerBody}</p>
        <form onSubmit={deleteAccount} className="mt-5 flex flex-col sm:flex-row sm:items-end gap-3">
          <Field label={s.confirmPassword} className="flex-1">
            {(props) => (
              <input {...props} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
                autoComplete="current-password" dir="ltr" className={`${inputClass} text-start`} />
            )}
          </Field>
          <Button type="submit" variant="danger" icon={faTrash} busy={deleting} disabled={!password}>{s.deleteAccount}</Button>
        </form>
        {error && <Notice className="mt-4">{errorText(t, error)}</Notice>}
      </section>
    </div>
  );
}
