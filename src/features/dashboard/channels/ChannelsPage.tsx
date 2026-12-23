import { useContext, useState } from 'react'
import { CHANNELS_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { Tabs } from '../payments/Tabs'
import { SectionPage } from '../sections/SectionPage'
import { useFlags } from '../use-flags'
import { useResource } from '../use-resource'
import { DeliveryTab, ExternalOrdersCard } from './DeliveryTab'
import { WebhooksTab } from './WebhooksTab'
import { WhatsappTab } from './WhatsappTab'

const TABS = [
  { value: 'delivery', label: 'Delivery', flag: 'channels.delivery', managersOnly: false },
  { value: 'whatsapp', label: 'WhatsApp', flag: 'channels.whatsapp', managersOnly: false },
  { value: 'webhooks', label: 'Webhooks', flag: 'channels.public_api', managersOnly: true },
]

/** "Canales": the delivery platforms, the WhatsApp conversations and the outgoing webhooks. */
export function ChannelsPage() {
  const { api } = useContext(DashboardServices)
  const me = useResource(() => api.me())
  const isOn = useFlags()
  const [chosen, setChosen] = useState('delivery')
  const canManage = me.data?.permissions.includes('integrations.manage') ?? false
  const tabs = TABS.filter((tab) => isOn(tab.flag) && (canManage || !tab.managersOnly))
  const current = (tabs.find((tab) => tab.value === chosen) ?? tabs[0])?.value

  return (
    <SectionPage
      route={CHANNELS_ROUTE}
      needs={['integrations.manage', 'orders.view']}
      caption="Canales · los pedidos entran en la consola"
      title="Canales"
    >
      {current ? (
        <Tabs label="Secciones de canales" value={current} options={tabs} onChange={setChosen} />
      ) : (
        <p>Los canales están desactivados.</p>
      )}
      {me.data && current === 'delivery' && (canManage ? <DeliveryTab /> : <ExternalOrdersCard />)}
      {current === 'whatsapp' && <WhatsappTab />}
      {current === 'webhooks' && <WebhooksTab />}
    </SectionPage>
  )
}
