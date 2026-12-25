import { INTEGRATIONS_ROUTE } from '../../auth/routes'
import { Card } from '../hours/parts'
import { SectionPage } from '../sections/SectionPage'
import { SettingsSubnav } from '../SettingsSubnav'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { CHANNEL_NAMES, loadIntegrations, type Integration } from './channels-api'
import { GoogleHoursCard } from './GoogleHoursCard'

const NAMES: Record<string, string> = {
  ...CHANNEL_NAMES,
  whatsapp: 'WhatsApp',
  sms: 'SMS',
  webhooks: 'Webhooks salientes',
}
const STATUS: Record<Integration['status'], string> = {
  connected: 'Conectado',
  error: 'Con error',
  disabled: 'Desactivado',
}

function Integrations({ items }: { items: Integration[] }) {
  const simulated = items.filter((item) => item.mode === 'mock' && item.status !== 'disabled')
  return (
    <>
      {simulated.length > 0 && (
        <p className="border-2 border-ink bg-paper p-3 [font:var(--text-small)]">
          {`En modo simulado: ${simulated.length}. El bar funciona, pero no se envía nada de verdad.`}
        </p>
      )}
      <DataTable headings={['Servicio', 'Estado', 'Modo']}>
        {items.map((item) => (
          <tr key={item.id}>
            <td className={`${CELL} font-bold`}>{NAMES[item.id] ?? item.id}</td>
            <td className={CELL}>{STATUS[item.status]}</td>
            <td className={CELL}>{item.mode === 'mock' ? 'Simulado' : 'Real'}</td>
          </tr>
        ))}
      </DataTable>
    </>
  )
}

/** "Integraciones": each outside service, whether it works and whether it is simulated. */
export function IntegrationsPage() {
  return (
    <SectionPage
      route={INTEGRATIONS_ROUTE}
      needs="integrations.manage"
      caption="Ajustes · cada servicio externo y su modo"
      title="Integraciones"
      tabs={<SettingsSubnav current={INTEGRATIONS_ROUTE} />}
    >
      <GoogleHoursCard />
      <Card
        id="servicios"
        title="Servicios externos"
        load={loadIntegrations}
        forbidden="No tienes permiso para ver las integraciones."
      >
        {(items) => <Integrations items={items} />}
      </Card>
    </SectionPage>
  )
}
