import { useEffect, useId } from 'react';
import { ToneDefs, Majdy, Suad } from './characters.jsx';

// CJK faces are large, so each one loads only when its language is shown.
const CJK_FONTS = {
  ja: () => import('@fontsource/noto-sans-jp/700.css'),
  ko: () => import('@fontsource/noto-sans-kr/700.css'),
  zh: () => import('@fontsource/noto-sans-sc/700.css'),
};

/*
 * An original manga page drawn for the landing demo (no third-party artwork).
 * The art is identical for every language; only the lettering layer changes,
 * which is exactly what the translation pipeline does to a real page.
 * Sound effects stay untranslated on purpose: SFX translation is a later iteration.
 */

const WIDTH = 600;
const HEIGHT = 840;

const PANEL_A = { x: 16, y: 16, w: 568, h: 430 };
const PANEL_B = { x: 16, y: 460, w: 270, h: 364 };
const PANEL_C = { x: 300, y: 460, w: 284, h: 364 };

const LETTERING = {
  ja: {
    vertical: true,
    family: "'Noto Sans JP', sans-serif",
    shout: ['嘘だろ！'],
    speech: ['まさか…', 'スアード、', 'お前なのか？'],
    reply: ['ずっと', '待っていたよ、', 'マジディ。'],
    narration: ['その日、', 'すべてが変わった。'],
  },
  zh: {
    vertical: true,
    family: "'Noto Sans SC', sans-serif",
    shout: ['不会吧！'],
    speech: ['难道…', '是你吗，', '苏阿德？'],
    reply: ['我一直', '在等你，', '马吉迪。'],
    narration: ['那一天，', '一切都变了。'],
  },
  ko: {
    vertical: false,
    family: "'Noto Sans KR', sans-serif",
    shout: ['말도', '안 돼!'],
    speech: ['설마…', '너야,', '수아드?'],
    reply: ['계속', '기다렸어,', '마지디.'],
    narration: ['그날,', '모든 것이', '바뀌었다.'],
  },
  en: {
    vertical: false,
    family: "'Bangers', sans-serif",
    shout: ["I CAN'T", 'BELIEVE IT!'],
    speech: ['NO WAY...', "IT'S YOU,", 'SUAD?!'],
    reply: ["I'VE BEEN", 'WAITING,', 'MAJDY.'],
    narration: ['THAT DAY,', 'EVERYTHING', 'CHANGED.'],
  },
  ar: {
    vertical: false,
    rtl: true,
    family: "'Cairo', sans-serif",
    shout: ['لا', 'أصدّق!'],
    speech: ['مستحيل…', 'أهذه أنتِ', 'يا سعاد؟!'],
    reply: ['كنتُ', 'أنتظرك', 'يا مجدي.'],
    narration: ['في ذلك', 'اليوم،', 'تغيّر', 'كل شيء.'],
  },
};

/* Where each text block sits, and how large it is set */
const SLOTS = {
  speech: { cx: 128, cy: 150, size: 22, weight: 700 },
  shout: { cx: 488, cy: 124, size: 25, weight: 900 },
  reply: { cx: 360, cy: 570, size: 17, weight: 700 },
  narration: { cx: 218, cy: 564, size: 16, weight: 700 },
};

/* ── Generated art helpers (deterministic, computed once) ─────────── */

function buildFocusLines(cx, cy, count, outer) {
  const lines = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + ((i * 7) % 5) * 0.006;
    const inner = 175 + ((i * 37) % 70);
    const spread = 0.003 + ((i * 13) % 7) * 0.0014;
    const p1 = [cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner];
    const p2 = [cx + Math.cos(angle - spread) * outer, cy + Math.sin(angle - spread) * outer];
    const p3 = [cx + Math.cos(angle + spread) * outer, cy + Math.sin(angle + spread) * outer];
    lines.push([p1, p2, p3].map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' '));
  }
  return lines;
}

