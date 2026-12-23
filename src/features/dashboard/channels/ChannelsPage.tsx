import { useState } from 'react'
import { CHANNELS_ROUTE } from '../../auth/routes'
import { Tabs } from '../payments/Tabs'
import { SectionPage } from '../sections/SectionPage'
import { useFlags } from '../use-flags'
import { DeliveryTab } from './DeliveryTab'
import { WebhooksTab } from './WebhooksTab'
import { WhatsappTab } from './WhatsappTab'

const TABS = [
  { value: 'delivery', label: 'Delivery', flag: 'channels.delivery' },
  { value: 'whatsapp', label: 'WhatsApp', flag: 'channels.whatsapp' },
  { value: 'webhooks', label: 'Webhooks', flag: 'channels.public_api' },
]

/** "Canales": the delivery platforms, the WhatsApp conversations and the outgoing webhooks. */
export function ChannelsPage() {
  const isOn = useFlags()
  const [chosen, setChosen] = useState('delivery')
  const tabs = TABS.filter((tab) => isOn(tab.flag))
  const current = (tabs.find((tab) => tab.value === chosen) ?? tabs[0])?.value

  return (
    <SectionPage
      route={CHANNELS_ROUTE}
      needs="integrations.manage"
      caption="Canales · los pedidos entran en la consola"
      title="Canales"
    >
      {current ? (
        <Tabs label="Secciones de canales" value={current} options={tabs} onChange={setChosen} />
      ) : (
        <p>Los canales están desactivados.</p>
      )}
      {current === 'delivery' && <DeliveryTab />}
      {current === 'whatsapp' && <WhatsappTab />}
      {current === 'webhooks' && <WebhooksTab />}
    </SectionPage>
  )
}
