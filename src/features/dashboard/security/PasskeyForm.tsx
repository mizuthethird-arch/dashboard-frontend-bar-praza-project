import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'

/** Names a new passkey and creates it on this device. */
export function PasskeyForm({
  onCreate,
  onCancel,
}: {
  onCreate: (label: string) => Promise<void>
  onCancel: () => void
}) {
  const [label, setLabel] = useState('')
  const { saving, status, run, refuse } = useSave()
  const create = (event: FormEvent) => {
    event.preventDefault()
    if (!label.trim()) return refuse('Escribe un nombre para reconocer la llave.')
    void run(() => onCreate(label.trim()))
  }
  return (
    <form onSubmit={create} noValidate className="flex flex-col gap-4">
      <label className={LABEL}>
        Nombre de la llave
        <input
          value={label}
          maxLength={60}
          placeholder="Mi móvil"
          onChange={(event) => setLabel(event.target.value)}
          className={INPUT}
        />
      </label>
      {saving && <p role="status">Sigue las instrucciones de tu navegador…</p>}
      {status}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={saving} className={PRIMARY}>
          Crear llave
        </button>
      </div>
    </form>
  )
}
