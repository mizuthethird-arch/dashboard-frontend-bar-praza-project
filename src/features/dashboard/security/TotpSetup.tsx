import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { QrCode } from '../QrCode'
import type { Enrolment } from './security-api'

const CODE = /^\d{6}$/
const NEEDS_CODE = 'Escribe las 6 cifras del código.'

const inFours = (secret: string) => secret.replace(/(.{4})(?=.)/g, '$1 ')

/** Setting the authenticator app up: the QR code, and the first code that turns it on. */
export function TotpSetup({
  enrolment,
  onConfirm,
  onCodes,
}: {
  enrolment: Enrolment
  onConfirm: (code: string) => Promise<string[]>
  onCodes: (codes: string[]) => void
}) {
  const [code, setCode] = useState('')
  const { saving, status, run, refuse } = useSave()
  const copying = useSave()

  const confirm = (event: FormEvent) => {
    event.preventDefault()
    if (!CODE.test(code.trim())) return refuse(NEEDS_CODE)
    void run(async () => onCodes(await onConfirm(code.trim())))
  }

  return (
    <>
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
    </>
  )
}
