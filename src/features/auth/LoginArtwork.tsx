import type { ReactNode } from 'react'

// The login artwork: six figures, one per layer, so moving one never moves the
// others. The drawing is inline instead of imported as an image because it owns a
// palette that follows the theme (see the artwork tokens in tokens.css): the ink
// lines become cream and gold on the dark paper, the arcs sink into it, and the
// badge inverts. An <img> could not be recoloured by the theme.
//
// Every figure shares the artwork's own frame, so they line up exactly as they do
// on the reference sheet: a 500x600 design scaled up to the 918.4109 x 900.4559
// rectangle the layout reserves for it.
const ARTWORK_WIDTH = 918.4109
const ARTWORK_HEIGHT = 900.4559
const ARTWORK_VIEW_BOX = `129.639 0 ${ARTWORK_WIDTH} ${ARTWORK_HEIGHT}`
const ARTWORK_TRANSFORM = 'matrix(1.50076 0 0 1.50076 129.639 0)'
const CLIP_ID = 'login-artwork-cut'

// The figure fills the artwork column from its height and may be clipped on the
// right, exactly like the sheet it was drawn on.
const FIGURE_CLASS =
  'absolute top-1/2 left-0 h-[max(100cqh,calc(100cqw*0.98045))] w-auto max-w-none -translate-y-1/2'

interface FigureProps {
  /** Figure name, used by the layout tests to find each layer. */
  name: string
  children: ReactNode
}

/** One decorative layer of the artwork, in the artwork's shared frame. */
function Figure({ name, children }: FigureProps) {
  return (
    <svg
      data-figure={name}
      aria-hidden="true"
      focusable="false"
      viewBox={ARTWORK_VIEW_BOX}
      width={ARTWORK_WIDTH}
      height={ARTWORK_HEIGHT}
      className={FIGURE_CLASS}
    >
      <g transform={ARTWORK_TRANSFORM}>{children}</g>
    </svg>
  )
}

/** The two arcs behind every figure: they recede into the dark paper. */
function Arcs() {
  return (
    <Figure name="arcs">
      <g fill="none" strokeWidth={20} className="stroke-art-arc" data-part="arcs">
        <circle cx={500} cy={640} r={150} />
        <circle cx={500} cy={640} r={220} />
      </g>
    </Figure>
  )
}

/** The thin sway line. It is gold in the dark theme. */
function Squiggle() {
  return (
    <Figure name="squiggle">
      <path
        data-part="squiggle"
        d="M400,190 C360,230 430,250 410,280 C392,306 360,286 380,268 C400,250 440,300 420,330"
        fill="none"
        strokeWidth={4}
        strokeLinecap="round"
        className="stroke-art-squiggle"
      />
    </Figure>
  )
}

/** The bartender: the big cream counter, the orange sun and the pint. */
function Bartender() {
  return (
    <Figure name="bartender">
      <defs>
        <clipPath id={CLIP_ID}>
          <rect x={0} y={0} width={476} height={800} />
        </clipPath>
      </defs>
      <g
        transform="matrix(-0.95, 0, 0, 0.95, 452.2, -83.7)"
        fill="none"
        strokeWidth={12}
        strokeLinejoin="round"
        strokeLinecap="round"
        className="stroke-art-ink"
      >
        <g clipPath={`url(#${CLIP_ID})`}>
          <path d="M330,640 V585 H420 V640" className="fill-art-cream" />
          <path d="M300,720 V665 Q300,632 336,632 H476 V720" className="fill-art-cream" />
          <path
            d="M378,650 L344,630 L344,670 Z M378,650 L412,630 L412,670 Z"
            fill="none"
            strokeWidth={10}
            className="stroke-art-ink"
          />
          <circle cx={378} cy={650} r={9} className="fill-art-ink" />
          <circle cx={380} cy={360} r={180} className="fill-art-orange" />
          <g fill="none" strokeWidth={10}>
            <path d="M230,360 A150,150 0 0 1 530,360" />
            <path d="M260,360 A120,120 0 0 1 500,360" />
            <path d="M290,360 A90,90 0 0 1 470,360" />
          </g>
          <circle cx={240} cy={445} r={26} className="fill-art-cream" />
          <path
            d="M240,345 Q330,336 476,306 V600 H310 Q240,600 240,530 Z"
            className="fill-art-cream"
          />
          <g fill="none" strokeWidth={10}>
            <path d="M283,378 L325,372" />
            <path d="M385,366 Q405,354 427,362" />
            <path d="M355,398 V462 H378" />
            <path d="M335,526 Q355,538 375,526" />
          </g>
          <circle cx={305} cy={404} r={8} className="fill-art-ink" />
          <circle cx={405} cy={400} r={8} className="fill-art-ink" />
          <circle cx={296} cy={460} r={18} stroke="none" className="fill-art-orange" />
          <path
            d="M282,500 C292,470 345,470 355,488 C365,470 418,470 428,500 C432,488 444,486 446,496 C440,512 420,512 405,502 C390,496 370,498 355,506 C340,498 320,496 305,502 C290,512 270,512 264,496 C266,486 278,488 282,500 Z"
            strokeWidth={10}
            className="fill-art-orange"
          />
          <path d="M217,540 H293 Q293,611 255,621 Q217,611 217,540 Z" className="fill-art-cream" />
          <path
            d="M223,573 H287 Q281,607 255,613 Q229,607 223,573 Z"
            stroke="none"
            className="fill-art-orange"
          />
          <path d="M255,621 V645" fill="none" />
          <path d="M217,720 V687 H265 V720" className="fill-art-cream" />
          <rect x={205} y={635} width={72} height={24} rx={12} className="fill-art-cream" />
          <rect x={205} y={661} width={72} height={24} rx={12} className="fill-art-cream" />
        </g>
      </g>
    </Figure>
  )
}

