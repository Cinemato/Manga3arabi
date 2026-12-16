import { Link, NavLink, Outlet } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBolt, faGlobe, faUser } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import { useAuth } from '../../auth.jsx';
import Shell, { BrandLink, HeaderBar } from '../Shell.jsx';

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

export function AppNav() {
  const { t, toggleLanguage } = useLanguage();
  const { user } = useAuth();
  const link = ({ isActive }) =>
    `font-display text-xl transition-colors ${isActive ? 'text-manga-red' : 'text-manga-ink hover:text-manga-red'}`;

  return (
    <HeaderBar>
        <BrandLink to="/projects" />

        <NavLink to="/projects" className={link}>{t.app.nav.projects}</NavLink>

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
