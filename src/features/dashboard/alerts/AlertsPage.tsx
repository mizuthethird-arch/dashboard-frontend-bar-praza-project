import { useState } from 'react'
import { ALERTS_ROUTE } from '../../auth/routes'
import { Block } from '../blocks'
import { PushToggle } from '../console/PushToggle'
import { createChime } from '../console/sound'
import { CHECK, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { Loaded } from '../Loaded'
import { roleLabel } from '../nav'
import { SectionPage } from '../sections/SectionPage'
import { CELL, Table } from '../Table'
import { useResource } from '../use-resource'
import {
  loadAlertRules,
  saveAlertRules,
  type AlertEvent,
  type AlertRule,
  type AlertRules,
  type Channel,
} from './alerts-api'

const EVENTS: { event: AlertEvent; label: string }[] = [
  { event: 'order.created', label: 'Pedido nuevo' },
  { event: 'order.late', label: 'Pedido retrasado' },
  { event: 'stock.low', label: 'Stock bajo mínimo' },
  { event: 'customer.erasure_requested', label: 'Solicitud de datos (RGPD)' },
  { event: 'print.failed', label: 'Fallo de una impresora' },
]
const CHANNELS: { channel: Channel; label: string }[] = [
  { channel: 'sound', label: 'Sonido en consola' },
  { channel: 'push', label: 'Push en el móvil' },
]
const LATE_MINUTES = [3, 5, 10, 15, 20]
const DEFAULT_QUIET = { from: '23:00', to: '09:00' }

const rolesText = (rules: AlertRule[]) =>
  [...new Set(rules.flatMap((rule) => rule.roles))].map(roleLabel).join(', ')

function RulesForm({
  saved,
  onSaved,
}: {
  saved: AlertRules
  onSaved: (rules: AlertRules) => void
}) {
  const [rules, setRules] = useState(saved.rules)
  const [quiet, setQuiet] = useState(saved.quiet_hours)
  const [chime] = useState(createChime)
  const { saving, status, run, refuse } = useSave()

  const lateMinutes = rules.find((rule) => rule.event === 'order.late')?.threshold_min ?? 10
  const minutes = [...new Set([...LATE_MINUTES, lateMinutes])].sort((a, b) => a - b)

  const toggle = (id: string) =>
    setRules(rules.map((rule) => (rule.id === id ? { ...rule, enabled: !rule.enabled } : rule)))
  const setLate = (value: number) =>
    setRules(
      rules.map((rule) => (rule.event === 'order.late' ? { ...rule, threshold_min: value } : rule)),
    )
  const testSound = async () => {
    if (await chime.unlock()) chime.play()
    else refuse('Este navegador no puede reproducir sonidos.')
  }
  const save = () => {
    if (quiet && (!quiet.from || !quiet.to || quiet.from === quiet.to)) {
      return refuse('Escribe dos horas distintas para el horario sin avisos.')
    }
    const body = rules.map(({ event, channel, threshold_min, enabled }) => ({
      event,
      channel,
      threshold_min,
      enabled,
    }))
    void run(
      async () => onSaved(await saveAlertRules(body, quiet)),
      'Reglas guardadas. La consola las usará en menos de un minuto.',
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void testSound()} className={SECONDARY}>
          Probar sonido
        </button>
        <button type="button" disabled={saving} onClick={save} className={PRIMARY}>
          Guardar reglas
        </button>
        <PushToggle />
      </div>
      {status}
      <Table
        label="Reglas de aviso"
        headings={['Evento', ...CHANNELS.map(({ label }) => label), 'A quién']}
      >
        {EVENTS.map(({ event, label }) => {
          const ofEvent = rules.filter((rule) => rule.event === event)
          return (
            <tr key={event}>
              <td className={`${CELL} font-bold`}>{label}</td>
              {CHANNELS.map(({ channel, label: channelLabel }) => {
                const rule = ofEvent.find((candidate) => candidate.channel === channel)
                return (
                  <td key={channel} className={CELL}>
                    {rule && (
                      <label className={CHECK}>
                        <input
                          type="checkbox"
                          aria-label={`${label}: ${channelLabel}`}
                          checked={rule.enabled}
                          onChange={() => toggle(rule.id)}
                          className="size-6"
                        />
                        {rule.enabled ? 'Sí' : 'No'}
                      </label>
                    )}
                  </td>
                )
              })}
              <td className={CELL}>{rolesText(ofEvent.filter((rule) => rule.enabled)) || '—'}</td>
            </tr>
          )
        })}
      </Table>
      <div className="grid gap-4 xl:grid-cols-2">
        <Block id="alerts-late" title="Pedido retrasado">
          <label className={LABEL}>
            Avisar cuando un pedido nuevo lleve sin empezar
            <select
              value={lateMinutes}
              onChange={(event) => setLate(Number(event.target.value))}
              className={INPUT}
            >
              {minutes.map((value) => (
                <option key={value} value={value}>{`${value} min`}</option>
              ))}
            </select>
          </label>
        </Block>
        <Block id="alerts-quiet" title="Horario sin avisos en el móvil">
          <label className={CHECK}>
            <input
              type="checkbox"
              checked={quiet !== null}
              onChange={(event) => setQuiet(event.target.checked ? DEFAULT_QUIET : null)}
              className="size-6"
            />
            No enviar avisos push a estas horas
          </label>
          {quiet && (
            <div className="grid grid-cols-2 gap-3">
              <label className={LABEL}>
                Desde
                <input
                  type="time"
                  value={quiet.from}
                  onChange={(event) => setQuiet({ ...quiet, from: event.target.value })}
                  className={INPUT}
                />
              </label>
              <label className={LABEL}>
                Hasta
                <input
                  type="time"
                  value={quiet.to}
                  onChange={(event) => setQuiet({ ...quiet, to: event.target.value })}
                  className={INPUT}
                />
              </label>
            </div>
          )}
          <p className="[font:var(--text-small)] text-ink-muted">
            El sonido de la consola no cambia: solo se callan los avisos del móvil.
          </p>
        </Block>
      </div>
    </>
  )
}

function Rules() {
  const resource = useResource(loadAlertRules)
  return (
    <Loaded resource={resource} forbidden="No tienes permiso para ver las alertas.">
      {(saved) => <RulesForm saved={saved} onSaved={resource.update} />}
    </Loaded>
  )
}

/** "Alertas del equipo": what sounds on the console and what reaches the phones of the team. */
export function AlertsPage() {
  return (
    <SectionPage
      route={ALERTS_ROUTE}
      needs="settings.manage"
      caption="Notificaciones · qué avisa al equipo y cómo"
      title="Alertas del equipo"
    >
      <Rules />
    </SectionPage>
  )
}
