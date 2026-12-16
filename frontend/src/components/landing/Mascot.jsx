import { useId } from 'react';
import { useLanguage } from '../../i18n.jsx';
import { ToneDefs, Majdy, Suad, MAJDY_BOX, SUAD_BOX } from './characters.jsx';

/*
 * Majdy and Suad as mascots: the exact figures from the demo page (characters.jsx),
 * cropped to a bust that is cut flat at the bottom so it stands on an edge.
 * Suad is drawn in profile; she is mirrored so she always faces her speech bubble.
 */

const FIGURES = {
  majdy: { Figure: Majdy, box: MAJDY_BOX, nativeFacing: null },
  suad: { Figure: Suad, box: SUAD_BOX, nativeFacing: 'left' },
};

/**
 * @param who      'majdy' | 'suad'
 * @param towards  'start' | 'end': where the speech bubble is, in reading direction
 * @param halo     white outline around the figure, for dark grounds
 */
export default function Mascot({ who, towards = 'start', halo = false, className = '' }) {
  const { lang } = useLanguage();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (name) => `${uid}-${name}`;
  const { Figure, box, nativeFacing } = FIGURES[who];

  // Reading start is screen-right in Arabic.
  const bubbleSide = (towards === 'start') === (lang === 'ar') ? 'right' : 'left';
  const flip = nativeFacing !== null && nativeFacing !== bubbleSide;
  const mirror = flip ? `translate(${2 * box.x + box.w} 0) scale(-1 1)` : undefined;

  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      className={`block h-auto select-none overflow-visible ${className}`}
      aria-hidden="true"
    >
      <defs>
        <ToneDefs id={id} />
        {halo && (
          <filter id={id('halo')} x="-10%" y="-10%" width="120%" height="120%">
            <feMorphology in="SourceAlpha" operator="dilate" radius="7" result="grown" />
            <feFlood floodColor="#ffffff" />
            <feComposite in2="grown" operator="in" result="outline" />
            <feMerge>
              <feMergeNode in="outline" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        )}
        <clipPath id={id('crop')}>
          <rect x={box.x - 40} y={box.y - 40} width={box.w + 80} height={box.h + 40} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id('crop')})`}>
        <g filter={halo ? `url(#${id('halo')})` : undefined} transform={mirror}>
          <Figure id={id} />
        </g>
      </g>
    </svg>
  );
}