function buildBurst(cx, cy, spikes, outer, inner) {
  const points = [];
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const radius = i % 2 === 0 ? outer + ((i * 17) % 3) * 5 : inner;
    points.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`);
  }
  return points.join(' ');
}

function buildWindows() {
  const buildings = [
    { x: 22, y: 668, w: 52 },
    { x: 78, y: 612, w: 50 },
    { x: 132, y: 700, w: 44 },
    { x: 180, y: 640, w: 56 },
    { x: 240, y: 706, w: 46 },
  ];
  const windows = [];
  buildings.forEach((b, bi) => {
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 3; col++) {
        if ((row * 3 + col + bi) % 4 === 0) continue;
        const y = b.y + 12 + row * 18;
        if (y > 812) continue;
        windows.push({ x: b.x + 8 + col * ((b.w - 16) / 3), y });
      }
    }
  });
  return { buildings, windows };
}

const FOCUS_LINES = buildFocusLines(330, 262, 150, 760);
const SHOUT_BURST = buildBurst(SLOTS.shout.cx, SLOTS.shout.cy, 13, 84, 64);
const CITY = buildWindows();

/* ── Pieces ───────────────────────────────────────────────────────── */

function Bubble({ cx, cy, rx, ry, tail }) {
  const [b1, tip, b2] = tail;
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fff" stroke="#111" strokeWidth="3.5" />
      <polygon points={`${b1} ${tip} ${b2}`} fill="#fff" />
      <polyline points={`${b1} ${tip} ${b2}`} fill="none" stroke="#111" strokeWidth="3.5" strokeLinejoin="round" />
    </g>
  );
}

function Lettering({ slot, lang }) {
  const spec = LETTERING[lang];
  const { cx, cy, size, weight } = SLOTS[slot];
  const lines = spec[slot];

  if (spec.vertical) {
    const gap = size * 1.3;
    return (
      <g fill="#111" fontFamily={spec.family} fontWeight={weight} fontSize={size}>
        {lines.map((line, i) => (
          <text
            key={i}
            x={cx + ((lines.length - 1) / 2 - i) * gap}
            y={cy}
            textAnchor="middle"
            style={{ writingMode: 'vertical-rl' }}
          >
            {line}
          </text>
        ))}
      </g>
    );
  }

  const lineHeight = size * 1.35;
  return (
    <g fill="#111" fontFamily={spec.family} fontWeight={weight} fontSize={size}>
      {lines.map((line, i) => (
        <text
          key={i}
          x={cx}
          y={cy + (i - (lines.length - 1) / 2) * lineHeight}
          textAnchor="middle"
          dominantBaseline="central"
          direction={spec.rtl ? 'rtl' : 'ltr'}
          letterSpacing={lang === 'en' ? '0.5' : '0'}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

function Sfx({ x, y, text, size, rotate, vertical, color = '#111', outline = '#fff' }) {
  return (
    <text
      x={x}
      y={y}
      fontFamily="'Noto Sans JP', sans-serif"
      fontWeight="900"
      fontSize={size}
      fill={color}
      stroke={outline}
      strokeWidth="7"
      strokeLinejoin="round"
      textAnchor="middle"
      transform={`rotate(${rotate} ${x} ${y})`}
      style={{ paintOrder: 'stroke', writingMode: vertical ? 'vertical-rl' : 'horizontal-tb' }}
    >
      {text}
    </text>
  );
}

/* ── Panel A: Majdy, close-up on focus lines ───────────── */

function PanelA({ id }) {
  return (
    <g>
      <rect x={PANEL_A.x} y={PANEL_A.y} width={PANEL_A.w} height={PANEL_A.h} fill="#fff" />
      {FOCUS_LINES.map((points, i) => (
        <polygon key={i} points={points} fill="#111" />
      ))}

      <Majdy id={id} />

      {/* Heartbeat SFX (left in the source language on purpose) */}
      <Sfx x={78} y={290} text="ドクン" size={54} rotate={-6} vertical />
    </g>
  );
}

/* ── Panel B: rainy city at night, narration box ─────────────────── */

function PanelB({ id }) {
  return (
    <g>
      <rect x={PANEL_B.x} y={PANEL_B.y} width={PANEL_B.w} height={PANEL_B.h} fill="#fff" />
      <rect x={PANEL_B.x} y={PANEL_B.y} width={PANEL_B.w} height={PANEL_B.h} fill={`url(#${id('toneDense')})`} />
      <circle cx="76" cy="540" r="30" fill="#fff" stroke="#111" strokeWidth="3" />
      <path d="M62,530 C66,524 74,522 80,524" fill="none" stroke="#111" strokeWidth="1.5" opacity="0.4" />
      {CITY.buildings.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={824 - b.y} fill="#111" />
      ))}
      {CITY.windows.map((w, i) => (
        <rect key={i} x={w.x} y={w.y} width="7" height="9" fill="#fff" />
      ))}
      <rect x={PANEL_B.x} y={PANEL_B.y} width={PANEL_B.w} height={PANEL_B.h} fill={`url(#${id('rain')})`} />

      {/* Narration box */}
      <rect x="160" y="476" width="116" height="176" fill="#fff" stroke="#111" strokeWidth="3" />

      <Sfx x={112} y={800} text="ザアアア" size={34} rotate={-8} color="#fff" outline="#111" />
    </g>
  );
}

