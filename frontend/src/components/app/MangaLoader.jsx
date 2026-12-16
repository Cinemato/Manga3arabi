import { useEffect, useState } from 'react';
import { useLanguage } from '../../i18n.jsx';

/*
 * The manga loader: one inked panel that keeps performing a "special move", in the spirit of
 * battle shonen, drawn from scratch with no characters, names or costumes:
 *   1. the energy wave: cupped hands charge a ball, then a beam crosses the panel
 *   2. the spinning sphere: a swirling ball held in one open palm
 *   3. the rubber punch: a stretching arm throws a fist straight at the reader
 * Each move lasts 2.4 s with its own sound effect and caption. Reduced motion shows one still frame.
 */

const MOVE_MS = 2400;
const BURST = '40,2 44,28 62,10 50,32 78,30 56,44 72,66 46,52 44,78 40,54 36,78 34,52 8,66 24,44 2,30 30,32 18,10 36,28';
const INK = '#111111';
const YELLOW = '#ffd700';

// Focus lines converging on a point, as thin wedges.
function FocusLines({ cx = 50, cy = 50, count = 28, inner = 30 }) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + (i % 3) * 0.04;
    const w = i % 3 === 0 ? 0.04 : 0.02;
    const p = (r, t) => `${(cx + r * Math.cos(t)).toFixed(1)},${(cy + r * Math.sin(t)).toFixed(1)}`;
    return <polygon key={i} points={`${p(inner + (i % 2) * 6, a)} ${p(95, a - w)} ${p(95, a + w)}`} fill={INK} />;
  });
}

function EnergyWave() {
  return (
    <>
      <g className="mv-lines-in"><FocusLines cx={24} cy={50} inner={18} /></g>
      {/* Beam: outlined bar that shoots from the hands to the far edge */}
      <g className="mv-beam">
        <rect x="24" y="39" width="84" height="22" fill={YELLOW} stroke={INK} strokeWidth="3" />
        <rect x="24" y="47" width="84" height="6" fill="#ffffff" />
        <path d="M40 39 L46 33 M62 61 L68 67 M78 39 L86 31 M90 61 L96 68" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      </g>
      {/* Charging ball between the palms */}
      <g className="mv-charge">
        <circle cx="24" cy="50" r="13" fill={YELLOW} stroke={INK} strokeWidth="3" />
        <circle cx="24" cy="50" r="5" fill="#ffffff" />
      </g>
      {/* Cupped hands with forearms coming in from the edge */}
      <g fill="#ffffff" stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M-4 22 L14 30 Q22 31 24 36 L20 38 Q14 35 10 37 L-4 34 Z" />
        <path d="M-4 78 L14 70 Q22 69 24 64 L20 62 Q14 65 10 63 L-4 66 Z" />
        <path d="M14 30 Q6 38 9 44" fill="none" />
        <path d="M14 70 Q6 62 9 56" fill="none" />
      </g>
    </>
  );
}

function SpinningSphere() {
  return (
    <>
      <g className="mv-spin-slow"><FocusLines cx={50} cy={44} inner={26} count={24} /></g>
      {/* The sphere: outlined ball with swirl strokes that spin fast, and a ring that spins back */}
      <g className="mv-sphere">
        <circle cx="50" cy="44" r="22" fill="#ffffff" stroke={INK} strokeWidth="3" />
        <g className="mv-swirl" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round">
          <path d="M50 26 Q66 30 64 46" />
          <path d="M68 44 Q62 60 46 60" />
          <path d="M50 62 Q34 58 36 42" />
          <path d="M32 44 Q38 28 54 28" />
          <circle cx="50" cy="44" r="6" fill={YELLOW} />
        </g>
        <circle className="mv-ring" cx="50" cy="44" r="28" fill="none" stroke={INK} strokeWidth="2" strokeDasharray="6 7" />
      </g>
      {/* Open palm underneath, fingers spread */}
      <g fill="#ffffff" stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M36 104 L38 84 Q30 80 28 72 Q27 68 31 69 L37 76 L38 70 Q38 66 42 67 L44 74 L46 68 Q47 64 51 65 L52 74 L55 69 Q57 66 60 68 L59 76 L63 72 Q67 70 68 74 L64 84 L64 104 Z" />
      </g>
    </>
  );
}

