import { useEffect, useState } from 'react'
import arcsUrl from '../../assets/login/arcs.svg'
import bartenderUrl from '../../assets/login/bartender.svg'
import holaUrl from '../../assets/login/hola.svg'
import oliveUrl from '../../assets/login/olive.svg'
import pigeonUrl from '../../assets/login/pigeon.svg'
import squiggleUrl from '../../assets/login/squiggle.svg'

const WORDMARK_LETTERS = 'PRAZA'.split('')

// Each figure is its own SVG and its own layer, so moving one leaves the others
// where they are. Listed back to front.
const ARTWORK_LAYERS = [
  { name: 'arcs', src: arcsUrl },
  { name: 'squiggle', src: squiggleUrl },
  { name: 'bartender', src: bartenderUrl },
  { name: 'olive', src: oliveUrl },
  { name: 'pigeon', src: pigeonUrl },
  { name: 'hola', src: holaUrl },
]

// Every layer is as tall as the artwork fits in the view: the shorter of the
// view's height and its width scaled to the artwork's shape (0.98045 is the
// artwork's height over its width). Each layer's width follows from its own
// SVG, so the layers share one scale and one origin, and an SVG may be wider
// than the artwork (the arcs are).
const ARTWORK_HEIGHT = 'min(100cqh, calc(100cqw * 0.98045))'

const CONTROL =
  'flex min-h-[var(--control-min-height)] w-full items-center justify-center gap-3 px-6 py-3 [font:var(--text-price)]'

const PRIMARY_BUTTON = `${CONTROL} cursor-pointer border-[length:var(--line-hair)] border-ink bg-naranja text-ink shadow-block transition-transform active:translate-[4px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink`

const SECONDARY_BUTTON = `${CONTROL} cursor-not-allowed border-[length:var(--line-hair)] border-dashed border-ink-muted bg-paper text-ink-muted`

function BrandBand() {
  return (
    <div
      role="img"
      aria-label="Bar Praza"
      className="flex items-center justify-between bg-band px-4 py-4 md:w-[130px] md:shrink-0 md:flex-col md:justify-center md:gap-[2.24vh] md:px-0 md:py-6"
    >
      <div
        aria-hidden="true"
        className="flex text-naranja [font:var(--text-display-m)] md:flex-col md:gap-[var(--wordmark-gap)] md:text-[length:var(--wordmark-letter-size)] md:leading-none"
      >
        {WORDMARK_LETTERS.map((letter, index) => (
          <span key={index}>{letter}</span>
        ))}
      </div>
      <span
        aria-hidden="true"
        className="tracking-[var(--wordmark-tracking)] text-on-band [font:var(--text-band-label)] md:text-[length:var(--wordmark-label-size)] md:leading-none"
      >
        BAR
      </span>
    </div>
  )
}

function MailIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="14" />
      <path d="M3 6 L12 13 L21 6" />
    </svg>
  )
}

function PinIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="5" y="11" width="14" height="10" />
      <path d="M8 11 V8 A4 4 0 0 1 16 8 V11" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
      <circle cx="17.5" cy="6.5" r="1.6" stroke="none" className="fill-naranja" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

function ThemeToggle() {
  const [isNight, setIsNight] = useState(false)

  // Day is the default. Night is the data-theme value the tokens are written for.
  useEffect(() => {
    if (isNight) {
      document.documentElement.dataset.theme = 'night'
    } else {
      delete document.documentElement.dataset.theme
    }
  }, [isNight])

  return (
    <button
      type="button"
      aria-label={isNight ? 'Activar modo día' : 'Activar modo noche'}
      onClick={() => setIsNight((value) => !value)}
      className="flex size-12 cursor-pointer items-center justify-center self-end border-[length:var(--line-hair)] border-ink bg-paper text-ink shadow-block focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
    >
      {isNight ? <SunIcon /> : <MoonIcon />}
    </button>
  )
}

export function LoginPage() {
  return (
    <main className="flex min-h-dvh flex-col bg-paper font-body text-ink md:h-dvh md:flex-row">
      {/* The left view takes the rest of the width and clips its artwork, so nothing
          spills into the form column. */}
      <section className="flex flex-col overflow-hidden md:h-full md:min-w-0 md:flex-none md:flex-row">
        <BrandBand />
        {/* The artwork column keeps the artwork's own frame (918.4109 x 900.4559),
            so the figures always fill it at their natural scale instead of leaving
            a gap on the right when the viewport is wider than the design. */}
        <div className="relative min-h-[320px] flex-1 overflow-hidden [container-type:size] md:aspect-[918.4109/900.4559] md:h-full md:min-h-0 md:min-w-0 md:flex-none">
          {ARTWORK_LAYERS.map(({ name, src }) => (
            <img
              key={name}
              src={src}
              alt=""
              data-figure={name}
              className="absolute bottom-0 left-0 w-auto max-w-none"
              style={{ height: ARTWORK_HEIGHT }}
            />
          ))}
        </div>
      </section>

      <section className="flex flex-1 flex-col justify-center gap-8 bg-paper-deep px-4 py-8 md:flex-1 md:px-4 md:py-10">
        <div className="mx-auto flex w-full max-w-[var(--form-max-width)] flex-col gap-6">
          <ThemeToggle />
          <div className="flex flex-col gap-2">
            <h1 className="[font:var(--text-heading)]">Acceso del equipo</h1>
            <p className="[font:var(--text-body)] text-ink-muted">
              Solo para el personal de Bar Praza. Inicia sesión con tu cuenta del equipo.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            <button type="button" className={PRIMARY_BUTTON}>
              <MailIcon />
              Continuar con correo
            </button>

            <div className="flex flex-col gap-2">
              <button type="button" disabled className={SECONDARY_BUTTON}>
                <PinIcon />
                Continuar con PIN
              </button>
              <p className="[font:var(--text-small)] text-ink-muted">
                El PIN se activa en los dispositivos en los que ya has iniciado sesión con tu
                correo.
              </p>
            </div>
          </div>
        </div>

        <p className="[font:var(--text-caption)] text-center text-ink-muted">
          Uso interno. Si no tienes acceso, pide ayuda a tu responsable.
        </p>
      </section>
    </main>
  )
}
