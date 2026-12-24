import { useState } from 'react'
import { GIFT_CARDS_ROUTE } from '../../auth/routes'
import { Block } from '../blocks'
import { SecretDialog } from '../channels/SecretDialog'
import { whenLabel } from '../content/format'
import { PRIMARY, SECONDARY } from '../hours/parts'
import { Loaded } from '../Loaded'
import { euros } from '../payments/bill-form'
import { SectionPage } from '../sections/SectionPage'
import { CELL, Table } from '../Table'
import { Tag, type TagTone } from '../Tag'
import { DialogHead, TeamDialog } from '../team/TeamDialog'
import { monthName } from '../timeclock/format'
import { Tile } from '../Tile'
import { useResource, type Resource } from '../use-resource'
import {
  loadGiftCards,
  loadMovements,
  type GiftCard,
  type GiftCardBoard,
  type GiftCardUse,
  type Movement,
} from './gift-cards-api'
import { GrowthTabs } from './GrowthTabs'
import { IssueGiftCardDialog } from './IssueGiftCardDialog'

const FORBIDDEN = 'No tienes permiso para ver las tarjetas regalo.'
const STATES: Record<GiftCard['status'], { label: string; tone: TagTone }> = {
  active: { label: 'Con saldo', tone: 'ok' },
  spent: { label: 'Agotada', tone: 'off' },
  expired: { label: 'Caducada', tone: 'late' },
  pending: { label: 'Sin pagar', tone: 'warn' },
}
const KINDS: Record<Movement['kind'], string> = {
  issue: 'Emisión',
  redeem: 'Canje',
  refund: 'Devolución',
}

const codeOf = (last4: string) => `···· ${last4}`
/** The start of the order id: enough to tell two orders apart. */
const orderOf = (id: string) => id.slice(0, 8)

function MovementsDialog({ card, onClose }: { card: GiftCard; onClose: () => void }) {
  const resource = useResource(() => loadMovements(card.id))
  const title = `Movimientos de ${codeOf(card.last4)}`
  return (
    <TeamDialog label={title} wide onClose={onClose}>
      <DialogHead caption="Tarjetas regalo" title={title} onClose={onClose} />
      <Loaded resource={resource} forbidden={FORBIDDEN}>
        {(movements) => (
          <Table label={title} headings={['Cuándo', 'Movimiento', 'Pedido', 'Importe']}>
            {movements.map((movement) => (
              <tr key={movement.id}>
                <td className={CELL}>{whenLabel(movement.created_at)}</td>
                <td className={CELL}>{KINDS[movement.kind]}</td>
                <td className={CELL}>{movement.order_id ? orderOf(movement.order_id) : '—'}</td>
                <td className={`${CELL} tabular-nums`}>{euros(movement.amount_cents)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Loaded>
    </TeamDialog>
  )
}

function Cards({ cards, onOpen }: { cards: GiftCard[]; onOpen: (card: GiftCard) => void }) {
  return (
    <Table
      label="Tarjetas regalo"
      headings={['Código', 'Importe inicial', 'Saldo', 'Destinatario', 'Caduca', 'Estado', '']}
    >
      {cards.map((card) => (
        <tr key={card.id}>
          <td className={`${CELL} font-bold whitespace-nowrap`}>{codeOf(card.last4)}</td>
          <td className={`${CELL} tabular-nums`}>{euros(card.amount_cents)}</td>
          <td className={`${CELL} font-bold tabular-nums`}>{euros(card.balance_cents)}</td>
          <td className={CELL}>{card.recipient_email ?? '—'}</td>
          <td className={CELL}>{monthName(card.expires_at.slice(0, 7))}</td>
          <td className={CELL}>
            <Tag tone={STATES[card.status].tone}>{STATES[card.status].label}</Tag>
          </td>
          <td className={CELL}>
            <button
              type="button"
              aria-label={`Movimientos de ${codeOf(card.last4)}`}
              onClick={() => onOpen(card)}
              className={SECONDARY}
            >
              Movimientos
            </button>
          </td>
        </tr>
      ))}
    </Table>
  )
}

function Uses({ uses }: { uses: GiftCardUse[] }) {
  if (uses.length === 0) return <p>Todavía no se ha canjeado ninguna.</p>
  return (
    <Table label="Últimos canjes" headings={['Cuándo', 'Tarjeta', 'Pedido', 'Importe']}>
      {uses.map((use) => (
        <tr key={use.id}>
          <td className={CELL}>{whenLabel(use.created_at)}</td>
          <td className={`${CELL} font-bold`}>{codeOf(use.last4)}</td>
          <td className={CELL}>{orderOf(use.order_id)}</td>
          <td className={`${CELL} tabular-nums`}>{euros(-use.amount_cents)}</td>
        </tr>
      ))}
    </Table>
  )
}

function Board({ resource }: { resource: Resource<GiftCardBoard> }) {
  const [open, setOpen] = useState<GiftCard | null>(null)
  return (
    <Loaded resource={resource} forbidden={FORBIDDEN}>
      {(board) => (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Tile
              label="Saldo vivo"
              value={euros(board.live_balance_cents)}
              note="pasivo pendiente"
            />
            <Tile
              label="Vendidas este mes"
              value={String(board.sold_month.count)}
              note={euros(board.sold_month.amount_cents)}
            />
            <Tile
              label="Canjes este mes"
              value={String(board.redeemed_month.count)}
              note={euros(board.redeemed_month.amount_cents)}
            />
          </div>
          {board.items.length === 0 ? (
            <div className="flex flex-col gap-2 border-2 border-dashed border-ink-muted p-6">
              <p className="[font:var(--text-heading)]">Sin tarjetas regalo</p>
              <p>Las que se compran en la web y las que emites aquí aparecen en esta lista.</p>
            </div>
          ) : (
            <Cards cards={board.items} onOpen={setOpen} />
          )}
          <Block id="gift-uses" title="Últimos canjes">
            <Uses uses={board.redemptions} />
          </Block>
          {open && <MovementsDialog card={open} onClose={() => setOpen(null)} />}
        </>
      )}
    </Loaded>
  )
}

/** "Tarjetas regalo": what is left on the cards sold, and the sale of a card at the bar. */
export function GiftCardsPage() {
  const resource = useResource(loadGiftCards)
  const [issuing, setIssuing] = useState(false)
  const [code, setCode] = useState('')
  return (
    <SectionPage
      route={GIFT_CARDS_ROUTE}
      needs="growth.manage"
      caption="Crecimiento · se compran en la web y se canjean en la barra o al pagar online"
      title="Tarjetas regalo"
      tabs={<GrowthTabs current={GIFT_CARDS_ROUTE} />}
      action={
        <button type="button" onClick={() => setIssuing(true)} className={PRIMARY}>
          Emitir tarjeta
        </button>
      }
    >
      <Board resource={resource} />
      {issuing && (
        <IssueGiftCardDialog
          onIssued={(issued) => {
            setIssuing(false)
            setCode(issued)
            resource.reload()
          }}
          onClose={() => setIssuing(false)}
        />
      )}
      {code && (
        <SecretDialog
          title="Tarjeta emitida"
          warning="Dale este código al cliente. No se puede volver a ver."
          secret={code}
          onDone={() => setCode('')}
        />
      )}
    </SectionPage>
  )
}
