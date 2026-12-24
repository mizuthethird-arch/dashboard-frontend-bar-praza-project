import { useState, type FormEvent } from 'react'
import { redeemGiftCard } from '../growth/gift-cards-api'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'

const MIN_CODE = 16

/** Pays the bill with a gift card, all of it or as much as the card has left. */
export function GiftCardForm({
  orderId,
  onPaid,
  onBack,
}: {
  orderId: string
  onPaid: () => void
  onBack: () => void
}) {
  const [code, setCode] = useState('')
  const { saving, status, run, refuse } = useSave()

  const pay = (event: FormEvent) => {
    event.preventDefault()
    const text = code.trim()
    if (text.length < MIN_CODE) return refuse('Escribe el código completo de la tarjeta.')
    void run(async () => {
      await redeemGiftCard(orderId, text)
      onPaid()
    })
  }

  return (
    <form onSubmit={pay} noValidate className="flex flex-col gap-4">
      <h3 className="[font:var(--text-subheading)]">Pagar con tarjeta regalo</h3>
      <label className={LABEL}>
        Código de la tarjeta
        <input
          value={code}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          onChange={(event) => setCode(event.target.value)}
          className={INPUT}
        />
      </label>
      <p className="[font:var(--text-small)]">
        Si la tarjeta no llega, lo que falta se cobra después de otra forma.
      </p>
      {status}
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={saving} className={PRIMARY}>
          Usar tarjeta
        </button>
        <button type="button" disabled={saving} onClick={onBack} className={SECONDARY}>
          Volver
        </button>
      </div>
    </form>
  )
}
