import { useLayoutEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faGlobe } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../i18n.jsx';
import { Logo } from './landing/Navbar.jsx';

/*
 * Every page is a static header above its own scroll area. The scrollbar therefore starts under
 * the header and never runs beside it, and the header keeps the same width on every page.
 */
export default function Shell({ header, children }) {
  const scroller = useRef(null);
  const { pathname, hash } = useLocation();

  // A new page starts at the top (the scroll area is not the window, so the browser won't do it).
  useLayoutEffect(() => {
    if (!hash) scroller.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash]);

  return (
    <div className="h-dvh flex flex-col overflow-hidden">
      {header}
      <div ref={scroller} className="page-scroll flex-1 min-h-0 overflow-y-auto">
        {children}
      </div>
    </div>
  );
}

// The one logo used in every header: short form on phones, long form from sm.
export function BrandLink({ to = '/', label = 'Manga3arabi' }) {
  return (
    <Link to={to} aria-label={label} className="shrink-0">
      <img src="/brand/logo-short.svg" alt="" className="w-16 h-auto -my-2 sm:hidden" draggable="false" />
      <Logo className="hidden sm:block h-11" />
    </Link>
  );
}

// Header bar shared by every page: white, 64px, 4px ink rule.
export function HeaderBar({ children }) {
  return (
    <header className="shrink-0 relative z-50 bg-white border-b-[4px] border-manga-ink">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-4 sm:gap-6">
        {children}
      </div>
    </header>
  );
}

// Header for pages without navigation (sign in, sign up, 404): logo and the language toggle.
export function SimpleHeader() {
  const { t, toggleLanguage } = useLanguage();
  return (
    <HeaderBar>
      <BrandLink />
      <button
        type="button"
        onClick={toggleLanguage}
        aria-label={t.nav.switchTo}
        className="ms-auto flex items-center gap-2 text-sm font-bold text-manga-ink hover:text-manga-red transition-colors"
      >
        <FontAwesomeIcon icon={faGlobe} className="text-lg sm:text-sm" />
        <span className="hidden sm:inline">{t.nav.switchTo}</span>
      </button>
    </HeaderBar>
  );
}
