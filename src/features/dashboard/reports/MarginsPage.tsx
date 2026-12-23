import { Link } from 'react-router'
import { PURCHASES_PRICES_ROUTE, REPORTS_MARGINS_ROUTE } from '../../auth/routes'
import { Block } from '../blocks'
import { euro } from '../format'
import { PurchasesTabs } from '../purchases/PurchasesTabs'
import { SectionPage } from '../sections/SectionPage'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { madridBusinessDate, shiftDate } from './business-date'
import { Kpi } from './InformesParts'
import { Loaded } from './Loaded'
import { periodText } from './period'
import { loadMargins, type DishMargin } from './planning-api'

const TARGET_BP = 5_500
const NUMBER = `${CELL} tabular-nums`

const percent = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })
const percentText = (basisPoints: number) => `${percent.format(basisPoints / 100)} %`

const isLow = ({ margin_bp: rate }: DishMargin) => rate !== null && rate < TARGET_BP

function stateOf(dish: DishMargin) {
  if (dish.cost_cents === null) {
    return { word: 'Sin coste', color: 'border-ink-muted bg-paper-deep text-ink-muted' }
  }
  if (isLow(dish)) {
    return { word: `Bajo ${percentText(TARGET_BP)}`, color: 'border-ink bg-vino text-paper' }
  }
  return { word: 'Bien', color: 'border-ink bg-olive text-paper' }
}

function MarginRow({ dish }: { dish: DishMargin }) {
  const state = stateOf(dish)
  return (
    <tr>
      <td className={`${CELL} font-bold`}>{dish.name}</td>
      <td className={NUMBER}>{euro(dish.price_cents)}</td>
      <td className={NUMBER}>{dish.cost_cents === null ? '—' : euro(dish.cost_cents)}</td>
      <td className={`${NUMBER} font-bold`}>
        {dish.margin_bp === null ? '—' : percentText(dish.margin_bp)}
      </td>
      <td className={CELL}>
        <span
          className={`inline-block rounded-full border-2 px-2.5 py-1 whitespace-nowrap [font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase ${state.color}`}
        >
          {state.word}
        </span>
      </td>
    </tr>
  )
}

/** The margin of everything sold that has a cost, in basis points. */
function averageMargin(dishes: DishMargin[]): number | null {
  let sales = 0
  let margin = 0
  for (const dish of dishes) {
    if (dish.total_margin_cents === null) continue
    sales += dish.net_price_cents * dish.qty
    margin += dish.total_margin_cents
  }
  return sales === 0 ? null : (margin / sales) * 10_000
}

function MarginKpis({ dishes }: { dishes: DishMargin[] }) {
  const average = averageMargin(dishes)
  const low = dishes.filter(isLow)
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Kpi
        id="margen-medio"
        label="Margen medio"
        value={average === null ? '—' : percentText(average)}
      >
        ponderado por ventas
      </Kpi>
      <Kpi
        id="bajo-objetivo"
        label="Platos bajo objetivo"
        value={String(low.length)}
        alert={low.length > 0}
      >
        {low[0]?.name ?? `Todos llegan al ${percentText(TARGET_BP)}`}
        {low.length > 1 && ` y ${low.length - 1} más`}
      </Kpi>
    </div>
  )
}

/** "Costes y márgenes": what each dish of the menu leaves after its ingredients, over the last 30 days. */
export function MarginsPage() {
  const today = madridBusinessDate(new Date())
  const period = { from: shiftDate(today, -29), to: today }
  return (
    <SectionPage
      route={REPORTS_MARGINS_ROUTE}
      needs="reports.view"
      caption={`Compras · coste por escandallo · ${periodText(period)}`}
      title="Costes y márgenes"
      tabs={<PurchasesTabs current={REPORTS_MARGINS_ROUTE} />}
    >
      <Loaded title="Margen por plato" load={() => loadMargins(period)}>
        {(dishes) => (
          <>
            {dishes.length > 0 && <MarginKpis dishes={dishes} />}
            <Block id="margenes" title="Margen por plato">
              {dishes.length === 0 ? (
                <p>Aún no hay costes calculados. Se calculan cada noche.</p>
              ) : (
                <>
                  <DataTable headings={['Plato', 'PVP', 'Coste', 'Margen', 'Estado']}>
                    {dishes.map((dish) => (
                      <MarginRow key={dish.variant_id} dish={dish} />
                    ))}
                  </DataTable>
                  <p className="[font:var(--text-small)] text-ink-muted">
                    PVP con IVA. El margen se calcula sobre el precio sin IVA. Un plato sale «Sin
                    coste» si no tiene receta o si falta el precio de un ingrediente en{' '}
                    <Link to={PURCHASES_PRICES_ROUTE} className="text-naranja-text underline">
                      Precios de compra
                    </Link>
                    .
                  </p>
                </>
              )}
            </Block>
          </>
        )}
      </Loaded>
    </SectionPage>
  )
}
