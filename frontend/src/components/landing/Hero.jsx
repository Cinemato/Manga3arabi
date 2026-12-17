import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faArrowRight, faArrowDown, faCheck, faLock, faCircleInfo, faFaceGrinBeamSweat } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import CompareSlider from './CompareSlider.jsx';
import MangaScene from './MangaScene.jsx';
import Starburst from './Starburst.jsx';
import LanguageTicker from './LanguageTicker.jsx';

const SOURCES = ['ja', 'ko', 'zh', 'en'];

export default function Hero() {
  const { lang, t } = useLanguage();
  const [source, setSource] = useState('ja');
  const forwardIcon = lang === 'ar' ? faArrowLeft : faArrowRight;

  return (
    <section aria-label={t.hero.line1}>
      <div className="flex flex-col md:flex-row md:min-h-[calc(100dvh-68px)]">

        {/* Copy panel (reading start) */}
        <div className="md:flex-1 flex flex-col justify-center px-6 md:px-14 lg:px-20 py-12 md:py-16 border-b-[4px] md:border-b-0 md:border-e-[4px] border-manga-ink">
          <h1 className="font-display leading-[1.15]">
            <span className="block text-[clamp(3rem,7vw,6.5rem)] text-manga-ink">{t.hero.line1}</span>
            <span className="block text-[clamp(3rem,7vw,6.5rem)] text-manga-red">{t.hero.line2}</span>
          </h1>

          <p className="mt-6 text-lg md:text-xl text-gray-700 max-w-xl leading-relaxed">
            {t.hero.sub}
          </p>

          <div className="mt-8 flex flex-wrap gap-4 items-center">
            <div className="relative">
              <Starburst className="absolute -top-5 -end-5 w-14 h-14 pointer-events-none" />
              <a
                id="hero-cta"
                href="/register"
                className="relative z-10 inline-flex items-center gap-3 font-display text-2xl bg-manga-red text-white px-8 py-3 panel-border shadow-manga"
              >
                {t.hero.primary}
                <FontAwesomeIcon icon={forwardIcon} className="text-lg" />
              </a>
            </div>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-3 font-display text-2xl bg-white text-manga-ink px-8 py-3 panel-border shadow-manga"
            >
              {t.hero.secondary}
              <FontAwesomeIcon icon={faArrowDown} className="text-base" />
            </a>
          </div>

          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold text-gray-600">
            <li className="flex items-center gap-2">
              <FontAwesomeIcon icon={faCheck} className="text-manga-red" />
              {t.hero.noCard}
            </li>
            <li className="flex items-center gap-2">
              <FontAwesomeIcon icon={faLock} className="text-manga-red" />
              {t.hero.private}
            </li>
          </ul>
        </div>

        {/* Screentone gutter */}
        <div className="hidden md:block w-14 halftone border-e-[4px] border-manga-ink" aria-hidden="true" />

        {/* Demo panel (reading end) */}
        <div id="demo" className="md:flex-1 flex flex-col items-center justify-center gap-4 px-6 md:px-10 py-10 bg-manga-panel scroll-mt-4">
          {/* Phones: the label on top, the four languages in one even row. */}
          <div className="w-full max-w-[460px] sm:w-auto sm:max-w-none flex flex-col sm:flex-row items-center gap-2" role="radiogroup" aria-label={t.compare.from}>
            <span className="font-bold text-sm text-gray-600 sm:me-1">{t.compare.from}</span>
            <div className="w-full sm:w-auto grid grid-cols-4 gap-1.5 sm:flex sm:gap-2">
            {SOURCES.map((code) => (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={source === code}
                onClick={() => setSource(code)}
                className={`px-1 sm:px-3 py-1 text-[13px] sm:text-sm font-bold whitespace-nowrap border-[3px] border-manga-ink transition-colors ${
                  source === code ? 'bg-manga-ink text-white' : 'bg-white text-manga-ink hover:bg-manga-yellow'
                }`}
              >
                {t.compare.sources[code]}
              </button>
            ))}
            </div>
          </div>

          <div className="animate-panel-rise panel-border shadow-[6px_6px_0_#111111] aspect-[600/840] w-full max-w-[460px] md:w-auto md:max-w-none md:h-[min(calc(100vh-260px),660px)]">
            <CompareSlider
              before={<MangaScene lang={source} title={`${t.compare.original}: ${t.compare.sources[source]}`} />}
              after={<MangaScene lang="ar" title={t.compare.translated} />}
              beforeLabel={`${t.compare.original}: ${t.compare.sources[source]}`}
              afterLabel={t.compare.translated}
              handleLabel={t.compare.handle}
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-3">
            <p className="flex items-center gap-2 text-xs text-gray-500">
              <FontAwesomeIcon icon={faCircleInfo} />
              {t.compare.caption}
            </p>
            <span className="relative -rotate-3 inline-flex items-center gap-2 bg-manga-yellow border-[3px] border-manga-ink px-3 py-1 shadow-[3px_3px_0_#111111] font-display text-lg leading-none text-manga-ink">
              <FontAwesomeIcon icon={faFaceGrinBeamSweat} className="text-base" />
              {t.compare.joke}
              {/* Bubble tail pointing back at the caption */}
              <span
                className="absolute top-1/2 -translate-y-1/2 -start-[11px] w-0 h-0"
                style={{
                  borderTop: '7px solid transparent',
                  borderBottom: '7px solid transparent',
                  borderInlineEnd: '10px solid #111111',
                }}
                aria-hidden="true"
              />
            </span>
          </div>
        </div>
      </div>

      <LanguageTicker />
    </section>
  );
}
