type BrandIllustrationProps = {
  className?: string
}

// Simplified version of the "¡HOLA!" illustration from the login design.
// Colors come from the theme tokens, so it follows day and night automatically.
export function BrandIllustration({ className }: BrandIllustrationProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 580 620"
      preserveAspectRatio="xMaxYMax meet"
      className={className}
    >
      <g fill="none" className="stroke-paper-deep" strokeWidth={20}>
        <circle cx={500} cy={640} r={150} />
        <circle cx={500} cy={640} r={220} />
      </g>
      <circle cx={380} cy={360} r={180} className="fill-naranja stroke-ink" strokeWidth={12} />
      <circle cx={305} cy={404} r={8} className="fill-ink" />
      <circle cx={405} cy={400} r={8} className="fill-ink" />
      <path
        d="M330 430 Q355 452 380 430"
        fill="none"
        className="stroke-ink"
        strokeWidth={10}
        strokeLinecap="round"
      />
      <g transform="rotate(-6 360 330)">
        <rect x={290} y={300} width={140} height={60} rx={30} className="fill-ink" />
        <text
          x={360}
          y={342}
          textAnchor="middle"
          fontSize={24}
          className="fill-naranja font-display"
        >
          ¡HOLA!
        </text>
      </g>
    </svg>
  )
}
