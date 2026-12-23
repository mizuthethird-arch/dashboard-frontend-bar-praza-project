import { useContext } from 'react'
import { HOURS_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { StaffShell } from '../StaffShell'
import { useCompactLayout } from '../use-compact'
import { useLiveResource } from '../use-live-resource'
import { GoogleHoursCard } from '../channels/GoogleHoursCard'
import { ClosuresCard } from './ClosuresCard'
import { DemoCodesCard } from './DemoCodesCard'
import { FaqCard } from './FaqCard'
import { PausesCard } from './PausesCard'
import { RulesCard } from './RulesCard'
import { TablesCard } from './TablesCard'
import { WeekCard } from './WeekCard'

/** "Horario y pedidos": hours, closures, order rules, pauses, tables, questions and test codes. */
export function HoursPage() {
  const { api } = useContext(DashboardServices)
  const compact = useCompactLayout()
  const me = useLiveResource(() => api.me())
  const permissions = me.data?.permissions ?? []

  return (
    <StaffShell current={HOURS_ROUTE} me={me} compact={compact} needs="hours.manage">
      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-4 pt-6 pb-10 md:px-8 md:pt-8">
        <div className="flex min-w-0 flex-col gap-2">
          <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
            El bar
          </p>
          <h1 className="[font:var(--text-display-m)] uppercase xl:[font:var(--text-display-l)]">
            Horario y pedidos
          </h1>
        </div>
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-5">
            <WeekCard />
            <RulesCard />
            <TablesCard canEdit={permissions.includes('settings.manage')} />
            <DemoCodesCard />
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <ClosuresCard />
            {permissions.includes('integrations.manage') && <GoogleHoursCard />}
            <PausesCard />
            <FaqCard />
          </div>
        </div>
      </main>
    </StaffShell>
  )
}
