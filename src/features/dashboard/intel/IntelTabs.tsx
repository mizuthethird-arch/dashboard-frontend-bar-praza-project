import { ASSISTANT_ROUTE, REPORTS_FORECAST_ROUTE } from '../../auth/routes'
import { PageTabs } from '../PageTabs'
import { useFlags } from '../use-flags'

const TABS = [
  { href: REPORTS_FORECAST_ROUTE, label: 'Previsión', flag: 'intel.forecast' },
  { href: ASSISTANT_ROUTE, label: 'Asistente IA', flag: 'intel.ai_drafts' },
]

/** The pages of Inteligencia that are turned on: the forecast and the text assistant. */
export function IntelTabs({ current }: { current: string }) {
  const isOn = useFlags()
  return (
    <PageTabs label="Inteligencia" tabs={TABS.filter((tab) => isOn(tab.flag))} current={current} />
  )
}
