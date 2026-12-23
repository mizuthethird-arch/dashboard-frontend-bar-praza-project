import { useState, type FormEvent } from 'react'
import { API_KEYS_ROUTE } from '../../auth/routes'
import { whenText } from '../bar/audit-format'
import { Card, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { SectionPage } from '../sections/SectionPage'
import { SettingsSubnav } from '../SettingsSubnav'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { TeamDialog } from '../team/TeamDialog'
import { createApiKey, loadApiKeys, revokeApiKey, type ApiKey } from './channels-api'
import { SecretDialog } from './SecretDialog'

function NewKey({
  onCreated,
  onClose,
}: {
  onCreated: (created: { api_key: ApiKey; secret: string }) => void
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [days, setDays] = useState('90')
  const { saving, status, run, refuse } = useSave()

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim() === '') return refuse('Escribe un nombre para la clave.')
    void run(async () =>
      onCreated(
        await createApiKey({
          name: name.trim(),
          scopes: ['orders.read'],
          expires_in_days: days === '' ? null : Number(days),
        }),
      ),
    )
  }

  return (
    <TeamDialog label="Crear clave API" onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <h2 className="[font:var(--text-heading)]">Crear clave API</h2>
        <label className={LABEL}>
          Nombre
          <input
            value={name}
            maxLength={60}
            onChange={(change) => setName(change.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Caduca
          <select
            value={days}
            onChange={(change) => setDays(change.target.value)}
            className={INPUT}
          >
            <option value="30">En 30 días</option>
            <option value="90">En 90 días</option>
            <option value="365">En 1 año</option>
            <option value="">Nunca</option>
          </select>
        </label>
        <p className="[font:var(--text-small)]">Permiso: leer pedidos (orders.read).</p>
        {status}
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Crear clave
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}

function RevokeKey({
  apiKey,
  onRevoked,
  onClose,
}: {
  apiKey: ApiKey
  onRevoked: (apiKey: ApiKey) => void
  onClose: () => void
}) {
  const { saving, status, run } = useSave()
  const revoke = () =>
    void run(async () => {
      await revokeApiKey(apiKey.id)
      onRevoked({ ...apiKey, revoked_at: new Date().toISOString() })
    })
  const title = `¿Revocar «${apiKey.name}»?`
  return (
    <TeamDialog label={title} onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">{title}</h2>
      <p>Las peticiones con esta clave recibirán 401 al momento. No se puede deshacer.</p>
      {status}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cancelar
        </button>
        <button type="button" disabled={saving} onClick={revoke} className={PRIMARY}>
          Revocar clave
        </button>
      </div>
    </TeamDialog>
  )
}

function statusOf({ revoked_at: revoked, expires_at: expires }: ApiKey): string {
  if (revoked) return 'Revocada'
  if (expires && new Date(expires) < new Date()) return 'Caducada'
  return expires ? `Activa hasta ${whenText(expires)}` : 'Activa'
}

function Keys({ initial }: { initial: ApiKey[] }) {
  const [keys, setKeys] = useState(initial)
  const [adding, setAdding] = useState(false)
  const [secret, setSecret] = useState('')
  const [revoking, setRevoking] = useState<ApiKey | null>(null)

  return (
    <>
      <p className="[font:var(--text-small)]">
        Las claves dan acceso a <code>GET /public/orders</code>. El secreto solo se muestra una vez;
        guardamos solo su hash.
      </p>
      <div>
        <button type="button" onClick={() => setAdding(true)} className={PRIMARY}>
          Crear clave API
        </button>
      </div>
      {keys.length === 0 ? (
        <p>Sin claves API. Crea una para que tu gestoría o una integración lea los pedidos.</p>
      ) : (
        <DataTable headings={['Nombre', 'Prefijo', 'Creada', 'Último uso', 'Estado', 'Acciones']}>
          {keys.map((key) => (
            <tr key={key.id}>
              <td className={`${CELL} font-bold`}>{key.name}</td>
              <td className={CELL}>{key.prefix}…</td>
              <td className={CELL}>{whenText(key.created_at)}</td>
              <td className={CELL}>{key.last_used_at ? whenText(key.last_used_at) : '—'}</td>
              <td className={CELL}>{statusOf(key)}</td>
              <td className={CELL}>
                {!key.revoked_at && (
                  <button
                    type="button"
                    aria-label={`Revocar ${key.name}`}
                    onClick={() => setRevoking(key)}
                    className={SECONDARY}
                  >
                    Revocar
                  </button>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {adding && (
        <NewKey
          onClose={() => setAdding(false)}
          onCreated={(created) => {
            setAdding(false)
            setKeys([created.api_key, ...keys])
            setSecret(created.secret)
          }}
        />
      )}
      {secret && (
        <SecretDialog
          title="Copia la clave ahora"
          warning="Es la única vez que verás este secreto. Si lo pierdes, revoca la clave y crea otra."
          secret={secret}
          onDone={() => setSecret('')}
        />
      )}
      {revoking && (
        <RevokeKey
          apiKey={revoking}
          onClose={() => setRevoking(null)}
          onRevoked={(revoked) => {
            setRevoking(null)
            setKeys(keys.map((key) => (key.id === revoked.id ? revoked : key)))
          }}
        />
      )}
    </>
  )
}

/** "Claves API": the keys other systems read the orders with. */
export function ApiKeysPage() {
  return (
    <SectionPage
      route={API_KEYS_ROUTE}
      needs="integrations.manage"
      caption="Personal · acceso para integraciones"
      title="Claves API"
    >
      <SettingsSubnav current={API_KEYS_ROUTE} />
      <Card
        id="claves"
        title="Claves"
        load={loadApiKeys}
        forbidden="No tienes permiso para gestionar las claves API."
      >
        {(keys) => <Keys initial={keys} />}
      </Card>
    </SectionPage>
  )
}
