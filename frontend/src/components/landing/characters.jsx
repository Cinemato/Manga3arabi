/*
 * Majdy (مجدي) and Suad (سعاد): the two characters of the demo manga page.
 * Drawn once here, in the demo page's coordinates (600 x 840), and shared by
 * MangaScene (the demo page) and Mascot (the same characters elsewhere on the site),
 * so they always look exactly the same.
 *
 * `id(name)` scopes the screentone pattern id; render <ToneDefs id={id} /> in the same SVG.
 */

export function ToneDefs({ id }) {
  return (
    <pattern id={id('tone')} width="6" height="6" patternUnits="userSpaceOnUse">
      <circle cx="3" cy="3" r="1.15" fill="#111" />
    </pattern>
  );
}

/* Majdy, wide-eyed, front on. Shoulders are cut flat at y = 446. */
export const MAJDY_BOX = { x: 120, y: 40, w: 424, h: 406 };

export function Majdy({ id }) {
  return (
    <g>
      {/* Uniform: black gakuran with standing collar */}
      <path d="M128,446 C150,398 222,376 292,368 L304,446 Z" fill="#111" />
      <path d="M370,368 C440,376 512,398 534,446 L360,446 Z" fill="#111" />
      <path d="M292,370 L300,446 M370,370 L362,446" stroke="#fff" strokeWidth="2" />

      {/* Neck */}
      <path d="M300,318 L294,446 L368,446 L364,318 Z" fill="#fff" />
      <path d="M300,330 L296,380 M364,330 L368,380" stroke="#111" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M300,340 C320,362 346,362 364,342 L366,372 C344,382 320,382 298,374 Z" fill={`url(#${id('tone')})`} />

      {/* Ears */}
      <path d="M266,228 C248,220 242,248 250,264 C254,272 262,272 268,268" fill="#fff" stroke="#111" strokeWidth="3.5" />
      <path d="M402,228 C420,220 426,248 418,264 C414,272 406,272 400,268" fill="#fff" stroke="#111" strokeWidth="3.5" />

      {/* Face */}
      <path
        d="M264,186 C260,250 274,300 300,332 C314,348 324,356 334,356 C346,354 362,342 376,324 C398,296 408,250 404,186 C398,128 270,128 264,186 Z"
        fill="#fff"
        stroke="#111"
        strokeWidth="4"
      />
      <path d="M390,204 C404,252 396,300 372,328 C390,294 394,252 384,208 Z" fill={`url(#${id('tone')})`} />

      {/* Eyebrows, raised */}
      <path d="M280,240 C290,228 306,226 318,232" fill="none" stroke="#111" strokeWidth="5" strokeLinecap="round" />
      <path d="M346,232 C358,226 374,228 384,240" fill="none" stroke="#111" strokeWidth="5" strokeLinecap="round" />

      {/* Eyes: wide whites, small pupils */}
      <path d="M278,264 C282,248 316,246 324,260 C318,274 286,278 278,264 Z" fill="#fff" stroke="#111" strokeWidth="2.5" />
      <path d="M276,264 C282,246 318,242 326,260" fill="none" stroke="#111" strokeWidth="5" strokeLinecap="round" />
      <circle cx="302" cy="262" r="10" fill="none" stroke="#111" strokeWidth="1.5" />
      <circle cx="302" cy="262" r="4.5" fill="#111" />
      <path d="M340,260 C348,246 382,248 386,264 C378,278 346,274 340,260 Z" fill="#fff" stroke="#111" strokeWidth="2.5" />
      <path d="M338,260 C346,242 382,246 388,264" fill="none" stroke="#111" strokeWidth="5" strokeLinecap="round" />
      <circle cx="362" cy="262" r="10" fill="none" stroke="#111" strokeWidth="1.5" />
      <circle cx="362" cy="262" r="4.5" fill="#111" />
      <path d="M286,282 L294,280 M370,280 L378,282" stroke="#111" strokeWidth="2" strokeLinecap="round" />

      {/* Nose and open mouth */}
      <path d="M334,282 L338,298 L331,300" fill="none" stroke="#111" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M314,318 C320,306 346,306 352,318 C348,336 318,338 314,318 Z" fill="#111" />
      <path d="M318,315 C326,310 340,310 348,315 L346,318 C336,315 328,315 320,318 Z" fill="#fff" />

      {/* Lines on the cheeks */}
      <path d="M282,296 L286,312 M290,298 L294,314 M372,298 L368,314 M380,296 L376,312" stroke="#111" strokeWidth="2" strokeLinecap="round" />

      {/* Hair: spiky black with bangs */}
      <path
        d="M246,238 L236,172 L212,152 L246,140 L238,94 L280,112 L286,64 L318,98 L340,48 L358,96 L394,60 L394,108 L434,88 L420,136 L454,142 L426,170 L432,232 L410,206 L404,178 L392,216 L380,174 L362,224 L350,172 L332,220 L318,172 L300,216 L290,174 L272,208 L262,180 Z"
        fill="#111"
      />
      <path d="M296,92 C318,84 352,84 372,94" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M276,124 L296,114 M384,112 L404,122" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

/* Suad, calm and smug, in profile facing screen-left. Cut flat at y = 830. */
export const SUAD_BOX = { x: 408, y: 484, w: 190, h: 346 };

export function Suad() {
  return (
    <g>
      {/* Sailor uniform */}
      <path d="M458,742 C468,720 500,712 540,716 C572,720 590,742 590,830 L424,830 C430,792 442,762 458,742 Z" fill="#fff" stroke="#111" strokeWidth="3" />

      {/* Neck and face profile */}
      <path d="M466,680 L462,760 L520,760 L512,660 Z" fill="#fff" />
      <path d="M466,682 C470,712 470,736 464,760" fill="none" stroke="#111" strokeWidth="3" />
      <path
        d="M452,548 C440,560 434,584 432,600 L418,624 L430,630 C428,638 432,642 428,648 C432,652 432,656 430,662 C436,676 452,684 474,680 L512,660 L520,560 Z"
        fill="#fff"
      />
      <path
        d="M452,548 C440,560 434,584 432,600 L418,624 L430,630 C428,638 432,642 428,648 C432,652 432,656 430,662 C436,676 452,684 474,680"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M440,588 C448,582 458,582 466,586" fill="none" stroke="#111" strokeWidth="3" strokeLinecap="round" />
      <path d="M440,602 C446,597 456,597 464,603" fill="none" stroke="#111" strokeWidth="4" strokeLinecap="round" />
      <path d="M443,603 C447,611 456,611 460,605" fill="#111" />
      <circle cx="453" cy="606" r="1.6" fill="#fff" />
      <path d="M430,650 L438,650" stroke="#111" strokeWidth="2" strokeLinecap="round" />
      <path d="M446,636 L450,628 M452,636 L456,628 M458,636 L462,628" stroke="#111" strokeWidth="1.8" strokeLinecap="round" />

      {/* Long hair */}
      <path
        d="M440,552 C444,498 522,484 562,520 C594,552 590,650 584,830 L498,830 C498,760 494,700 488,672 C498,640 494,604 474,592 C464,576 454,566 440,552 Z"
        fill="#111"
      />
      <path d="M436,566 C440,538 472,526 502,540 C482,548 468,566 462,594 C456,578 446,570 436,566 Z" fill="#111" />
      <path d="M500,528 C522,524 542,534 554,550" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M548,600 C554,640 556,690 552,740" fill="none" stroke="#fff" strokeWidth="1.5" opacity="0.6" />
    </g>
  );
}
