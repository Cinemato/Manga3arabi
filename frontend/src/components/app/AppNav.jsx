import { Link, NavLink, Outlet } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBolt, faClockRotateLeft, faGlobe, faPlus, faUser } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import { useAuth } from '../../auth.jsx';
import Shell, { BrandLink, HeaderBar } from '../Shell.jsx';
import { useCountdown } from './ui.jsx';

export function CreditChip() {
  const { t } = useLanguage();
  const { credits } = useAuth();
  if (!credits) return null;
  const out = credits.remaining === 0;
  return (
    <Link
      to="/account"
      title={t.app.nav.credits(credits.remaining)}
      className={`flex items-center border-[3px] border-manga-ink bg-white text-sm font-bold hover:bg-manga-panel transition-colors
        ${out ? 'text-manga-red' : 'text-manga-ink'}`}
    >
      <span className={`w-8 self-stretch flex items-center justify-center border-e-[3px] border-manga-ink ${out ? 'bg-white' : 'bg-manga-yellow'}`}>
        <FontAwesomeIcon icon={faBolt} />
      </span>
      <span className="px-2.5 py-1 tabular-nums">
        <span className="hidden md:inline">{t.app.nav.credits(credits.remaining)}</span>
        <span className="md:hidden">{credits.remaining}</span>
      </span>
    </Link>
  );
}

export function CreditLine() {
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

// The two main places, as a tab switch at the top of each page below desktop width (the
// header has no room for them there).
export function AppTabs() {
  const { t } = useLanguage();
  const tab = ({ isActive }) => `flex-1 flex items-center justify-center gap-2 px-2 py-3 whitespace-nowrap font-display text-[clamp(1.05rem,5.2vw,1.25rem)] leading-none transition-colors
    ${isActive ? 'bg-manga-red text-white' : 'bg-white text-manga-ink hover:bg-manga-panel'}`;
  return (
    <nav aria-label={t.app.nav.main} className="lg:hidden flex border-[4px] border-manga-ink shadow-[4px_4px_0_#111111] mb-8 divide-x-[4px] divide-manga-ink rtl:divide-x-reverse">
      <NavLink to="/translate" className={tab}><FontAwesomeIcon icon={faPlus} className="text-[0.75em]" />{t.app.nav.newTranslation}</NavLink>
      <NavLink to="/projects" end className={tab}><FontAwesomeIcon icon={faClockRotateLeft} className="text-[0.75em]" />{t.app.nav.projects}</NavLink>
    </nav>
  );
}

export function AppNav() {
  const { t, toggleLanguage } = useLanguage();
  const { user } = useAuth();
  const link = ({ isActive }) =>
    `font-display text-xl transition-colors ${isActive ? 'text-manga-red' : 'text-manga-ink hover:text-manga-red'}`;

  return (
    <HeaderBar>
        <BrandLink to="/translate" />

        <nav className="hidden lg:flex items-center gap-6" aria-label={t.app.nav.main}>
          <NavLink to="/translate" className={link}>{t.app.nav.newTranslation}</NavLink>
          <NavLink to="/projects" className={link}>{t.app.nav.projects}</NavLink>
        </nav>

        <div className="ms-auto flex items-center gap-3 sm:gap-4">
          <CreditChip />
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t.nav.switchTo}
            className="flex items-center gap-2 text-sm font-bold text-manga-ink hover:text-manga-red transition-colors"
          >
            <FontAwesomeIcon icon={faGlobe} className="text-lg sm:text-sm" />
            <span className="hidden lg:inline">{t.nav.switchTo}</span>
          </button>
          <NavLink
            to="/account"
            aria-label={t.app.nav.account}
            className={({ isActive }) => `flex items-center gap-2 text-sm font-bold transition-colors
              ${isActive ? 'text-manga-red' : 'text-manga-ink hover:text-manga-red'}`}
          >
            <span className="w-9 h-9 flex items-center justify-center bg-manga-ink text-white border-[3px] border-manga-ink">
              <FontAwesomeIcon icon={faUser} />
            </span>
            <span className="hidden lg:inline max-w-[10rem] truncate">{user?.displayName}</span>
          </NavLink>
        </div>
    </HeaderBar>
  );
}

export default function AppLayout() {
  return (
    <Shell header={<AppNav />}>
      <main className="min-h-full bg-white">
        <Outlet />
      </main>
    </Shell>
  );
}
