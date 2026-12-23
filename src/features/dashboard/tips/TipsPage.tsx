import { useState, type FormEvent } from 'react'
import { TIPS_ROUTE } from '../../auth/routes'
import { Block } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { Loaded } from '../Loaded'
import { euros, parseEuros } from '../payments/bill-form'
import { Tabs } from '../payments/Tabs'
import { shiftDate, shortDay } from '../reports/business-date'
import { hoursText, thisWeek } from '../rota/week'
import { SectionPage } from '../sections/SectionPage'
import { CELL, Table } from '../Table'
import { TeamDialog } from '../team/TeamDialog'
import { Tile } from '../Tile'
import { ShiftTabs } from '../timeclock/ShiftTabs'
import { useResource } from '../use-resource'
import { changePool, closePool, loadPools, openPool, type Pool, type Rule } from './tips-api'

const RULES: { value: Rule; label: string }[] = [
  { value: 'hours', label: 'Por horas' },
  { value: 'equal', label: 'A partes iguales' },
]
const NEEDS_TOTAL = 'Escribe el total del bote en euros.'

const ruleText = (rule: Rule) => (rule === 'hours' ? 'Por horas' : 'A partes iguales')
const periodText = (pool: Pick<Pool, 'period_start' | 'period_end'>) =>
  `${shortDay(pool.period_start)} a ${shortDay(pool.period_end)}`
const partText = (cents: number, total: number) =>
  (cents / total).toLocaleString('es-ES', { style: 'percent', maximumFractionDigits: 1 })

function OpenForm({ onOpened }: { onOpened: () => void }) {
  const lastMonday = shiftDate(thisWeek(), -7)
  const [from, setFrom] = useState(lastMonday)
  const [to, setTo] = useState(shiftDate(lastMonday, 6))
  const [total, setTotal] = useState('')
  const { saving, status, run, refuse } = useSave()

  const open = (event: FormEvent) => {
    event.preventDefault()
    const totalCents = parseEuros(total)
    if (!totalCents) return refuse(NEEDS_TOTAL)
    if (!from || !to || to < from) return refuse('El periodo tiene que acabar después de empezar.')
    void run(async () => {
      await openPool({
        period_start: from,
        period_end: to,
        total_cents: totalCents,
        rule: 'hours',
      })
      onOpened()
    })
  }

  return (
    <Block id="tips-open" title="Abrir un bote">
      <form onSubmit={open} noValidate className="flex flex-wrap items-end gap-3">
        <label className={LABEL}>
          Desde
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Hasta
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Total (€)
          <input
            inputMode="decimal"
            placeholder="0,00"
            value={total}
            onChange={(event) => setTotal(event.target.value)}
            className={INPUT}
          />
        </label>
        <button type="submit" disabled={saving} className={PRIMARY}>
          Abrir bote
        </button>
      </form>
      {status}
    </Block>
  )
}

function Shares({ pool }: { pool: Pool }) {
  if (pool.shares.length === 0) return <p>Nadie ha fichado horas en este periodo todavía.</p>
  return (
    <Table
      label={`Reparto ${periodText(pool)}`}
      headings={['Persona', 'Horas', 'Parte', 'Importe']}
    >
      {pool.shares.map((share) => (
        <tr key={share.staff_id}>
          <td className={`${CELL} font-bold`}>{share.staff_name}</td>
          <td className={`${CELL} tabular-nums`}>{hoursText(share.hours)}</td>
          <td className={`${CELL} tabular-nums`}>
            {partText(share.amount_cents, pool.total_cents)}
          </td>
          <td className={`${CELL} tabular-nums`}>{euros(share.amount_cents)}</td>
        </tr>
      ))}
    </Table>
  )
}

function CloseDialog({
  pool,
  onClosed,
  onCancel,
}: {
  pool: Pool
  onClosed: () => void
  onCancel: () => void
}) {
  const { saving, status, run } = useSave()
  const question = `¿Cerrar el bote y repartir ${euros(pool.total_cents)}?`
  const close = () =>
    run(async () => {
      await closePool(pool.id)
      onClosed()
    })

  return (
    <TeamDialog label={question} onClose={onCancel}>
      <h2 className="[font:var(--text-heading)]">{question}</h2>
      <p>
        {`Se guarda el reparto ${ruleText(pool.rule).toLowerCase()} y no se puede editar después. Cada persona lo verá en «Mi jornada».`}
      </p>
      {status}
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancelar
        </button>
        <button type="button" disabled={saving} onClick={() => void close()} className={PRIMARY}>
          Cerrar y repartir
        </button>
      </div>
    </TeamDialog>
  )
}