function RubberPunch() {
  return (
    <>
      <g className="mv-lines-in"><FocusLines cx={48} cy={46} inner={22} /></g>
      <g transform="translate(13 11) scale(0.88)">
        <polygon className="mv-impact" points={BURST} fill={YELLOW} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      </g>
      {/* The arm: an outlined tube that stretches from the corner */}
      <path
        className="mv-arm"
        d="M116 90 Q90 76 66 48 L50 62 Q76 88 92 116 Z"
        fill="#ffffff"
        stroke={INK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path className="mv-arm" d="M100 92 Q86 82 74 68 M90 104 Q76 92 66 80" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      {/* Fist, knuckles toward the reader */}
      <g className="mv-fist" fill="#ffffff" stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M33 38 Q33 31 40 31 L60 31 Q66 31 66 38 L66 56 Q66 63 59 63 L40 63 Q33 63 33 56 Z" />
        <path d="M41 31 L41 46 M50 31 L50 46 M58 31 L58 46" fill="none" />
        <path d="M33 47 Q42 50 50 47" fill="none" />
      </g>
    </>
  );
}

const MOVES = [EnergyWave, SpinningSphere, RubberPunch];

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return reduced;
}

export default function MangaLoader({ size = 'lg', caption = true, label, tone = 'light' }) {
  const { t } = useLanguage();
  const reduced = useReducedMotion();
  const moves = t.app.loader.moves;
  const [move, setMove] = useState(0);

  useEffect(() => {
    if (reduced) return undefined;
    const timer = setInterval(() => setMove((m) => (m + 1) % MOVES.length), MOVE_MS);
    return () => clearInterval(timer);
  }, [reduced]);

  const Move = MOVES[move];
  const small = size === 'sm';

  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-5">
      <span className="sr-only">{label ?? t.app.loader.label}</span>
      <div
        key={`move-${move}`}
        aria-hidden="true"
        className={`loader-panel relative overflow-hidden bg-white border-[4px] border-manga-ink ${small ? 'w-32 h-32' : 'w-48 h-48'}`}
      >
        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full">
          <Move />
        </svg>
        <span className={`loader-sfx absolute top-1.5 end-2 font-display text-manga-red leading-none ${small ? 'text-xl' : 'text-3xl'}`}>
          {moves[move].sfx}
        </span>
      </div>
      {caption && (
        <p key={`line-${move}`} aria-hidden="true"
          className={`loader-caption font-display text-xl ${tone === 'dark' ? 'text-white' : 'text-manga-ink'}`}>
          {moves[move].line}
        </p>
      )}
    </div>
  );
}

// Quick wait: a spinning shuriken. Used for page changes and data loads.
export function Shuriken({ className = 'w-14 h-14', tone = 'light' }) {
  const ink = tone === 'dark' ? '#ffffff' : INK;
  const paper = tone === 'dark' ? INK : '#ffffff';
  const facet = tone === 'dark' ? '#9ca3af' : '#4b5563';
  return (
    <svg viewBox="0 0 100 100" className={`shuriken ${className}`} aria-hidden="true">
      <polygon points="50,4 60,40 96,50 60,60 50,96 40,60 4,50 40,40" fill={ink} />
      <polygon points="50,4 60,40 50,50" fill={facet} />
      <polygon points="96,50 60,60 50,50" fill={facet} />
      <polygon points="50,96 40,60 50,50" fill={facet} />
      <polygon points="4,50 40,40 50,50" fill={facet} />
      <circle cx="50" cy="50" r="8" fill={paper} stroke={ink} strokeWidth="3" />
    </svg>
  );
}

export function QuickLoader({ label, tone = 'light', className = '' }) {
  const { t } = useLanguage();
  return (
    <div role="status" className={`quick-loader flex items-center justify-center ${className}`}>
      <span className="sr-only">{label ?? t.app.loader.label}</span>
      <Shuriken tone={tone} />
    </div>
  );
}

// A whole-screen quick wait.
export function FullScreenLoader({ label }) {
  return <QuickLoader label={label} className="min-h-full h-full" />;
}

// Inline wait: a strip of three panels that ink in one after another. Inherits currentColor.
export function InkStrip({ className = '' }) {
  return (
    <span aria-hidden="true" className={`ink-strip inline-flex items-stretch gap-[3px] align-middle ${className}`}>
      <span />
      <span />
      <span />
    </span>
  );
}
