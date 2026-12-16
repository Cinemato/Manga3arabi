import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faLanguage,
  faLock,
  faLayerGroup,
  faGlobe,
  faCommentDots,
  faDownload,
} from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';

const FEATURE_ICONS = [faLanguage, faLock, faLayerGroup, faGlobe, faCommentDots, faDownload];

export default function Features() {
  const { t } = useLanguage();
  const [large, ...rest] = t.features.items;

  return (
    <section id="features" className="border-t-[4px] border-manga-ink bg-manga-panel">
      <div className="max-w-7xl mx-auto px-6 py-20">

        <h2 className="font-display text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.15] text-manga-ink mb-14">
          {t.features.title}
        </h2>

        <div className="grid md:grid-cols-3 gap-6 md:gap-0">

          {/* Lead feature: Arabic typesetting is the product's reason to exist */}
          <div className="panel-border bg-manga-ink text-white p-10 md:row-span-3 relative overflow-hidden">
            <span
              className="absolute -bottom-10 end-2 font-display text-[13rem] leading-none text-white/10 select-none pointer-events-none"
              aria-hidden="true"
            >
              ع
            </span>
            <div className="relative">
              <span className="w-16 h-16 bg-manga-red text-white border-4 border-white flex items-center justify-center mb-8">
                <FontAwesomeIcon icon={FEATURE_ICONS[0]} className="text-3xl" />
              </span>
              <h3 className="font-display text-4xl leading-[1.2] mb-4">{large.title}</h3>
              <p className="text-lg text-gray-300 leading-relaxed">{large.body}</p>
            </div>
          </div>

          {rest.map((feature, index) => (
            <div
              key={feature.title}
              className={`panel-border bg-white p-6 md:-mt-[4px] md:-ms-[4px] flex gap-4 items-start ${
                index === rest.length - 1 ? 'md:col-span-2' : ''
              }`}
            >
              <span className="w-12 h-12 bg-white text-manga-red panel-border shadow-[4px_4px_0_#111111] flex items-center justify-center shrink-0">
                <FontAwesomeIcon icon={FEATURE_ICONS[index + 1]} className="text-xl" />
              </span>
              <div>
                <h3 className="font-display text-2xl leading-[1.2] text-manga-ink mb-1">{feature.title}</h3>
                <p className="text-base text-gray-700 leading-relaxed">{feature.body}</p>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
