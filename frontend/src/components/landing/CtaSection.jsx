import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft, faArrowRight, faCheck } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import Starburst from './Starburst.jsx';
import Mascot from './Mascot.jsx';
import SpeechBubble from './SpeechBubble.jsx';

export default function CtaSection() {
  const { lang, t } = useLanguage();
  const forwardIcon = lang === 'ar' ? faArrowLeft : faArrowRight;

  return (
    <section className="border-t-[4px] border-manga-ink bg-manga-ink overflow-hidden">
      <div className="max-w-7xl mx-auto px-6 pt-16 md:pt-20 pb-16 md:pb-0 flex flex-col md:flex-row items-center md:items-end justify-between gap-10 md:gap-12">

        {/* Majdy stands on the section floor and says the line */}
        <div className="flex flex-col md:flex-row items-center md:items-end gap-12 md:gap-14">
        <Mascot who="majdy" towards="end" halo className="w-40 md:w-60 shrink-0 order-last md:order-first" />

        {/* Manga speech balloon, tail pointing at Majdy (down at him on phones) */}
        <SpeechBubble tail="start" mobileTail="down" className="px-14 py-12 md:px-20 md:py-14 max-w-xl text-center md:mb-24">
          <p className="font-display text-[clamp(2rem,3.5vw,3rem)] leading-[1.2] text-manga-ink">
            {t.cta.lines.map((line) => (
              <span key={line} className="block">{line}</span>
            ))}
          </p>
          <p className="font-display text-[clamp(1.6rem,2.8vw,2.4rem)] leading-[1.2] text-manga-red mt-3" dir="rtl" lang="ar">
            {t.cta.punch}
          </p>
        </SpeechBubble>
        </div>

        <div className="w-full md:w-auto flex flex-col items-stretch md:items-start gap-4 shrink-0 md:self-center">
          <div className="relative">
            <Starburst className="absolute -top-6 -start-6 w-16 h-16 pointer-events-none" />
            <a
              href="/register"
              className="relative z-10 w-full md:w-auto inline-flex items-center justify-center gap-3 whitespace-nowrap font-display text-[clamp(1.5rem,7vw,1.875rem)] md:text-3xl bg-manga-red text-white px-5 sm:px-10 py-4 panel-border shadow-manga-red"
            >
              {t.cta.button}
              <FontAwesomeIcon icon={forwardIcon} className="text-xl" />
            </a>
          </div>
          <p className="flex items-center gap-2 text-sm font-bold text-gray-400">
            <FontAwesomeIcon icon={faCheck} className="text-manga-yellow" />
            {t.cta.note}
          </p>
        </div>

      </div>
    </section>
  );
}
