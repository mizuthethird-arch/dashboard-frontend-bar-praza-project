import { useEffect, useRef, useState } from 'react'
import { useSave } from '../dashboard/hours/parts'
import { PasskeyForm } from '../dashboard/security/PasskeyForm'
import { RecoveryCodes } from '../dashboard/security/RecoveryCodes'
import {
  addPasskeyAtSignIn,
  confirmTotpAtSignIn,
  startTotpAtSignIn,
  type Enrolment,
} from '../dashboard/security/security-api'
import { TotpSetup } from '../dashboard/security/TotpSetup'
import { PRIMARY_BUTTON, QUIET_BUTTON, TEXT_ACTION } from './controls'
import { ArrowLeftIcon } from './LoginIcons'
import { canUsePasskeys } from './passkey'

type Stage =
  | { name: 'choice' }
  | { name: 'app'; enrolment: Enrolment }
  | { name: 'passkey' }
  | { name: 'codes'; codes: string[] }

const COPY: Record<Stage['name'], { title: string; text: string }> = {
  choice: {
    title: 'Protege tu cuenta',
    text: 'Tu cuenta necesita un segundo paso para entrar. Elige cómo quieres confirmar que eres tú.',
  },
  app: { title: 'App de autenticación', text: 'Tu móvil te dará un código cada vez que entres.' },
  passkey: {
    title: 'Llave de acceso',
    text: 'Entrarás con la huella, la cara o el PIN de este dispositivo.',
  },
  codes: { title: 'Tu cuenta está protegida', text: 'Solo queda un paso antes de entrar.' },
}

/** An owner without a second factor sets up the app or a passkey, and keeps the recovery codes. */
export function SecondFactorSetup({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [stage, setStage] = useState<Stage>({ name: 'choice' })
  const { saving, status, run } = useSave()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const showChoice = () => setStage({ name: 'choice' })
  const showCodes = (codes: string[]) => setStage({ name: 'codes', codes })

  useEffect(() => headingRef.current?.focus(), [stage.name])

  return (
    <>
      {stage.name !== 'codes' && (
        <button
          type="button"
          onClick={stage.name === 'choice' ? onBack : showChoice}
          className={`${TEXT_ACTION} -ml-2 flex items-center gap-2 self-start`}
        >
          <ArrowLeftIcon />
          Volver
        </button>
      )}
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="[font:var(--text-heading)] outline-none">
          {COPY[stage.name].title}
        </h1>
        <p className="[font:var(--text-body)] text-ink-muted">{COPY[stage.name].text}</p>
      </div>
      {stage.name === 'choice' && (
        <div className="flex flex-col gap-4">
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void run(async () => setStage({ name: 'app', enrolment: await startTotpAtSignIn() }))
            }
            className={PRIMARY_BUTTON}
          >
            App de autenticación
          </button>
          {canUsePasskeys() && (
            <button
              type="button"
              onClick={() => setStage({ name: 'passkey' })}
              className={QUIET_BUTTON}
            >
              Llave de acceso
            </button>
          )}
          {status}
        </div>
      )}
      {stage.name === 'app' && (
        <TotpSetup
          enrolment={stage.enrolment}
          onConfirm={confirmTotpAtSignIn}
          onCodes={showCodes}
        />
      )}
      {stage.name === 'passkey' && (
        <PasskeyForm
          onCreate={async (label) => showCodes(await addPasskeyAtSignIn(label))}
          onCancel={showChoice}
        />
      )}
      {stage.name === 'codes' && <RecoveryCodes codes={stage.codes} onSaved={onDone} />}
    </>
  )
}
