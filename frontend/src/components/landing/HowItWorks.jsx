import { Fragment } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCloudArrowUp, faSliders, faBookOpen, faArrowLeft, faArrowRight } from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';
import Mascot from './Mascot.jsx';
import SpeechBubble from './SpeechBubble.jsx';

const STEP_ICONS = [faCloudArrowUp, faSliders, faBookOpen];

export default function HowItWorks() {
  const { lang, t } = useLanguage();
  const arrow = lang === 'ar' ? faArrowLeft : faArrowRight;

  return (
    <section id="how-it-works" className="bg-white">
      <div className="max-w-7xl mx-auto px-6 py-20">

        <div className="flex flex-wrap items-end justify-between gap-x-6">
          <h2 className="font-display text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.15] text-manga-ink mb-6 md:mb-14">
            {t.how.title}
          </h2>

          {/* Suad stands on the cards and sums it up */}
          <div className="ms-auto flex items-end gap-12">
            <SpeechBubble tail="end" className="mb-20 md:mb-28 px-7 py-4 font-display text-xl md:text-2xl leading-[1.3] text-manga-ink">
              {t.how.mascot}
            </SpeechBubble>
            <Mascot who="suad" towards="start" className="w-28 md:w-36 shrink-0" />
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-stretch gap-6 md:gap-0">
          {t.how.steps.map((step, index) => (
            <Fragment key={index}>
              <div className="flex-1 panel-border bg-white p-8 relative overflow-hidden">
                <span
                  className="absolute -bottom-6 end-3 font-display text-[8rem] leading-none text-gray-100 select-none pointer-events-none"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>

                <div className="relative flex items-center gap-4 mb-6">
                  <span className="w-14 h-14 bg-manga-red text-white panel-border shadow-[4px_4px_0_#111111] flex items-center justify-center">
                    <FontAwesomeIcon icon={STEP_ICONS[index]} className="text-2xl" />
                  </span>
                  <span className="font-display text-4xl text-manga-ink leading-none">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>

                <h3 className="relative font-display text-3xl leading-[1.2] text-manga-ink mb-3">{step.title}</h3>
                <p className="relative text-base text-gray-700 leading-relaxed">{step.body}</p>
              </div>

              {index < t.how.steps.length - 1 && (
                <div className="hidden md:flex items-center justify-center w-16 shrink-0" aria-hidden="true">
                  <span className="w-10 h-10 bg-manga-yellow panel-border flex items-center justify-center">
                    <FontAwesomeIcon icon={arrow} className="text-manga-ink" />
                  </span>
                </div>
              )}
            </Fragment>
          ))}
        </div>

      </div>
    </section>
  );
}
