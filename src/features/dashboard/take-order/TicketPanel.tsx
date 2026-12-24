import { useRef, useState } from 'react'
import { ModifierNames } from '../../../shared/ModifierNames'
import { priceAt } from '../../catalog/offers'
import { useNow } from '../../catalog/use-now'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { euro } from '../format'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { useResource } from '../use-resource'
import { ChooseModifiers } from './ChooseModifiers'
import { failureText, isExpired, refusalText } from './messages'
import {
  addLines,
  loadMenu,
  markServed,
  removeLine,
  sendToKitchen,
  type Category,
  type Dish,
  type Outcome,
  type Ticket,
  type TicketLine,
  type Variant,
  voidLine,
} from './take-order-api'
import { VoidLineDialog } from './VoidLineDialog'

const FORBIDDEN = 'No tienes permiso para ver la carta.'
const LINE = 'flex flex-wrap items-center gap-3 border-b border-ink py-2'

const MENU_IS_OLD = ['product_unavailable', 'modifier_unavailable', 'modifier_choices']

/** The dish and its size; one name when both are the same. */
const rowLabel = (dish: Dish, variant: Variant) =>
  dish.name === variant.name ? dish.name : `${dish.name} · ${variant.name}`

const rowsOf = (dishes: Dish[]) =>
  dishes.flatMap((dish) => dish.variants.map((variant) => ({ dish, variant })))

const lineState = (line: TicketLine) => {
  if (line.voided_at) return 'Anulado'
  if (line.served_at) return 'Servido'
  return line.sent_at ? 'En cocina' : 'Nuevo'
}

function Line({
  line,
  canServe,
  canVoid,
  busy,
  onRemove,
  onServe,
  onVoid,
}: {
  line: TicketLine
  canServe: boolean
  canVoid: boolean
  busy: boolean
  onRemove: () => void
  onServe: () => void
  onVoid: () => void
}) {
  const live = !line.voided_at
  return (
    <li className={LINE}>
      <span className={`min-w-0 grow ${line.voided_at ? 'line-through' : ''}`}>
        <b className="tabular-nums">{line.qty}×</b> {line.name}
        <ModifierNames modifiers={line.modifiers} />
        {line.note && <small className="block">{line.note}</small>}
      </span>
      <span className="[font:var(--text-caption)] uppercase">{lineState(line)}</span>
      {live && !line.sent_at && (
        <button
          type="button"
          disabled={busy}
          aria-label={`Quitar ${line.name}`}
          onClick={onRemove}
          className={SECONDARY}
        >
          Quitar
        </button>
      )}
      {live && line.sent_at && !line.served_at && canServe && (
        <button
          type="button"
          disabled={busy}
          aria-label={`Marcar servido: ${line.name}`}
          onClick={onServe}
          className={SECONDARY}
        >
          Marcar
        </button>
      )}
      {live && line.sent_at && canVoid && (
        <button
          type="button"
          disabled={busy}
          aria-label={`Anular ${line.name}`}
          onClick={onVoid}
          className={SECONDARY}
        >
          Anular
        </button>
      )}
    </li>
  )
}

/** The price charged now. With an offer running, the normal price is struck through before it. */
function Price({ normal, current }: { normal: number; current: number }) {
  if (current === normal) return <span className="tabular-nums">{euro(normal)}</span>
  return (
    <span className="tabular-nums">
      <span className="sr-only">{`Antes ${euro(normal)}, ahora ${euro(current)}`}</span>
      <span aria-hidden="true">
        <s className="text-ink-muted">{euro(normal)}</s> <b>{euro(current)}</b>
      </span>
    </span>
  )
}

