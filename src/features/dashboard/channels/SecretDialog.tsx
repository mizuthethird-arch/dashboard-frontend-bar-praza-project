import { useState } from 'react'
import { CHECK, PRIMARY, SECONDARY } from '../hours/parts'
import { TeamDialog } from '../team/TeamDialog'

/** Shows a secret the only time it can be seen. It closes once the person says they kept it. */
export function SecretDialog({
  title,
  warning,
  secret,
  onDone,
}: {
  title: string
  warning: string
  secret: string
  onDone: () => void
}) {
  const [kept, setKept] = useState(false)
  const [copy, setCopy] = useState('')

  const copySecret = () =>
    navigator.clipboard.writeText(secret).then(
      () => setCopy('Copiado.'),
      () => setCopy('No se pudo copiar. Selecciona el texto y cópialo a mano.'),
    )

  return (
    <TeamDialog label={title} onClose={() => kept && onDone()}>
      <h2 className="[font:var(--text-heading)]">{title}</h2>
      <p className="[font:var(--text-small)]">{warning}</p>
      <code className="border-2 border-ink bg-paper-deep p-3 break-all select-all">{secret}</code>
      <button type="button" onClick={() => void copySecret()} className={SECONDARY}>
        Copiar
      </button>
      <p role="status" className="[font:var(--text-small)]">
        {copy}
      </p>
      <label className={CHECK}>
        <input
          type="checkbox"
          checked={kept}
          onChange={(change) => setKept(change.target.checked)}
        />
        Lo he guardado en un lugar seguro
      </label>
      <button type="button" disabled={!kept} onClick={onDone} className={PRIMARY}>
        Hecho
      </button>
    </TeamDialog>
  )
}
