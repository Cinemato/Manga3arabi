import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft,
  faArrowRight,
  faLock,
  faFileZipper,
  faLayerGroup,
  faDownload,
} from '@fortawesome/free-solid-svg-icons';
import { useLanguage } from '../../i18n.jsx';

const SOURCES = [
  { code: 'ja', native: '日本語', font: "'Noto Sans JP', sans-serif" },
  { code: 'ko', native: '한국어', font: "'Noto Sans KR', sans-serif" },
  { code: 'zh', native: '中文', font: "'Noto Sans SC', sans-serif" },
  { code: 'en', native: 'English', font: "'Bangers', sans-serif" },
];

const FACT_ICONS = {
  lock: faLock,
  zip: faFileZipper,
  layers: faLayerGroup,
  download: faDownload,
};

function LanguagePair({ source, sourceName, targetName, arrow }) {
  return (
    <div className="flex items-center gap-4 shrink-0 bg-white text-manga-ink border-[3px] border-manga-ink px-4 py-1.5 shadow-[3px_3px_0_#e62020]">
      <span className="flex flex-col leading-tight">
        <span className="text-lg font-bold" style={{ fontFamily: source.font }}>
          {source.native}
        </span>
        <span className="text-[11px] font-bold text-gray-500">{sourceName}</span>
      </span>
      <FontAwesomeIcon icon={arrow} className="text-manga-red text-lg" />
      <span className="font-display text-2xl text-manga-red leading-none">{targetName}</span>
    </div>
  );
}

function Fact({ icon, text }) {
  return (
    <div className="flex items-center gap-3 shrink-0 text-white">
      <span className="w-9 h-9 bg-manga-yellow text-manga-ink border-2 border-white flex items-center justify-center">
        <FontAwesomeIcon icon={FACT_ICONS[icon]} />
      </span>
      <span className="font-bold text-base whitespace-nowrap">{text}</span>
    </div>
  );
}

export default function LanguageTicker() {
  const { lang, t } = useLanguage();
  const arrow = lang === 'ar' ? faArrowLeft : faArrowRight;

  const items = [];
  SOURCES.forEach((source, i) => {
    items.push(
      <LanguagePair
        key={`pair-${source.code}`}
        source={source}
        sourceName={t.compare.sources[source.code]}
        targetName={t.ticker.to}
        arrow={arrow}
      />
    );
    const fact = t.ticker.facts[i];
    items.push(<Fact key={`fact-${fact.icon}`} icon={fact.icon} text={fact.text} />);
  });

  return (
    <div className="ticker bg-manga-ink border-y-[4px] border-manga-ink overflow-hidden py-4">
      <div className="animate-marquee flex w-max">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex items-center gap-10 pe-10 shrink-0" aria-hidden={copy === 1}>
            {items}
          </div>
        ))}
      </div>
    </div>
  );
}