/** The olive branch, the only figure drawn straight on the paper. */
function Olive() {
  return (
    <Figure name="olive">
      <g
        data-part="outline"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-art-outline"
      >
        <path d="M372,60 L470,176" strokeWidth={8} />
        <ellipse cx={420} cy={118} rx={44} ry={38} strokeWidth={8} className="fill-art-olive" />
        <circle cx={452} cy={100} r={9} stroke="none" className="fill-art-vino" />
        <circle cx={408} cy={116} r={5} stroke="none" className="fill-art-cream" />
        <circle cx={432} cy={116} r={5} stroke="none" className="fill-art-cream" />
        <path d="M408,130 Q420,140 432,130" strokeWidth={4} className="stroke-art-cream" />
      </g>
    </Figure>
  )
}

/** The little shop: the awning, the sign and the olives on the counter. */
function Pigeon() {
  return (
    <Figure name="pigeon">
      <g
        transform="matrix(0.5, 0, 0, 0.5, 320, 315)"
        fill="none"
        strokeWidth={12}
        strokeLinejoin="round"
        strokeLinecap="round"
        className="stroke-art-ink"
      >
        <path
          data-part="awning"
          d="M236,728 V560 Q236,450 360,450 H560 V728 Z"
          className="fill-art-awning"
        />
        <g fill="none" strokeWidth={10}>
          <path d="M250,590 Q360,540 470,580" />
          <path d="M248,640 Q360,590 470,630" />
        </g>
        <circle cx={360} cy={330} r={130} className="fill-art-cream" />
        <path
          data-part="banner"
          d="M245,240 Q350,150 476,212 V246 Q350,212 245,240 Z"
          className="fill-art-banner"
        />
        <path d="M342,184 L346,160" fill="none" strokeWidth={10} />
        <circle cx={318} cy={312} r={24} className="fill-art-orange" />
        <circle cx={318} cy={312} r={8} stroke="none" className="fill-art-ink" />
        <circle cx={300} cy={382} r={18} stroke="none" className="fill-art-orange" />
        <path d="M142,312 L194,392" fill="none" strokeWidth={8} />
        <path d="M236,322 L176,345 L236,368 Z" className="fill-art-cream" />
        <circle cx={166} cy={352} r={20} className="fill-art-olive" />
        <circle cx={160} cy={347} r={6} stroke="none" className="fill-art-vino" />
      </g>
    </Figure>
  )
}

/** The ¡HOLA! badge: an ink plate in day, an orange plate at night. */
function Hola() {
  return (
    <Figure name="hola">
      <g transform="rotate(-6 360 330)" fill="none">
        <rect
          data-part="badge"
          x={290}
          y={300}
          width={140}
          height={60}
          rx={30}
          stroke="none"
          className="fill-art-badge"
        />
        <path d="M300,348 L266,374 L318,356 Z" stroke="none" className="fill-art-badge" />
        <text
          data-part="badge-label"
          x={360}
          y={342}
          textAnchor="middle"
          fontSize={24}
          stroke="none"
          className="font-display fill-art-badge-label"
        >
          ¡HOLA!
        </text>
      </g>
    </Figure>
  )
}

/** The artwork stack, back to front. Decorative: the page copy carries the meaning. */
export function LoginArtwork() {
  return (
    <>
      <Arcs />
      <Squiggle />
      <Bartender />
      <Olive />
      <Pigeon />
      <Hola />
    </>
  )
}