/* ── Panel C: Suad in profile ────────────────────────────── */

function PanelC({ id }) {
  return (
    <g>
      <rect x={PANEL_C.x} y={PANEL_C.y} width={PANEL_C.w} height={PANEL_C.h} fill="#fff" />
      <rect x={PANEL_C.x} y={PANEL_C.y} width={PANEL_C.w} height="200" fill={`url(#${id('tone')})`} mask={`url(#${id('fadeDown')})`} />

      <Suad />
    </g>
  );
}

/* ── The page ─────────────────────────────────────────────────────── */

export default function MangaScene({ lang, title }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  useEffect(() => {
    // The sound effects are always Japanese, so that face is needed in every language.
    CJK_FONTS.ja();
    if (CJK_FONTS[lang]) CJK_FONTS[lang]();
  }, [lang]);
  const id = (name) => `${uid}-${name}`;

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="block w-full h-full"
      role="img"
      aria-label={title}
      lang={lang}
    >
      <defs>
        <ToneDefs id={id} />
        <pattern id={id('toneDense')} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <circle cx="2.5" cy="2.5" r="1.75" fill="#111" />
        </pattern>
        <pattern id={id('rain')} width="14" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(16)">
          <line x1="7" y1="0" x2="7" y2="20" stroke="#fff" strokeWidth="1.3" />
        </pattern>
        <linearGradient id={id('fadeGradient')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <mask id={id('fadeDown')}>
          <rect x={PANEL_C.x} y={PANEL_C.y} width={PANEL_C.w} height="200" fill={`url(#${id('fadeGradient')})`} />
        </mask>
        <clipPath id={id('clipA')}>
          <rect x={PANEL_A.x} y={PANEL_A.y} width={PANEL_A.w} height={PANEL_A.h} />
        </clipPath>
        <clipPath id={id('clipB')}>
          <rect x={PANEL_B.x} y={PANEL_B.y} width={PANEL_B.w} height={PANEL_B.h} />
        </clipPath>
        <clipPath id={id('clipC')}>
          <rect x={PANEL_C.x} y={PANEL_C.y} width={PANEL_C.w} height={PANEL_C.h} />
        </clipPath>
      </defs>

        <rect width={WIDTH} height={HEIGHT} fill="#fff" />

        <g clipPath={`url(#${id('clipA')})`}>
          <PanelA id={id} />
          <Bubble cx={128} cy={150} rx={78} ry={102} tail={['180,215', '250,236', '196,196']} />
          <polygon points={SHOUT_BURST} fill="#fff" stroke="#111" strokeWidth="3.5" strokeLinejoin="miter" />
        </g>

        <g clipPath={`url(#${id('clipB')})`}>
          <PanelB id={id} />
        </g>

        <g clipPath={`url(#${id('clipC')})`}>
          <PanelC id={id} />
          <Bubble cx={360} cy={570} rx={50} ry={88} tail={['392,615', '412,648', '380,636']} />
        </g>

        {[PANEL_A, PANEL_B, PANEL_C].map((p, i) => (
          <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} fill="none" stroke="#111" strokeWidth="5" />
        ))}

        {/* Lettering layer: the only thing that changes between languages */}
        <Lettering slot="speech" lang={lang} />
        <Lettering slot="shout" lang={lang} />
        <Lettering slot="reply" lang={lang} />
        <Lettering slot="narration" lang={lang} />
    </svg>
  );
}
