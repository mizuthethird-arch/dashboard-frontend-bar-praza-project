import { useState } from 'react'
import { REVIEWS_ROUTE } from '../../auth/routes'
import { whenText } from '../bar/audit-format'
import { SECONDARY } from '../hours/parts'
import { Loaded } from '../Loaded'
import { SectionPage } from '../sections/SectionPage'
import { CELL, Table } from '../Table'
import { Tile } from '../Tile'
import { useResource } from '../use-resource'
import { loadReviews, type Review } from './growth-api'
import { GrowthTabs } from './GrowthTabs'

const BEST = 5
const LOW = 2

function averageText(reviews: Review[]): string {
  const total = reviews.reduce((sum, review) => sum + review.rating, 0)
  return (total / reviews.length).toLocaleString('es-ES', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

function ReviewTable({ reviews }: { reviews: Review[] }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Tile label="Media de esta página" value={averageText(reviews)} />
        <Tile label="Valoraciones en esta página" value={String(reviews.length)} />
        <Tile
          label="Malas (1 o 2)"
          value={String(reviews.filter((review) => review.rating <= LOW).length)}
        />
      </div>
      <Table label="Opiniones" headings={['Nota', 'Pedido', 'Comentario', 'Cuándo']}>
        {reviews.map((review) => (
          <tr key={review.id}>
            <td className={`${CELL} font-bold ${review.rating <= LOW ? 'text-vino' : ''}`}>
              {`${review.rating} de ${BEST}`}
            </td>
            <td className={`${CELL} tabular-nums`}>{`#${review.order_number}`}</td>
            <td className={`${CELL} [overflow-wrap:anywhere]`}>
              {review.comment ? `«${review.comment}»` : '—'}
            </td>
            <td className={CELL}>{whenText(review.created_at)}</td>
          </tr>
        ))}
      </Table>
    </>
  )
}

function Reviews() {
  const [cursors, setCursors] = useState<(string | null)[]>([null])
  const cursor = cursors.at(-1) ?? null
  const resource = useResource(() => loadReviews(cursor), cursor ?? '')
  const next = resource.data?.next_cursor ?? null

  return (
    <>
      <Loaded resource={resource} forbidden="No tienes permiso para ver las opiniones.">
        {({ items }) =>
          items.length === 0 ? (
            <div className="flex flex-col gap-2 border-2 border-dashed border-ink-muted p-6">
              <p className="[font:var(--text-heading)]">Aún no hay valoraciones</p>
              <p>Tras recoger, el cliente recibe la pregunta «¿Qué tal todo?».</p>
            </div>
          ) : (
            <ReviewTable reviews={items} />
          )
        }
      </Loaded>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={cursors.length === 1}
          onClick={() => setCursors(cursors.slice(0, -1))}
          className={SECONDARY}
        >
          Más nuevas
        </button>
        <button
          type="button"
          disabled={next === null}
          onClick={() => setCursors([...cursors, next])}
          className={SECONDARY}
        >
          Más antiguas
        </button>
      </div>
    </>
  )
}

/** "Opiniones": the ratings customers leave after they pick up their order. */
export function ReviewsPage() {
  return (
    <SectionPage
      route={REVIEWS_ROUTE}
      needs="reports.view"
      tabs={<GrowthTabs current={REVIEWS_ROUTE} />}
      caption="Crecimiento · valoraciones tras recoger"
      title="Opiniones"
    >
      <Reviews />
    </SectionPage>
  )
}
