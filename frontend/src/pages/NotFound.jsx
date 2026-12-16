import { Link } from 'react-router';
import { useLanguage } from '../i18n.jsx';
import { useAuth } from '../auth.jsx';
import Shell, { SimpleHeader } from '../components/Shell.jsx';

const BURST = '40,2 44,28 62,10 50,32 78,30 56,44 72,66 46,52 44,78 40,54 36,78 34,52 8,66 24,44 2,30 30,32 18,10 36,28';

export default function NotFound() {
  const { t } = useLanguage();
  const { signedIn } = useAuth();
  const s = t.app.notFound;
  return (
    <Shell header={<SimpleHeader />}>
    <main className="min-h-full halftone flex items-center justify-center px-6 py-16">
      <div className="bg-white border-[4px] border-manga-ink shadow-[6px_6px_0_#111111] p-8 md:p-10 max-w-lg text-center">
        <div className="relative w-40 h-40 mx-auto" aria-hidden="true">
          <svg viewBox="0 0 80 80" className="absolute inset-0 w-full h-full">
            <polygon points={BURST} fill="#ffd700" stroke="#111111" strokeWidth="2.5" strokeLinejoin="round" />
          </svg>
          <span className="loader-sfx sfx-now absolute inset-0 flex items-center justify-center font-display text-4xl text-manga-red">
            {s.sfx}
          </span>
        </div>
        <h1 className="mt-4 font-display text-4xl text-manga-ink">{s.title}</h1>
        <p className="mt-2 text-gray-700">{s.body}</p>
        <Link
          to={signedIn ? '/projects' : '/'}
          className="mt-6 inline-block font-display text-xl bg-manga-red text-white px-6 py-2 border-[4px] border-manga-ink shadow-manga"
        >
          {signedIn ? s.home : t.app.auth.home}
        </Link>
      </div>
    </main>
    </Shell>
  );
}
