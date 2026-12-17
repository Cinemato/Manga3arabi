import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../i18n.jsx';
import { useAuth } from '../auth.jsx';
import Shell, { SimpleHeader } from '../components/Shell.jsx';
import { Button, Field, Notice, errorText, inputClass, useForwardIcon } from '../components/app/ui.jsx';

function PasswordInput({ value, onChange, autoComplete, ...props }) {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        required
        dir="ltr"
        className={`${inputClass} pr-11 text-left`}
      />
      <button
        type="button"
        onClick={() => setVisible(!visible)}
        aria-label={visible ? t.app.auth.hide : t.app.auth.show}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 w-11 flex items-center justify-center text-gray-600 hover:text-manga-red transition-colors"
      >
        <FontAwesomeIcon icon={visible ? faEyeSlash : faEye} />
      </button>
    </div>
  );
}

export default function Auth({ mode }) {
  const { t } = useLanguage();
  const s = t.app.auth;
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const forward = useForwardIcon();
  const registering = mode === 'register';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (registering) await auth.register(email.trim(), password, name.trim());
      else await auth.login(email.trim(), password);
      navigate(location.state?.from ?? '/translate', { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  const tooShort = registering && password.length > 0 && password.length < 8;

  return (
    <Shell header={<SimpleHeader />}>
      <main className="min-h-full halftone flex items-center justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-md">
          <div className="bg-white border-[4px] border-manga-ink shadow-[6px_6px_0_#111111] p-6 sm:p-8">
            <h1 className="font-display text-4xl leading-tight text-manga-ink">
              {registering ? s.registerTitle : s.loginTitle}
            </h1>
            <p className="mt-1 text-gray-700">{registering ? s.registerSub : s.loginSub}</p>

            <form onSubmit={submit} className="mt-6 space-y-4" noValidate={false}>
              {registering && (
                <Field label={s.name} hint={s.nameHint}>
                  {(props) => (
                    <input {...props} value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60}
                      autoComplete="nickname" className={inputClass} />
                  )}
                </Field>
              )}
              <Field label={s.email}>
                {(props) => (
                  <input {...props} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                    autoComplete="email" dir="ltr" className={`${inputClass} text-start`} maxLength={254} />
                )}
              </Field>
              <Field label={s.password} hint={registering ? s.passwordHint : undefined} error={tooShort ? s.passwordHint : undefined}>
                {(props) => (
                  <PasswordInput {...props} value={password} onChange={(e) => setPassword(e.target.value)}
                    minLength={registering ? 8 : undefined} maxLength={128}
                    autoComplete={registering ? 'new-password' : 'current-password'} />
                )}
              </Field>

              {error && <Notice>{errorText(t, error)}</Notice>}

              <Button type="submit" size="lg" busy={busy} iconEnd={forward} className="w-full">
                {registering ? s.register : s.login}
              </Button>
              {registering && <p className="text-xs text-gray-500 leading-relaxed">{s.terms}</p>}
            </form>
          </div>

          <p className="mt-6 text-center text-sm font-bold text-manga-ink bg-white border-[3px] border-manga-ink py-3 px-4">
            {registering ? s.haveAccount : s.noAccount}{' '}
            <Link to={registering ? '/login' : '/register'} state={location.state} className="text-manga-red underline underline-offset-4 decoration-2 hover:text-manga-ink">
              {registering ? s.toLogin : s.toRegister}
            </Link>
          </p>
        </div>
      </main>
    </Shell>
  );
}
