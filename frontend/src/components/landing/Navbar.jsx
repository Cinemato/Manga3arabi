import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGlobe } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import { useAuth } from '../../auth.jsx';
import { BrandLink, HeaderBar } from '../Shell.jsx';

export function Logo({ className = '', dark = false }) {
  return (
    <img
      src={dark ? '/brand/logo-long-dark.svg' : '/brand/logo-long-light.svg'}
      alt="Manga3arabi"
      className={`block w-auto select-none ${className}`}
      draggable="false"
    />
  );
}

export default function Navbar() {
  const { t, toggleLanguage } = useLanguage();
  const { signedIn } = useAuth();

  return (
    <HeaderBar>
        <BrandLink />

        <div className="hidden md:flex flex-1 justify-center items-center gap-8">
          <a href="#how-it-works" className="font-display text-xl text-manga-ink hover:text-manga-red transition-colors">
            {t.nav.how}
          </a>
          <a href="#features" className="font-display text-xl text-manga-ink hover:text-manga-red transition-colors">
            {t.nav.features}
          </a>
        </div>

        <div className="ms-auto md:ms-0 flex items-center gap-3 md:gap-5 shrink-0">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t.nav.switchTo}
            className="flex items-center gap-2 text-sm font-bold text-manga-ink hover:text-manga-red transition-colors"
          >
            <FontAwesomeIcon icon={faGlobe} className="text-lg sm:text-sm" />
            <span className="hidden sm:inline">{t.nav.switchTo}</span>
          </button>
          {!signedIn && (
            <a href="/login" className="hidden sm:inline text-sm font-bold text-manga-ink hover:text-manga-red transition-colors">
              {t.nav.signIn}
            </a>
          )}
          <a
            href={signedIn ? '/translate' : '/register'}
            className="font-display text-xl bg-manga-red text-white px-4 py-1.5 panel-border shadow-manga"
          >
            {signedIn ? t.app.nav.newTranslation : t.nav.start}
          </a>
        </div>

    </HeaderBar>
  );
}
