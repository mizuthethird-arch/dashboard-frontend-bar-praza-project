import { useState, type FormEvent } from 'react'
import { Block } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { QrCode } from '../QrCode'
import { TeamDialog } from '../team/TeamDialog'
import { RecoveryCodes } from './RecoveryCodes'
import {
  confirmTotp,
  disableTotp,
  renewCodes,
  startTotp,
  type Enrolment,
  type Factor,
  type Protection,
} from './security-api'

const CODE = /^\d{6}$/
const RECOVERY_MIN = 9
const NEEDS_CODE = 'Escribe las 6 cifras del código.'

const inFours = (secret: string) => secret.replace(/(.{4})(?=.)/g, '$1 ')

function Enrol({
  enrolment,
  onCodes,
}: {
  enrolment: Enrolment
  onCodes: (codes: string[]) => void
}) {
  const [code, setCode] = useState('')
  const { saving, status, run, refuse } = useSave()
  const copying = useSave()

  const confirm = (event: FormEvent) => {
    event.preventDefault()
    if (!CODE.test(code.trim())) return refuse(NEEDS_CODE)
    void run(async () => onCodes(await confirmTotp(code.trim())))
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="flex flex-col gap-3">
        <h3 className="[font:var(--text-subheading)]">Paso 1 · Escanea el código</h3>
        <p>Con Google Authenticator, 1Password o similar.</p>
        <QrCode url={enrolment.otpauth_url} label="Código QR para tu app de autenticación" />
        <p className="[font:var(--text-small)]">¿No puedes escanear? Escribe esta clave:</p>
        <code className="[overflow-wrap:anywhere]">{inFours(enrolment.secret)}</code>
        <button
          type="button"
          onClick={() =>
            void copying.run(
              () => navigator.clipboard.writeText(enrolment.secret),
              'Clave copiada.',
            )
          }
          className={`${SECONDARY} self-start`}
        >
          Copiar clave
        </button>
        {copying.status}
      </section>
      <form onSubmit={confirm} noValidate className="flex flex-col gap-3">
        <h3 className="[font:var(--text-subheading)]">Paso 2 · Escribe el código de la app</h3>
        <label className={LABEL}>
          Código de 6 cifras
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className={INPUT}
          />
        </label>
        {status}
        <button type="submit" disabled={saving} className={`${PRIMARY} self-start`}>
          Activar verificación
        </button>
      </form>
    </div>
  )
}

/** Asks for a code of the app, or a recovery code when the phone is lost, before a change. */
function FactorDialog({
  title,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string
  confirmLabel: string
  onConfirm: (factor: Factor) => Promise<void>
  onClose: () => void
}) {
  const [code, setCode] = useState('')
  const { saving, status, run, refuse } = useSave()
  const typed = code.trim()

  const confirm = (event: FormEvent) => {
    event.preventDefault()
    if (CODE.test(typed)) return void run(() => onConfirm({ code: typed }))
    if (typed.length >= RECOVERY_MIN) return void run(() => onConfirm({ recovery_code: typed }))
    refuse('Escribe el código de la app o uno de recuperación.')
  }

  return (
    <TeamDialog label={title} onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">{title}</h2>
      <form onSubmit={confirm} noValidate className="flex flex-col gap-4">
        <label className={LABEL}>
          Código de la app o de recuperación
          <input
            autoComplete="one-time-code"
            maxLength={11}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className={INPUT}
          />
        </label>
        {status}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}

/** The authenticator app: turning it on in three steps, new recovery codes, and turning it off. */
export function TotpCard({
  protection,
  onChanged,
}: {
  protection: Protection
  onChanged: () => void
}) {
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [dialog, setDialog] = useState<'renew' | 'disable' | null>(null)
  const { saving, status, run } = useSave()
  const left = protection.recovery_codes_left

  const showCodes = (next: string[]) => {
    setEnrolment(null)
    setDialog(null)
    setCodes(next)
  }
  const finish = () => {
    setCodes(null)
    onChanged()
  }

  return (
    <Block
      id="totp"
      title="App de autenticación"
      action={<span>{protection.totp_enabled || codes ? 'Activada' : 'Sin activar'}</span>}
    >
      {codes ? (
        <RecoveryCodes codes={codes} onSaved={finish} />
      ) : enrolment ? (
        <Enrol enrolment={enrolment} onCodes={showCodes} />
      ) : protection.totp_enabled ? (
        <>
          <p>Te pedimos un código de la app al entrar con contraseña.</p>
          <p className={left <= 2 ? 'text-vino' : ''}>
            {left === 1
              ? 'Te queda 1 código de recuperación.'
              : `Te quedan ${left} códigos de recuperación.`}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => setDialog('renew')} className={SECONDARY}>
              Generar códigos nuevos
            </button>
            <button type="button" onClick={() => setDialog('disable')} className={SECONDARY}>
              Desactivar
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Pide un segundo código al entrar con contraseña. Así nadie entra solo con saber la
            contraseña.
          </p>
          {status}
          <button
            type="button"
            disabled={saving}
            onClick={() => void run(async () => setEnrolment(await startTotp()))}
            className={`${PRIMARY} self-start`}
          >
            Activar verificación en dos pasos
          </button>
        </>
      )}
      {dialog === 'renew' && (
        <FactorDialog
          title="Generar códigos nuevos"
          confirmLabel="Generar códigos"
          onConfirm={async (factor) => showCodes(await renewCodes(factor))}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'disable' && (
        <FactorDialog
          title="Desactivar la verificación"
          confirmLabel="Desactivar"
          onConfirm={async (factor) => {
            await disableTotp(factor)
            setDialog(null)
            onChanged()
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </Block>
  )
}
