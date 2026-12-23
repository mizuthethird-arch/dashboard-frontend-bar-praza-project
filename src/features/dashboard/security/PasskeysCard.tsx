import { useState, type FormEvent } from 'react'
import { canUsePasskeys } from '../../auth/passkey'
import { whenText } from '../bar/audit-format'
import { Block } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { CELL, Table } from '../Table'
import { TeamDialog } from '../team/TeamDialog'
import { addPasskey, removePasskey, type Passkey } from './security-api'

function AddDialog({ onAdded, onClose }: { onAdded: () => void; onClose: () => void }) {
  const [label, setLabel] = useState('')
  const { saving, status, run, refuse } = useSave()
  const add = (event: FormEvent) => {
    event.preventDefault()
    if (!label.trim()) return refuse('Escribe un nombre para reconocer la llave.')
    void run(async () => {
      await addPasskey(label.trim())
      onAdded()
    })
  }
  return (
    <TeamDialog label="Añadir llave de acceso" onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">Añadir llave de acceso</h2>
      <p>
        La próxima vez entrarás sin contraseña en este dispositivo. Tu huella no sale nunca del
        móvil.
      </p>
      <form onSubmit={add} noValidate className="flex flex-col gap-4">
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
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Crear llave
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}

/** The passkeys of the account: adding one from this device, and removing one that is lost. */
export function PasskeysCard({
  passkeys,
  onChanged,
}: {
  passkeys: Passkey[]
  onChanged: () => void
}) {
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<Passkey | null>(null)
  const { saving, status, run } = useSave()

  const remove = (passkey: Passkey) =>
    run(async () => {
      await removePasskey(passkey.id)
      setRemoving(null)
      onChanged()
    })

  return (
    <Block id="passkeys" title="Llaves de acceso">
      <p>Entra con la huella, la cara o el PIN de tu dispositivo, sin contraseña.</p>
      {passkeys.length === 0 ? (
        <p>Todavía no tienes llaves de acceso.</p>
      ) : (
        <Table label="Llaves de acceso" headings={['Llave', 'Creada', 'Último uso', '']}>
          {passkeys.map((passkey) => (
            <tr key={passkey.id}>
              <td className={`${CELL} font-bold`}>{passkey.label}</td>
              <td className={CELL}>{whenText(passkey.created_at)}</td>
              <td className={CELL}>
                {passkey.last_used_at ? whenText(passkey.last_used_at) : 'Sin usar'}
              </td>
              <td className={`${CELL} text-right`}>
                <button
                  type="button"
                  aria-label={`Quitar ${passkey.label}`}
                  onClick={() => setRemoving(passkey)}
                  className="min-h-11 border-2 border-ink px-3"
                >
                  Quitar
                </button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {canUsePasskeys() ? (
        <button type="button" onClick={() => setAdding(true)} className={`${PRIMARY} self-start`}>
          Añadir llave de acceso
        </button>
      ) : (
        <p>Este navegador no puede guardar llaves de acceso.</p>
      )}
      {adding && (
        <AddDialog
          onAdded={() => {
            setAdding(false)
            onChanged()
          }}
          onClose={() => setAdding(false)}
        />
      )}
      {removing && (
        <TeamDialog
          label={`¿Quitar la llave «${removing.label}»?`}
          onClose={() => setRemoving(null)}
        >
          <h2 className="[font:var(--text-heading)]">{`¿Quitar la llave «${removing.label}»?`}</h2>
          <p>Ese dispositivo ya no podrá entrar sin contraseña.</p>
          {status}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={() => setRemoving(null)} className={SECONDARY}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void remove(removing)}
              className={PRIMARY}
            >
              Quitar llave
            </button>
          </div>
        </TeamDialog>
      )}
    </Block>
  )
}
