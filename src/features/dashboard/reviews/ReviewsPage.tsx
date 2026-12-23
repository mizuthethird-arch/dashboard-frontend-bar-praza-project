import { useContext, useState } from 'react'
import { REVIEWS_ROUTE } from '../../auth/routes'
import { DashboardServices } from '../api/services'
import { whenText } from '../bar/audit-format'
import { Card, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { SectionPage } from '../sections/SectionPage'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { TeamDialog } from '../team/TeamDialog'
import { useFlags } from '../use-flags'
import { useResource } from '../use-resource'
import {
  askForReview,
  loadRatings,
  type Rating,
  type RatingPage,
  type ReviewStatus,
} from './reviews-api'

const REVIEW: Record<ReviewStatus, string> = {
  pending: 'Reseña: enviando',
  sent: 'Reseña pedida',
  no_consent: 'No acepta mensajes',
  failed: 'No se pudo enviar',
}

function AskDialog({
  rating,
  onAsked,
  onClose,
}: {
  rating: Rating
  onAsked: (status: ReviewStatus) => void
  onClose: () => void
}) {
  const { saving, status, run } = useSave()
  const title = `Pedir reseña del pedido #${rating.order_number}`
  return (
    <TeamDialog label={title} onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">{title}</h2>
      <p>
        Se envía un email con el enlace de Google. Solo a quien valoró 4 o 5 y acepta mensajes, una
        vez por cliente cada 90 días.
      </p>
      {status}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cancelar
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void run(async () => onAsked(await askForReview(rating.id)))}
          className={PRIMARY}
        >
          Enviar
        </button>
      </div>
    </TeamDialog>
  )
}

function Ratings({ first, canAsk }: { first: RatingPage; canAsk: boolean }) {
  const [page, setPage] = useState(first)
  const [asking, setAsking] = useState<Rating | null>(null)
  const { saving, status, run } = useSave()

  const more = () =>
    void run(async () => {
      const next = await loadRatings(page.next_cursor)
      setPage({ ...next, items: [...page.items, ...next.items] })
    })
  const asked = (id: string, review: ReviewStatus) => {
    setAsking(null)
    const items = page.items.map((item) =>
      item.id === id ? { ...item, review_request: review } : item,
    )
    setPage({ ...page, items })
  }

  if (page.items.length === 0) {
    return (
      <p>Aún no hay valoraciones. Tras recoger, el cliente recibe la pregunta «¿Qué tal todo?».</p>
    )
  }
  return (
    <>
      <DataTable headings={['Nota', 'Pedido', 'Comentario', 'Fecha', 'Reseña en Google']}>
        {page.items.map((rating) => {
          const review = rating.review_request ?? null
          const askable = canAsk && rating.rating >= 4 && (review === null || review === 'failed')
          return (
            <tr key={rating.id}>
              <td className={`${CELL} font-bold tabular-nums`}>{rating.rating} / 5</td>
              <td className={CELL}>#{rating.order_number}</td>
              <td className={CELL}>{rating.comment ? `«${rating.comment}»` : '—'}</td>
              <td className={`${CELL} whitespace-nowrap`}>{whenText(rating.created_at)}</td>
              <td className={CELL}>
                <div className="flex flex-wrap items-center gap-2">
                  {review && <span>{REVIEW[review]}</span>}
                  {askable && (
                    <button
                      type="button"
                      aria-label={`Pedir reseña del pedido #${rating.order_number}`}
                      onClick={() => setAsking(rating)}
                      className={SECONDARY}
                    >
                      Pedir reseña
                    </button>
                  )}
                </div>
              </td>
            </tr>
          )
        })}
      </DataTable>
      {status}
      {page.next_cursor && (
        <div>
          <button type="button" disabled={saving} onClick={more} className={SECONDARY}>
            Ver más
          </button>
        </div>
      )}
      {asking && (
        <AskDialog
          rating={asking}
          onClose={() => setAsking(null)}
          onAsked={(review) => asked(asking.id, review)}
        />
      )}
    </>
  )
}

/** "Opiniones": what customers said after picking up, and the Google review asked after it. */
export function ReviewsPage() {
  const { api } = useContext(DashboardServices)
  const me = useResource(() => api.me())
  const isOn = useFlags()
  const canAsk =
    isOn('growth.review_requests') && (me.data?.permissions.includes('growth.manage') ?? false)
  return (
    <SectionPage
      route={REVIEWS_ROUTE}
      needs="reports.view"
      caption="Crecimiento · valoraciones tras recoger"
      title="Opiniones"
    >
      <Card
        id="opiniones"
        title="Valoraciones"
        load={() => loadRatings(null)}
        forbidden="No tienes permiso para ver las valoraciones."
      >
        {(page) => <Ratings first={page} canAsk={canAsk} />}
      </Card>
    </SectionPage>
  )
}
