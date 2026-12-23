import { useState, type FormEvent, type HTMLInputTypeAttribute } from 'react'
import { PROMOS_ROUTE } from '../../auth/routes'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { Loaded } from '../Loaded'
import { euros } from '../payments/bill-form'
import { SectionPage } from '../sections/SectionPage'
import { CELL, Table } from '../Table'
import { TeamDialog } from '../team/TeamDialog'
import { useResource } from '../use-resource'
import { createPromo, loadPromos, type Promo } from './growth-api'
import { GrowthTabs } from './GrowthTabs'
import {
  datesText,
  discountText,
  EMPTY_PROMO,
  promoOf,
  promoState,
  type PromoForm,
} from './promo-form'

function CreateDialog({ onCreated, onClose }: { onCreated: () => void; onClose: () => void }) {
  const [form, setForm] = useState<PromoForm>(EMPTY_PROMO)
  const { saving, status, run, refuse } = useSave()

  const field = (
    name: Exclude<keyof PromoForm, 'kind'>,
    label: string,
    type: HTMLInputTypeAttribute = 'text',
  ) => (
    <label className={LABEL}>
      {label}
      <input
        type={type}
        value={form[name]}
        maxLength={40}
        onChange={(event) => setForm({ ...form, [name]: event.target.value })}
        className={INPUT}
      />
    </label>
  )
  const create = (event: FormEvent) => {
    event.preventDefault()
    const promo = promoOf(form)
    if (typeof promo === 'string') return refuse(promo)
    void run(async () => {
      await createPromo(promo)
      onCreated()
    })
  }

  return (
    <TeamDialog label="Crear código promocional" onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">Crear código promocional</h2>
      <form onSubmit={create} noValidate className="flex flex-col gap-4">
        {field('code', 'Código (letras y números, sin espacios)')}
        <div className="grid grid-cols-2 gap-3">
          <label className={LABEL}>
            Tipo
            <select
              value={form.kind}
              onChange={(event) =>
                setForm({ ...form, kind: event.target.value as PromoForm['kind'] })
              }
              className={INPUT}
            >
              <option value="percent">Porcentaje</option>
              <option value="fixed">Importe fijo</option>
            </select>
          </label>
          {field('value', form.kind === 'percent' ? 'Valor (%)' : 'Valor (€)')}
          {field('from', 'Desde', 'date')}
          {field('to', 'Hasta', 'date')}
          {field('minBasket', 'Pedido mínimo (€)')}
          {field('maxUses', 'Usos máximos')}
          {field('perCustomer', 'Usos por cliente')}
        </div>
        <p className="[font:var(--text-small)] text-ink-muted">
          Un código no se puede cambiar después de crearlo. Los campos vacíos no ponen límite.
        </p>
        {status}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Crear código
          </button>
        </div>
      </form>
    </TeamDialog>
  )
}

function PromoTable({ promos }: { promos: Promo[] }) {
  const now = new Date()
  return (
    <Table
      label="Códigos promo"
      headings={['Código', 'Descuento', 'Condición', 'Vigencia', 'Usos', 'Estado']}
    >
      {promos.map((promo) => (
        <tr key={promo.id}>
          <td className={`${CELL} font-bold`}>{promo.code}</td>
          <td className={CELL}>{discountText(promo)}</td>
          <td className={CELL}>
            {promo.min_basket_cents > 0 ? `mín. ${euros(promo.min_basket_cents)}` : '—'}
          </td>
          <td className={CELL}>{datesText(promo)}</td>
          <td className={`${CELL} tabular-nums`}>
            {`${promo.redemptions} / ${promo.max_redemptions ?? '—'}`}
          </td>
          <td className={CELL}>{promoState(promo, now)}</td>
        </tr>
      ))}
    </Table>
  )
}

function Promos() {
  const resource = useResource(loadPromos)
  const [creating, setCreating] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setCreating(true)} className={`${PRIMARY} self-start`}>
        Crear código
      </button>
      <Loaded resource={resource} forbidden="No tienes permiso para ver los códigos promo.">
        {(promos) =>
          promos.length === 0 ? (
            <div className="flex flex-col gap-2 border-2 border-dashed border-ink-muted p-6">
              <p className="[font:var(--text-heading)]">Sin códigos promocionales</p>
              <p>Crea un código para un partido o una fiesta y compártelo en Instagram.</p>
            </div>
          ) : (
            <PromoTable promos={promos} />
          )
        }
      </Loaded>
      {creating && (
        <CreateDialog
          onCreated={() => {
            setCreating(false)
            resource.reload()
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </>
  )
}

/** "Códigos promo": the discounts for the web and the app, with their uses. */
export function PromosPage() {
  return (
    <SectionPage
      route={PROMOS_ROUTE}
      needs="growth.manage"
      tabs={<GrowthTabs current={PROMOS_ROUTE} />}
      caption="Crecimiento · descuentos para la web y la app"
      title="Códigos promo"
    >
      <Promos />
    </SectionPage>
  )
}
