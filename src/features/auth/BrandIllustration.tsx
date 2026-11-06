type BrandIllustrationProps = {
  className?: string
}

// Illustration from the login design. Coordinates use the reference artboard
// (1276 x 1250 for the illustration area, starting at x 180), so the artwork can
// be checked against the design directly. Colors come from the theme tokens, so
// day and night both apply.
export function BrandIllustration({ className }: BrandIllustrationProps) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="180 0 1276 1250"
      preserveAspectRatio="xMidYMax slice"
      className={className}
    >
      <defs>
        <clipPath id="brand-rainbow-clip">
          <rect x={180} y={0} width={1276} height={540} />
        </clipPath>
      </defs>

      {/* Rings in the bottom right corner */}
      <g fill="none" className="stroke-paper-deep" strokeWidth={34}>
        <circle cx={1110} cy={1250} r={330} />
        <circle cx={1110} cy={1250} r={430} />
      </g>

      {/* Rainbow behind the head */}
      <g strokeWidth={16} className="stroke-ink" clipPath="url(#brand-rainbow-clip)">
        <circle cx={370} cy={540} r={365} className="fill-naranja" />
        <circle cx={370} cy={540} r={300} className="fill-paper" />
        <circle cx={370} cy={540} r={245} className="fill-naranja" />
        <circle cx={370} cy={540} r={180} className="fill-paper" />
      </g>

      {/* Ear */}
      <path
        d="M655 640 Q720 660 712 705 Q705 750 655 765"
        fill="none"
        className="stroke-ink"
        strokeWidth={14}
        strokeLinecap="round"
      />

      {/* Head */}
      <path
        d="M190 440 L655 515 V1000 H190 Z"
        className="fill-paper stroke-ink"
        strokeWidth={14}
        strokeLinejoin="round"
      />
      <g fill="none" className="stroke-ink" strokeWidth={14} strokeLinecap="round">
        <path d="M275 540 Q310 525 365 548" />
        <path d="M470 560 L565 575" />
        <path d="M415 610 V740 H370" />
        <path d="M380 868 Q420 880 460 862" />
      </g>
      <circle cx={320} cy={617} r={28} className="fill-ink" />
      <circle cx={518} cy={625} r={28} className="fill-ink" />
      <circle cx={536} cy={735} r={36} className="fill-naranja" />
      <path
        d="M240 800 Q270 760 345 790 Q380 800 420 785 Q460 800 495 790 Q570 760 598 800 Q580 840 540 835 Q500 820 460 835 Q420 845 380 835 Q330 820 285 840 Q250 845 240 800 Z"
        className="fill-naranja stroke-ink"
        strokeWidth={14}
        strokeLinejoin="round"
      />

      {/* Stand and pipes under the head */}
      <g fill="none" className="stroke-ink" strokeWidth={14} strokeLinecap="round">
        <path d="M290 1000 V1072" />
        <path d="M470 1000 V1072" />
        <path d="M180 1080 H455 Q520 1080 530 1150 V1250" />
        <path d="M615 1040 V1072" />
      </g>

      {/* Cocktail glass */}
      <path
        d="M535 885 H700 V900 Q695 985 615 1040 Q535 985 535 900 Z"
        className="fill-paper stroke-ink"
        strokeWidth={14}
        strokeLinejoin="round"
      />
      <path d="M555 960 H680 Q670 1010 615 1036 Q560 1010 555 960 Z" className="fill-naranja" />
      <rect
        x={565}
        y={1072}
        width={160}
        height={52}
        rx={26}
        className="fill-paper stroke-ink"
        strokeWidth={14}
      />
      <rect
        x={565}
        y={1140}
        width={160}
        height={52}
        rx={26}
        className="fill-paper stroke-ink"
        strokeWidth={14}
      />

      {/* Bow tie */}
      <path
        d="M300 1072 L372 1110 L300 1148 Z"
        className="fill-naranja stroke-ink"
        strokeWidth={12}
        strokeLinejoin="round"
      />
      <path
        d="M444 1072 L372 1110 L444 1148 Z"
        className="fill-naranja stroke-ink"
        strokeWidth={12}
        strokeLinejoin="round"
      />
      <circle cx={372} cy={1110} r={18} className="fill-ink" />

      {/* Olive on a pick */}
      <path
        d="M955 122 L1005 182 M1108 318 L1160 372"
        fill="none"
        className="stroke-ink"
        strokeWidth={14}
        strokeLinecap="round"
      />
      <ellipse
        cx={1055}
        cy={245}
        rx={95}
        ry={85}
        className="fill-olive stroke-ink"
        strokeWidth={14}
      />
      <circle cx={1120} cy={208} r={20} className="fill-vino" />
      <circle cx={1030} cy={242} r={12} className="fill-paper" />
      <circle cx={1080} cy={242} r={12} className="fill-paper" />
      <path
        d="M1028 272 Q1055 292 1082 272"
        fill="none"
        className="stroke-paper"
        strokeWidth={8}
        strokeLinecap="round"
      />

      {/* Wire from the pick to the speech bubble */}
      <path
        d="M1012 395 C985 430 985 470 1005 500 C1025 530 1050 545 1040 585 C1032 615 985 615 962 590 C945 570 960 545 985 548 C1015 552 1035 575 1050 610 C1058 630 1065 655 1066 690"
        fill="none"
        className="stroke-ink"
        strokeWidth={14}
        strokeLinecap="round"
      />

      {/* Speech bubble */}
      <path d="M748 800 L840 745 L880 755 Z" className="fill-ink" strokeLinejoin="round" />
      <g transform="rotate(-6 930 690)">
        <rect x={785} y={620} width={290} height={140} rx={70} className="fill-ink" />
        <text
          x={930}
          y={712}
          textAnchor="middle"
          fontSize={58}
          className="fill-naranja font-display"
        >
          ¡HOLA!
        </text>
      </g>

      {/* Bartender */}
      <path
        d="M925 1250 V1180 Q925 1130 980 1125 H1262 V1250 Z"
        className="fill-naranja-text stroke-ink"
        strokeWidth={14}
        strokeLinejoin="round"
      />
      <circle cx={1055} cy={1000} r={140} className="fill-paper stroke-ink" strokeWidth={16} />
      <path
        d="M930 905 Q990 835 1095 848 Q1180 862 1182 912 Q1100 880 930 910 Z"
        className="fill-ink"
      />
      <path d="M1038 845 L1040 818" className="stroke-ink" strokeWidth={12} strokeLinecap="round" />
      <circle cx={1012} cy={985} r={30} className="fill-naranja stroke-ink" strokeWidth={12} />
      <circle cx={1012} cy={985} r={12} className="fill-ink" />
      <circle cx={992} cy={1055} r={20} className="fill-naranja" />

      {/* Olive held by the bartender */}
      <path d="M826 980 L880 1062" className="stroke-ink" strokeWidth={10} strokeLinecap="round" />
      <path
        d="M880 1005 L930 990 L930 1045 L880 1030"
        fill="none"
        className="stroke-ink"
        strokeWidth={12}
        strokeLinejoin="round"
      />
      <circle cx={852} cy={1022} r={26} className="fill-olive stroke-ink" strokeWidth={12} />
    </svg>
  )
}
