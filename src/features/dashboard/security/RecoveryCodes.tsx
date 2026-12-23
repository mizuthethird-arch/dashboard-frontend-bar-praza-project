import { useState } from 'react'
import { CHECK, PRIMARY, SECONDARY, useSave } from '../hours/parts'

/** The recovery codes, shown once. The person says they saved them before going on. */
export function RecoveryCodes({ codes, onSaved }: { codes: string[]; onSaved: () => void }) {
  const [kept, setKept] = useState(false)
  const { status, run } = useSave()
  const text = codes.join('\n')

  return (
    <div className="flex flex-col gap-4">
      <h3 className="[font:var(--text-subheading)]">Guarda tus códigos de recuperación</h3>
      <p>Cada uno sirve una vez si pierdes el móvil. Solo los verás ahora.</p>
      <ul className="grid grid-cols-2 gap-2 sm:max-w-md">
        {codes.map((code) => (
          <li key={code} className="border-2 border-ink bg-paper p-2 text-center font-mono">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}
          download="bar-praza-codigos.txt"
          className={SECONDARY}
        >
          Descargar .txt
        </a>
        <button
          type="button"
          onClick={() => void run(() => navigator.clipboard.writeText(text), 'Códigos copiados.')}
          className={SECONDARY}
        >
          Copiar
        </button>
      </div>
      {status}
      <label className={CHECK}>
        <input
          type="checkbox"
          checked={kept}
          onChange={(event) => setKept(event.target.checked)}
          className="size-6"
        />
        Los he guardado en un lugar seguro
      </label>
      <button type="button" disabled={!kept} onClick={onSaved} className={`${PRIMARY} self-start`}>
        Terminar
      </button>
    </div>
  )
}