function OpenPool({ pool, onChanged }: { pool: Pool; onChanged: () => void }) {
  const [closing, setClosing] = useState(false)
  const [total, setTotal] = useState(() => euros(pool.total_cents).replace(' €', ''))
  const { saving, status, run, refuse } = useSave()
  const hours = pool.shares.reduce((sum, share) => sum + share.hours, 0)
  const people = pool.shares.length

  const change = (next: Parameters<typeof changePool>[1]) =>
    run(async () => {
      await changePool(pool.id, next)
      onChanged()
    }, 'Bote actualizado.')
  const saveTotal = (event: FormEvent) => {
    event.preventDefault()
    const totalCents = parseEuros(total)
    if (totalCents) void change({ total_cents: totalCents })
    else refuse(NEEDS_TOTAL)
  }

  return (
    <Block id={`tips-${pool.id}`} title={`Bote del ${periodText(pool)}`} busy={saving}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label="Bote" value={euros(pool.total_cents)} />
        <Tile
          label="Regla de reparto"
          value={ruleText(pool.rule)}
          note="Se puede cambiar antes de cerrar"
        />
        <Tile
          label="Horas fichadas"
          value={hoursText(hours)}
          note={people === 1 ? '1 persona' : `${people} personas`}
        />
      </div>
      <Tabs
        label="Regla de reparto"
        value={pool.rule}
        options={RULES}
        onChange={(rule) => void change({ rule })}
      />
      <form onSubmit={saveTotal} noValidate className="flex flex-wrap items-end gap-3">
        <label className={LABEL}>
          Total del bote (€)
          <input
            inputMode="decimal"
            value={total}
            onChange={(event) => setTotal(event.target.value)}
            className={INPUT}
          />
        </label>
        <button type="submit" disabled={saving} className={SECONDARY}>
          Guardar total
        </button>
      </form>
      {status}
      <h3 className="[font:var(--text-subheading)]">Reparto previsto</h3>
      <Shares pool={pool} />
      <button type="button" onClick={() => setClosing(true)} className={`${PRIMARY} self-start`}>
        Cerrar bote y repartir
      </button>
      {closing && (
        <CloseDialog pool={pool} onClosed={onChanged} onCancel={() => setClosing(false)} />
      )}
    </Block>
  )
}

function ClosedPools({ pools }: { pools: Pool[] }) {
  const [shown, setShown] = useState<string | null>(null)
  return (
    <Block id="tips-closed" title="Botes anteriores">
      {pools.length === 0 ? (
        <p>Todavía no se ha repartido ningún bote.</p>
      ) : (
        <Table label="Botes anteriores" headings={['Periodo', 'Total', 'Regla', 'Cerrado por', '']}>
          {pools.map((pool) => (
            <tr key={pool.id}>
              <td className={CELL}>{periodText(pool)}</td>
              <td className={`${CELL} tabular-nums`}>{euros(pool.total_cents)}</td>
              <td className={CELL}>{ruleText(pool.rule)}</td>
              <td className={CELL}>{pool.closed_by_name}</td>
              <td className={`${CELL} text-right`}>
                <button
                  type="button"
                  aria-expanded={shown === pool.id}
                  aria-label={`Ver el reparto del ${periodText(pool)}`}
                  onClick={() => setShown(shown === pool.id ? null : pool.id)}
                  className="min-h-11 border-2 border-ink px-3"
                >
                  Ver reparto
                </button>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {pools
        .filter((pool) => pool.id === shown)
        .map((pool) => (
          <Shares key={pool.id} pool={pool} />
        ))}
    </Block>
  )
}

function Pools() {
  const resource = useResource(loadPools)
  return (
    <Loaded resource={resource} forbidden="No tienes permiso para ver las propinas.">
      {(pools) => (
        <>
          {pools
            .filter((pool) => pool.closed_at === null)
            .map((pool) => (
              <OpenPool key={pool.id} pool={pool} onChanged={resource.reload} />
            ))}
          <OpenForm onOpened={resource.reload} />
          <ClosedPools pools={pools.filter((pool) => pool.closed_at !== null)} />
        </>
      )}
    </Loaded>
  )
}

/** "Propinas": the tips of each period, shared by the hours clocked or in equal parts. */
export function TipsPage() {
  return (
    <SectionPage
      route={TIPS_ROUTE}
      needs="schedule.manage"
      tabs={<ShiftTabs current={TIPS_ROUTE} />}
      caption="Turnos · el bote de cada semana"
      title="Propinas"
    >
      <Pools />
    </SectionPage>
  )
}
