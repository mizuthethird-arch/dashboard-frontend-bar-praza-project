import { useState } from 'react'
import { SHARED_LIST_ROUTE } from '../../auth/routes'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { INPUT, PRIMARY } from '../hours/parts'
import { useResource } from '../use-resource'
import { CAPTION, CELL, FORBIDDEN, HEAD } from './parts'
import { quantityText, toAmount, toMilli, UNIT_LABELS } from './quantity'
import {
  changeShoppingLine,
  loadShoppingList,
  shareShoppingList,
  type ShareLink,
  type ShoppingLine,
  type ShoppingLinePatch,
} from './shopping-api'
import { phoneCards } from '../phone-cards'

const HEADINGS = ['Comprado', 'Artículo', 'Proveedor', 'Hay', 'Mínimo', 'Comprar'] as const

const BAD_AMOUNT = 'La cantidad es un número mayor que 0, como 2 o 0,5.'
const GONE = 'Este artículo ya no está bajo mínimo.'
const NOT_SAVED = 'No se pudo guardar. Inténtalo de nuevo.'
const NOT_SHARED = 'No se pudo crear el enlace. Inténtalo de nuevo.'

const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`
const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString('es-ES', { timeZone: 'Europe/Madrid' })

function AmountField({
  line,
  onSave,
  onInvalid,
}: {
  line: ShoppingLine
  onSave: (milli: number) => void
  onInvalid: () => void
}) {
  const [text, setText] = useState(toAmount(line.quantity_milli, line.unit))
  const save = () => {
    const milli = toMilli(text, line.unit)
    if (milli === null || milli < 1) return onInvalid()
    if (milli !== line.quantity_milli) onSave(milli)
  }
  return (
    <input
      aria-label={`Comprar de ${line.name} (${UNIT_LABELS[line.unit]})`}
      inputMode="decimal"
      value={text}
      onChange={(change) => setText(change.target.value)}
      onBlur={save}
      className={`${INPUT} w-28 tabular-nums`}
    />
  )
}

function ShareBox() {
  const [link, setLink] = useState<ShareLink | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const share = async () => {
    setBusy(true)
    setFailed(false)
    try {
      setLink(await shareShoppingList())
    } catch {
      setFailed(true)
    }
    setBusy(false)
  }
  return (
    <div className="flex flex-col items-start gap-3">
      <button type="button" disabled={busy} onClick={() => void share()} className={PRIMARY}>
        Compartir lista
      </button>
      {failed && <p className="text-vino">{NOT_SHARED}</p>}
      {link && (
        <div className="flex w-full max-w-xl flex-col gap-1">
          <span className={CAPTION}>Enlace de solo lectura</span>
          <input
            readOnly
            aria-label="Enlace de solo lectura"
            value={`${window.location.origin}${SHARED_LIST_ROUTE}#${link.token}`}
            onFocus={(focus) => focus.target.select()}
            className={INPUT}
          />
          <span>{`Caduca el ${dateText(link.expires_at)}. Quien tenga el enlace ve la lista sin entrar.`}</span>
        </div>
      )}
    </div>
  )
}

/** "Lista de compra": the items under their minimum, ticked off as they are bought, and a link to share it. */
export function ShoppingTab({ canShare }: { canShare: boolean }) {
  const list = useResource(() => loadShoppingList(), 'shopping-list')
  const [notice, setNotice] = useState('')
  const [lines, setLines] = useState<ShoppingLine[] | null>(null)
  const shown = lines ?? list.data ?? []

  const change = async (line: ShoppingLine, patch: ShoppingLinePatch, saved: string) => {
    try {
      const result = await changeShoppingLine(line.stock_item_id, patch)
      if (result === 'gone') {
        setNotice(GONE)
        setLines(null)
        list.reload()
        return
      }
      setLines(shown.map((row) => (row.stock_item_id === result.stock_item_id ? result : row)))
      setNotice(saved)
    } catch {
      setNotice(NOT_SAVED)
    }
  }

  const bought = shown.filter((line) => line.bought).length
  return (
    <>
      {canShare && <ShareBox />}
      {notice && (
        <p role="status" className="font-bold">
          {notice}
        </p>
      )}
      <Block id="lista-compra" title="Lista de compra" busy={list.loading}>
        {list.data ? (
          shown.length === 0 ? (
            <p className="font-bold">No hay nada bajo mínimo. No hace falta comprar.</p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className={CAPTION}>
                {`${plural(shown.length, 'artículo', 'artículos')} · ${plural(bought, 'comprado', 'comprados')}`}
              </p>
              <div
                role="region"
                aria-label="Comprado"
                tabIndex={0}
                className="overflow-x-auto border-2 border-ink"
              >
                <table
                  {...phoneCards(HEADINGS)}
                  className="w-full min-w-[40rem] border-collapse [font:var(--text-small)]"
                >
                  <thead>
                    <tr>
                      {HEADINGS.map((heading) => (
                        <th key={heading} scope="col" className={HEAD}>
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((line) => (
                      <tr key={line.stock_item_id} className={line.bought ? 'bg-paper-deep' : ''}>
                        <td className={CELL}>
                          <input
                            type="checkbox"
                            aria-label={`${line.name} comprado`}
                            checked={line.bought}
                            onChange={() => void change(line, { bought: !line.bought }, '')}
                            className="size-6"
                          />
                        </td>
                        <td className={`${CELL} font-bold`}>{line.name}</td>
                        <td className={CELL}>{line.supplier_name ?? 'Sin proveedor'}</td>
                        <td className={`${CELL} tabular-nums`}>
                          {quantityText(line.on_hand_milli, line.unit)}
                        </td>
                        <td className={`${CELL} tabular-nums`}>
                          {quantityText(line.min_level_milli, line.unit)}
                        </td>
                        <td className={CELL}>
                          <AmountField
                            line={line}
                            onInvalid={() => setNotice(BAD_AMOUNT)}
                            onSave={(milli) =>
                              void change(line, { quantity_milli: milli }, 'Cantidad guardada.')
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        ) : list.error ? (
          <BlockFailure error={list.error} forbidden={FORBIDDEN} onRetry={list.reload} />
        ) : (
          <Skeleton lines={3} />
        )}
      </Block>
    </>
  )
}
