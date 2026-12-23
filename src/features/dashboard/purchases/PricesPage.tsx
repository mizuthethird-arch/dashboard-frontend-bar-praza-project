import { useState } from 'react'
import { PURCHASES_PRICES_ROUTE } from '../../auth/routes'
import { formatEuros, parseEuros } from '../../catalog/dish-form'
import { Card, INPUT, SECONDARY, useSave } from '../hours/parts'
import { SectionPage } from '../sections/SectionPage'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { toAmount, toMilli, UNIT_LABELS } from '../stock/quantity'
import { FORBIDDEN } from './order-text'
import { PurchasesTabs } from './PurchasesTabs'
import { loadPrices, savePrice, type SupplierPrice } from './purchases-api'

function PriceRow({
  item,
  saving,
  onSave,
}: {
  item: SupplierPrice
  saving: boolean
  onSave: (cents: number | null, pack: number | null) => void
}) {
  const [price, setPrice] = useState(item.price_cents === null ? '' : formatEuros(item.price_cents))
  const [pack, setPack] = useState(toAmount(item.pack_quantity_milli ?? packOf(item), item.unit))
  return (
    <tr>
      <td className={`${CELL} font-bold`}>{item.name}</td>
      <td className={CELL}>{item.supplier_name ?? 'Sin proveedor'}</td>
      <td className={CELL}>
        <input
          aria-label={`Precio de ${item.name} (€)`}
          inputMode="decimal"
          value={price}
          onChange={(change) => setPrice(change.target.value)}
          className={`${INPUT} w-28 tabular-nums`}
        />
      </td>
      <td className={CELL}>
        <input
          aria-label={`Contenido de ${item.name} (${UNIT_LABELS[item.unit]})`}
          inputMode="decimal"
          value={pack}
          onChange={(change) => setPack(change.target.value)}
          className={`${INPUT} w-28 tabular-nums`}
        />{' '}
        {UNIT_LABELS[item.unit]}
      </td>
      <td className={CELL}>
        <button
          type="button"
          aria-label={`Guardar precio de ${item.name}`}
          disabled={saving}
          onClick={() => onSave(parseEuros(price), toMilli(pack, item.unit))}
          className={SECONDARY}
        >
          Guardar
        </button>
      </td>
    </tr>
  )
}

/** One kg, one litre or one piece. */
const packOf = (item: SupplierPrice) => (item.unit === 'unit' ? 1_000 : 1_000_000)

function Prices({ items }: { items: SupplierPrice[] }) {
  const { saving, status, run, refuse } = useSave()
  const save = (item: SupplierPrice, cents: number | null, pack: number | null) => {
    if (cents === null || !pack) return refuse(`Revisa el precio y el contenido de ${item.name}.`)
    void run(
      () => savePrice(item.stock_item_id, { price_cents: cents, pack_quantity_milli: pack }),
      `Precio de ${item.name} guardado. Los márgenes se actualizan solos.`,
    )
  }
  if (items.length === 0) return <p>Todavía no hay artículos en el stock.</p>
  return (
    <>
      <p className="[font:var(--text-small)]">
        Lo que pagas al proveedor y cuánto trae: 12,50 € por una caja de 5 kg.
      </p>
      {status}
      <DataTable headings={['Artículo', 'Proveedor', 'Precio (€)', 'Contenido', 'Acciones']}>
        {items.map((item) => (
          <PriceRow
            key={item.stock_item_id}
            item={item}
            saving={saving}
            onSave={(cents, pack) => save(item, cents, pack)}
          />
        ))}
      </DataTable>
    </>
  )
}

/** "Precios de compra": what each stock item costs, from which the cost of the dishes is worked out. */
export function PricesPage() {
  return (
    <SectionPage
      route={PURCHASES_PRICES_ROUTE}
      needs="procurement.manage"
      caption="Compras · lo que cuesta cada artículo"
      title="Precios de compra"
      tabs={<PurchasesTabs current={PURCHASES_PRICES_ROUTE} />}
    >
      <Card id="precios" title="Precios" load={loadPrices} forbidden={FORBIDDEN}>
        {(items) => <Prices items={items} />}
      </Card>
    </SectionPage>
  )
}
