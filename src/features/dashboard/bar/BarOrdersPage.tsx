import { useState } from 'react'
import { Navigate } from 'react-router'
import type { ApiError } from '../../../shared/api/errors'
import { BAR_ORDERS_ROUTE, LOGIN_ROUTE } from '../../auth/routes'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { useResource } from '../use-resource'
import { BarFrame } from './BarFrame'
import { OwnerPinDialog } from './OwnerPinDialog'
import { loadSettings, saveSettings, type Settings, type Toggle } from './venue'

type Item = { key: Toggle; title: string; help: string; soon?: boolean }

const PAYMENTS: readonly Item[] = [
  {
    key: 'pay_at_pickup_enabled',
    title: 'Pago en barra al recoger',
    help: 'El cliente paga al llegar',
  },
  {
    key: 'online_payment_enabled',
    title: 'Pago online',
    help: 'Todavía no disponible',
    soon: true,
  },
  { key: 'console_sound', title: 'Sonido en la consola', help: 'Campana con cada pedido nuevo' },
  {
    key: 'auto_soldout_at_zero',
    title: 'Agotar al llegar a 0',
    help: 'Si el stock de la receta se acaba, el plato pasa a agotado',
  },
]

const DEMO: Item = {
  key: 'demo_mode',
  title: 'Modo demostración',
  help: 'Para enseñar la app sin cobrar ni afectar a los informes',
}

function SwitchRow({
  item,
  on,
  disabled,
  onToggle,
}: {
  item: Item
  on: boolean
  disabled: boolean
  onToggle: () => void
}) {
  return (
    <div className="flex min-h-13 items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="[font:var(--text-price)]">{item.title}</p>
        <p className="[font:var(--text-small)] text-ink-muted">{item.help}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={item.title}
        disabled={disabled}
        onClick={onToggle}
        className={`relative h-8 w-14 shrink-0 rounded-pill border-2 border-ink disabled:opacity-40 ${on ? 'bg-ink' : 'bg-paper'}`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-1 size-5 rounded-full ${on ? 'left-7 bg-paper' : 'left-1 bg-ink'}`}
        />
      </button>
    </div>
  )
}

/** "Pedidos, pagos y demo": the venue's switches. Each change asks for the PIN. */
export function BarOrdersPage() {
  const settings = useResource(loadSettings)
  const [pending, setPending] = useState<Partial<Settings> | null>(null)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')
  const [sessionEnded, setSessionEnded] = useState(false)

  const save = async (change: Partial<Settings>, confirmation: string) => {
    setPending(null)
    setSaving(true)
    try {
      settings.update(await saveSettings(change, confirmation))
    } catch (error) {
      if ((error as ApiError).kind === 'unauthorized') setSessionEnded(true)
      else setFailure('No se pudo guardar el cambio. Inténtalo de nuevo.')
    }
    setSaving(false)
  }

  if (sessionEnded || settings.error?.kind === 'unauthorized') {
    return <Navigate to={LOGIN_ROUTE} replace />
  }

  const data = settings.data
  const row = (item: Item, on: boolean) => (
    <SwitchRow
      key={item.key}
      item={item}
      on={on}
      disabled={saving || item.soon === true}
      onToggle={() => {
        setFailure('')
        setPending({ [item.key]: !on })
      }}
    />
  )

  return (
    <BarFrame current={BAR_ORDERS_ROUTE} eyebrow="Ajustes del bar" title="Pedidos, pagos y demo">
      {data ? (
        <>
          {data.demo_mode && (
            <p className="border-2 border-ink bg-naranja p-3 text-on-naranja [font:var(--text-price)]">
              Modo demostración activo: la web muestra «datos de demostración».
            </p>
          )}
          {failure && (
            <p role="alert" className="[font:var(--text-small)] text-vino">
              {failure}
            </p>
          )}
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <Block id="pagos" title="Pedidos y pagos">
              {PAYMENTS.map((item) => row(item, data[item.key]))}
            </Block>
            <Block id="demo" title="Demostración">
              {row(DEMO, data.demo_mode)}
            </Block>
          </div>
        </>
      ) : settings.error ? (
        <BlockFailure
          error={settings.error}
          forbidden="No tienes permiso para ver estos ajustes."
          onRetry={settings.reload}
        />
      ) : (
        <div role="status" aria-label="Cargando">
          <Skeleton lines={6} />
        </div>
      )}

      {pending && (
        <OwnerPinDialog
          onConfirmed={(confirmation) => void save(pending, confirmation)}
          onClose={() => setPending(null)}
          onSessionEnded={() => setSessionEnded(true)}
        />
      )}
    </BarFrame>
  )
}
