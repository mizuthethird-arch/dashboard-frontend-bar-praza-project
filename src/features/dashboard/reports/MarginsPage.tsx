import { Link } from 'react-router'
import { PURCHASES_ROUTE, REPORTS_MARGINS_ROUTE } from '../../auth/routes'
import { euro } from '../format'
import { Card } from '../hours/parts'
import { SectionPage } from '../sections/SectionPage'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { madridBusinessDate, shiftDate } from './business-date'
import { periodText } from './period'
import { loadMargins, type DishMargin } from './planning-api'
import { ReportsTabs } from './ReportsTabs'

const percent = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })
const NUMBER = `${CELL} text-right tabular-nums`

function MarginRow({ dish }: { dish: DishMargin }) {
  const {
    cost_cents: cost,
    margin_cents: margin,
    margin_bp: rate,
    total_margin_cents: total,
  } = dish
  return (
    <tr>
      <td className={`${CELL} font-bold`}>{dish.name}</td>
      <td className={NUMBER}>{euro(dish.net_price_cents)}</td>
      <td className={NUMBER}>{cost === null ? 'Sin coste' : euro(cost)}</td>
      <td className={`${NUMBER} ${margin !== null && margin < 0 ? 'text-vino' : ''}`}>
        {margin === null ? '—' : euro(margin)}
        {rate !== null && ` · ${percent.format(rate / 100)} %`}
      </td>
      <td className={NUMBER}>{dish.qty}</td>
      <td className={NUMBER}>{total === null ? '—' : euro(total)}</td>
    </tr>
  )
}

/** "Márgenes": what each dish of the menu leaves after its ingredients, over the last 30 days. */
export function MarginsPage() {
  const today = madridBusinessDate(new Date())
  const period = { from: shiftDate(today, -29), to: today }
  return (
    <SectionPage
      route={REPORTS_MARGINS_ROUTE}
      needs="reports.view"
      caption={`Informes · ${periodText(period)}`}
      title="Márgenes"
    >
      <ReportsTabs current={REPORTS_MARGINS_ROUTE} />
      <Card
        id="margenes"
        title="Margen por plato"
        load={() => loadMargins(period)}
        forbidden="No tienes permiso para ver los informes."
      >
        {(dishes) =>
          dishes.length === 0 ? (
            <p>Aún no hay costes calculados. Se calculan cada noche.</p>
          ) : (
            <>
              <p className="[font:var(--text-small)]">
                Precio sin IVA menos los ingredientes de la receta. Un plato sale «Sin coste» si no
                tiene receta o si falta el precio de un ingrediente en{' '}
                <Link to={PURCHASES_ROUTE} className="text-naranja-text underline">
                  Compras
                </Link>
                .
              </p>
              <DataTable
                headings={['Plato', 'Sin IVA', 'Coste', 'Margen', 'Vendidos', 'Margen total']}
              >
                {dishes.map((dish) => (
                  <MarginRow key={dish.variant_id} dish={dish} />
                ))}
              </DataTable>
            </>
          )
        }
      </Card>
    </SectionPage>
  )
}
