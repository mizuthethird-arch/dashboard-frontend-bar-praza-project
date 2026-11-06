import { BrandIllustration } from './BrandIllustration'

const WORDMARK_LETTERS = 'PRAZA'.split('')

const CONTROL =
  'flex min-h-[var(--control-min-height)] w-full items-center justify-center gap-3 px-6 py-3 [font:var(--text-price)]'

const PRIMARY_BUTTON = `${CONTROL} cursor-pointer border-[length:var(--line-hair)] border-ink bg-naranja text-ink shadow-block transition-transform active:translate-[4px] active:shadow-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink`

const SECONDARY_BUTTON = `${CONTROL} cursor-not-allowed border-[length:var(--line-hair)] border-dashed border-ink-muted bg-paper text-ink-muted`

function WordMark() {
  return (
    <div
      role="img"
      aria-label="Bar Praza"
      className="flex items-end gap-2 md:flex-col md:items-start md:gap-0"
    >
      <div
        aria-hidden="true"
        className="flex font-display text-[40px] leading-none text-naranja md:flex-col md:text-[100px] md:leading-[100px]"
      >
        {WORDMARK_LETTERS.map((letter, index) => (
          <span key={index}>{letter}</span>
        ))}
      </div>
      <span
        aria-hidden="true"
        className="mb-1 bg-band px-1.5 font-display text-[20px] leading-6 tracking-[6px] text-on-band md:mt-5 md:mb-0 md:self-start md:text-[24px]"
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

export function LoginPage() {
  return (
    <main className="flex min-h-dvh flex-col bg-paper font-body text-ink md:flex-row">
      <section className="flex flex-col gap-6 px-4 pt-6 md:h-dvh md:flex-[999_1_560px] md:flex-row md:justify-between md:gap-0 md:overflow-hidden md:p-6">
        <WordMark />
        <BrandIllustration className="h-auto w-full max-w-[500px] self-end md:h-full md:w-auto" />
      </section>

      <section className="flex flex-1 flex-col justify-center gap-8 bg-paper-deep px-4 py-8 md:flex-[1_1_360px] md:px-6 md:py-10">
        <div className="mx-auto flex w-full max-w-[var(--form-max-width)] flex-col gap-6">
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
