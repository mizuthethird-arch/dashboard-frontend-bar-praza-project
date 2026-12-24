import { FLAGS_ROUTE } from '../../auth/routes'
import { useSave } from '../hours/parts'
import { Loaded } from '../Loaded'
import { SectionPage } from '../sections/SectionPage'
import { SettingsSubnav } from '../SettingsSubnav'
import { SwitchRow } from '../SwitchRow'
import { useResource } from '../use-resource'
import { loadFlags, setFlag, type Flag } from './flags-api'

const TITLES: Record<string, string> = {
  'intel.forecast': 'Previsión de demanda',
  'intel.ai_drafts': 'Borradores con IA',
  'procurement.margins': 'Márgenes',
  'procurement.purchase_orders': 'Pedidos a proveedores',
  'procurement.supplier_invoices': 'Facturas de proveedores',
  'channels.delivery': 'Delivery (Glovo, Uber Eats)',
  'channels.whatsapp': 'WhatsApp',
  'channels.sms': 'SMS',
  'channels.public_api': 'API pública y webhooks',
  'venue.google_hours': 'Horario en Google',
  'growth.review_requests': 'Peticiones de reseña',
  'content.instagram': 'Instagram',
}

const titleOf = (key: string) => (Object.hasOwn(TITLES, key) ? TITLES[key] : key)

function Flags({ flags, onChange }: { flags: Flag[]; onChange: (flags: Flag[]) => void }) {
  const { saving, status, run } = useSave()
  const toggle = ({ key, enabled }: Flag) =>
    run(async () => {
      const saved = await setFlag(key, !enabled)
      onChange(flags.map((flag) => (flag.key === key ? saved : flag)))
    }, 'Guardado. Puede tardar un minuto en notarse.')

  if (flags.length === 0) return <p>No hay funciones que activar.</p>
  return (
    <>
      {status}
      <ul className="grid gap-4 md:grid-cols-2">
        {flags.map((flag) => (
          <li key={flag.key} className="flex flex-col gap-2 border-2 border-ink bg-paper p-4">
            <SwitchRow
              title={titleOf(flag.key)}
              help={`Clave: ${flag.key}`}
              on={flag.enabled}
              disabled={saving}
              onToggle={() => void toggle(flag)}
            />
            <p className="[font:var(--text-small)]">{flag.enabled ? 'Activado' : 'Desactivado'}</p>
          </li>
        ))}
      </ul>
    </>
  )
}

/** "Funciones": the features of the bar that the owner turns on and off. */
export function FlagsPage() {
  const resource = useResource(loadFlags)
  return (
    <SectionPage
      route={FLAGS_ROUTE}
      needs="settings.manage"
      caption="Ajustes · activar funciones por fases"
      title="Funciones"
      tabs={<SettingsSubnav current={FLAGS_ROUTE} />}
    >
      <Loaded resource={resource} forbidden="No tienes permiso para cambiar las funciones.">
        {(flags) => <Flags flags={flags} onChange={resource.update} />}
      </Loaded>
    </SectionPage>
  )
}