function Dishes({
  categories,
  channel,
  busy,
  onAdd,
}: {
  categories: Category[]
  channel: Ticket['channel']
  busy: boolean
  onAdd: (dish: Dish, variant: Variant) => void
}) {
  const [slug, setSlug] = useState('')
  const now = useNow()
  const current = categories.find((category) => category.slug === slug) ?? categories[0]
  if (!current) return <p>La carta está vacía.</p>
  const rows = rowsOf(current.items)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {categories.map((category) => (
          <button
            key={category.slug}
            type="button"
            aria-pressed={category.slug === current.slug}
            onClick={() => setSlug(category.slug)}
            className={`min-h-11 rounded-pill border-2 border-ink px-4 font-semibold ${
              category.slug === current.slug ? 'bg-ink text-paper' : 'bg-paper text-ink'
            }`}
          >
            {category.name}
          </button>
        ))}
      </div>
      <ul className="flex flex-col">
        {rows.map(({ dish, variant }) => {
          const label = rowLabel(dish, variant)
          return (
            <li key={variant.id} className={LINE}>
              <span className="min-w-0 grow">{label}</span>
              <Price normal={variant.price_cents} current={priceAt(variant, channel, now)} />
              <button
                type="button"
                disabled={busy || !dish.is_available}
                aria-label={dish.is_available ? `Añadir ${label}` : `${label}, agotado`}
                onClick={() => onAdd(dish, variant)}
                className={SECONDARY}
              >
                {dish.is_available ? 'Añadir' : 'Agotado'}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** One open ticket: its lines, the menu to add from, the kitchen and the served marks. */
export function TicketPanel({
  ticket,
  canServe,
  canVoid,
  onChange,
  onClosed,
  onBack,
  onExpired,
}: {
  ticket: Ticket
  canServe: boolean
  canVoid: boolean
  onChange: (ticket: Ticket) => void
  onClosed: () => void
  onBack: () => void
  onExpired: () => void
}) {
  const menu = useResource(() => loadMenu())
  const [note, setNote] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [choosing, setChoosing] = useState<string | null>(null)
  const [voiding, setVoiding] = useState<TicketLine | null>(null)
  const pending = useRef<{ content: string; key: string } | null>(null)

  const run = async (action: () => Promise<Outcome>) => {
    setBusy(true)
    setMessage('')
    try {
      const result = await action()
      if (result.kind === 'ok') return onChange(result.ticket)
      if (result.code === 'ticket_closed' || result.code === 'not_found') return onClosed()
      if (MENU_IS_OLD.includes(result.code)) menu.reload()
      setMessage(refusalText(result.code))
    } catch (error) {
      if (isExpired(error)) onExpired()
      else setMessage(failureText(error))
    } finally {
      setBusy(false)
    }
  }

  const add = async (variant: Variant, modifiers: string[]) => {
    const text = note.trim()
    const input = {
      variant_id: variant.id,
      qty: 1,
      ...(text && { note: text }),
      ...(modifiers.length > 0 && { modifiers }),
    }
    const content = JSON.stringify(input)
    if (pending.current?.content !== content) {
      pending.current = { content, key: crypto.randomUUID() }
    }
    const { key } = pending.current
    await run(async () => {
      const result = await addLines(ticket.id, [input], key)
      if (result.kind === 'ok' || result.code !== 'conflict') pending.current = null
      if (result.kind === 'ok') {
        setNote('')
        setChoosing(null)
      }
      return result
    })
  }

  const chosenRow = rowsOf((menu.data ?? []).flatMap((category) => category.items)).find(
    (row) => row.variant.id === choosing,
  )

  const hasNew = ticket.lines.some((line) => !line.sent_at && !line.voided_at)

  return (
    <section
      aria-label={`Cuenta #${ticket.number}`}
      className="flex flex-col gap-4 border-2 border-ink bg-paper-deep p-4 shadow-block"
    >
      <button type="button" onClick={onBack} className={`${SECONDARY} w-fit`}>
        Volver a cuentas
      </button>
      <h2 className="[font:var(--text-heading)]">{`Cuenta #${ticket.number}`}</h2>
      <ul aria-label="Líneas de la cuenta">
        {ticket.lines.map((line) => (
          <Line
            key={line.id}
            line={line}
            canServe={canServe}
            canVoid={canVoid}
            busy={busy}
            onRemove={() => run(() => removeLine(ticket.id, line.id, line.version))}
            onServe={() => run(() => markServed(ticket.id, line.id))}
            onVoid={() => setVoiding(line)}
          />
        ))}
      </ul>
      {voiding && (
        <VoidLineDialog
          name={voiding.name}
          onConfirm={(reason) => {
            setVoiding(null)
            void run(() => voidLine(ticket.id, voiding, reason))
          }}
          onClose={() => setVoiding(null)}
        />
      )}
      <p className="flex justify-between [font:var(--text-heading)]">
        <span>Total</span>
        <span className="tabular-nums">{euro(ticket.total_cents)}</span>
      </p>
      {message && (
        <p role="alert" className="font-bold text-vino">
          {message}
        </p>
      )}
      <button
        type="button"
        disabled={busy || !hasNew}
        onClick={() => run(() => sendToKitchen(ticket.id))}
        className={PRIMARY}
      >
        Enviar a cocina
      </button>
      <label className={LABEL}>
        Nota para cocina
        <input
          value={note}
          maxLength={140}
          onChange={(next) => setNote(next.target.value)}
          className={INPUT}
        />
      </label>
      <Block id={`carta-${ticket.id}`} title="Carta" busy={menu.loading}>
        {menu.data ? (
          <>
            {chosenRow && (
              <ChooseModifiers
                key={chosenRow.variant.id}
                label={rowLabel(chosenRow.dish, chosenRow.variant)}
                groups={chosenRow.dish.modifier_groups}
                busy={busy}
                onAdd={(modifiers) => void add(chosenRow.variant, modifiers)}
                onCancel={() => setChoosing(null)}
              />
            )}
            <Dishes
              categories={menu.data}
              channel={ticket.channel}
              busy={busy}
              onAdd={(dish, variant) => {
                if (dish.modifier_groups.length > 0) setChoosing(variant.id)
                else void add(variant, [])
              }}
            />
          </>
        ) : menu.error ? (
          <BlockFailure error={menu.error} forbidden={FORBIDDEN} onRetry={menu.reload} />
        ) : (
          <Skeleton lines={4} />
        )}
      </Block>
    </section>
  )
}
