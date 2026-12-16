import { useLayoutEffect, useRef, useState } from 'react';
import { useLanguage } from '../../i18n.jsx';

/*
 * A manga speech balloon. The oval and its tail are one continuous SVG path, sized to the
 * content box, so the ink outline runs from the oval into the tail without a seam.
 * `tail`: the side the tail leaves from, 'start' | 'end' (reading direction) or 'down'.
 * `mobileTail`: optionally replaces it below md (768px).
 */

const STROKE = 4;
const TAIL = 42; // how far the tail reaches past the oval

const deg = (d) => (d * Math.PI) / 180;

function balloonPath(w, h, side) {
  const cx = w / 2;
  const cy = h / 2;
  const rx = w / 2 - STROKE / 2;
  const ry = h / 2 - STROKE / 2;
  const at = (a) => [cx + rx * Math.cos(deg(a)), cy + ry * Math.sin(deg(a))];
  const f = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

  if (side === 'down') {
    // Base around the bottom, slightly toward the left; tip below.
    const a = at(84);
    const b = at(104);
    const tip = [cx - rx * 0.12, h + TAIL];
    return [
      `M${f(b)}`,
      `A${rx.toFixed(1)},${ry.toFixed(1)} 0 1 1 ${f(a)}`,
      `Q${f([a[0] - 2, h + TAIL * 0.45])} ${f(tip)}`,
      `Q${f([tip[0] + 4, h + 4])} ${f(b)}`,
      'Z',
    ].join(' ');
  }

  // Tall balloons: the tail leaves the lower side and sweeps down toward the speaker below.
  if (h >= 120) {
    const a = at(28);
    const b = at(50);
    const tip = [w + TAIL * 0.8, cy + ry * 1.08];
    return [
      `M${f(b)}`,
      `A${rx.toFixed(1)},${ry.toFixed(1)} 0 1 1 ${f(a)}`,
      `Q${f([a[0] + TAIL * 0.55, a[1] + 6])} ${f(tip)}`,
      `Q${f([b[0] + TAIL * 0.35, b[1] - 2])} ${f(b)}`,
      'Z',
    ].join(' ');
  }

  // Short balloons: tail on the right, just below the middle; the left version is mirrored.
  // A wide base so the tail doesn't read as a thin spike.
  const a = at(-6);
  const b = at(34);
  const tip = [w + TAIL, cy + ry * 0.55];
  return [
    `M${f(b)}`,
    `A${rx.toFixed(1)},${ry.toFixed(1)} 0 1 1 ${f(a)}`,
    `Q${f([w + TAIL * 0.45, a[1] + 2])} ${f(tip)}`,
    `Q${f([w + 4, tip[1] - 6])} ${f(b)}`,
    'Z',
  ].join(' ');
}

function useSize(ref) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const update = () => setSize({ w: node.offsetWidth, h: node.offsetHeight, wide: window.innerWidth >= 768 });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [ref]);
  return size;
}

export default function SpeechBubble({ tail, mobileTail, className = '', children }) {
  const { lang } = useLanguage();
  const ref = useRef(null);
  const size = useSize(ref);

  let shape = null;
  if (size) {
    const side = !size.wide && mobileTail ? mobileTail : tail;
    // Resolve reading direction to a screen side: start is the right in Arabic.
    const screen = side === 'down' ? 'down' : (side === 'end') === (lang !== 'ar') ? 'right' : 'left';
    const d = balloonPath(size.w, size.h, screen);
    shape = (
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
        viewBox={`0 0 ${size.w} ${size.h}`}
      >
        <path
          d={d}
          transform={screen === 'left' ? `translate(${size.w} 0) scale(-1 1)` : undefined}
          fill="#ffffff"
          stroke="#111111"
          strokeWidth={STROKE}
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
      {shape}
      <div className="relative">{children}</div>
    </div>
  );
}
