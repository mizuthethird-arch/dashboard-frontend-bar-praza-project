import { useState } from 'react'
import { loadRules, RULE_KEYS, saveRules, type Rules } from './hours-api'
import { Card, INPUT, LABEL, PRIMARY, useSave } from './parts'

const FIELDS = {
  min_prep_minutes: { label: 'Preparación mínima (minutos)', min: 5, max: 120 },
  last_order_before_close_min: {
    label: 'Último pedido antes del cierre (minutos)',
    min: 0,
    max: 180,
  },
  slot_minutes: { label: 'Duración de cada franja (minutos)', min: 5, max: 60 },
  max_orders_per_slot: { label: 'Pedidos por franja', min: 1, max: 50 },
} as const

type Form = Record<keyof Rules, string>

function RulesForm({ rules }: { rules: Rules }) {
  const [form, setForm] = useState(
    () => Object.fromEntries(RULE_KEYS.map((key) => [key, String(rules[key])])) as Form,
  )
  const { saving, status, run, refuse } = useSave()

  const save = () => {
    const wrong = RULE_KEYS.find((key) => {
      const value = Number(form[key])
      const { min, max } = FIELDS[key]
      return form[key] === '' || !Number.isInteger(value) || value < min || value > max
    })
    if (wrong) {
      const { label, min, max } = FIELDS[wrong]
      return refuse(`${label}: un número entero entre ${min} y ${max}.`)
    }
    const next = Object.fromEntries(RULE_KEYS.map((key) => [key, Number(form[key])])) as Rules
    void run(() => saveRules(next), 'Reglas guardadas.')
  }

  return (
    <>
      {RULE_KEYS.map((key) => (
        <label key={key} className={LABEL}>
          {FIELDS[key].label}
          <input
            type="number"
            min={FIELDS[key].min}
            max={FIELDS[key].max}
            value={form[key]}
            onChange={(event) => setForm({ ...form, [key]: event.target.value })}
            className={INPUT}
          />
        </label>
      ))}
      {status}
      <button type="button" disabled={saving} onClick={save} className={PRIMARY}>
        Guardar reglas
      </button>
    </>
  )
}

export function RulesCard() {
  return (
    <Card
      id="reglas"
      title="Reglas de pedido"
      load={loadRules}
      forbidden="No tienes permiso para ver las reglas."
    >
      {(rules) => <RulesForm rules={rules} />}
    </Card>
  )
}
