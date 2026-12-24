import { useState, type FormEvent } from 'react'
import { createRequestKeys } from '../../../shared/api/service-call'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { euros, parseEuros } from '../payments/bill-form'
import { DialogFoot, DialogHead, TeamDialog } from '../team/TeamDialog'
import { issueGiftCard, type GiftCardIssue } from './gift-cards-api'

const AMOUNTS = [2500, 5000]
const MIN_CENTS = 500
const MAX_CENTS = 30_000
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PAID_WITH: { value: GiftCardIssue['paid_with']; label: string }[] = [
  { value: 'cash', label: 'Efectivo en barra' },
  { value: 'card_terminal', label: 'Datáfono' },
]

const choice = (chosen: boolean) =>
  `min-h-11 border-2 border-ink px-4 [font:var(--text-body)] ${chosen ? 'bg-ink text-paper' : 'bg-paper text-ink'}`

/** Sells a gift card at the bar: the amount, how it was paid and, if wanted, who gets it by email. */
export function IssueGiftCardDialog({
  onIssued,
  onClose,
}: {
  onIssued: (code: string) => void
  onClose: () => void
}) {
  const [cents, setCents] = useState<number | null>(AMOUNTS[0])
  const [other, setOther] = useState('')
  const [paidWith, setPaidWith] = useState<GiftCardIssue['paid_with']>('cash')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [keys] = useState(createRequestKeys)
  const { saving, status, run, refuse } = useSave()

  const issue = (event: FormEvent) => {
    event.preventDefault()
    const amount = cents ?? parseEuros(other)
    if (amount === null || amount < MIN_CENTS || amount > MAX_CENTS) {
      return refuse(`El importe va de ${euros(MIN_CENTS)} a ${euros(MAX_CENTS)}.`)
    }
    const to = email.trim()
    if (to && !EMAIL.test(to)) return refuse('Revisa el email.')
    const text = message.trim()
    const input: GiftCardIssue = {
      amount_cents: amount,
      paid_with: paidWith,
      ...(to && { recipient_email: to }),
      ...(text && { message: text }),
    }
    void run(async () => onIssued(await issueGiftCard(input, keys.keyFor(input))))
  }

  return (
    <TeamDialog label="Emitir tarjeta regalo" onClose={onClose}>
      <DialogHead caption="Tarjetas regalo" title="Emitir tarjeta regalo" onClose={onClose} />
      <form onSubmit={issue} noValidate className="flex flex-col gap-4">
        <div role="group" aria-label="Importe" className="flex flex-wrap gap-2">
          {AMOUNTS.map((amount) => (
            <button
              key={amount}
              type="button"
              aria-pressed={cents === amount}
              onClick={() => setCents(amount)}
              className={choice(cents === amount)}
            >
              {euros(amount)}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={cents === null}
            onClick={() => setCents(null)}
            className={choice(cents === null)}
          >
            Otro importe
          </button>
        </div>
        {cents === null && (
          <label className={LABEL}>
            Importe (€)
            <input
              inputMode="decimal"
              value={other}
              maxLength={7}
              onChange={(event) => setOther(event.target.value)}
              className={INPUT}
            />
          </label>
        )}
        <div role="group" aria-label="Cobro" className="flex flex-wrap gap-2">
          {PAID_WITH.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={paidWith === value}
              onClick={() => setPaidWith(value)}
              className={choice(paidWith === value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className={LABEL}>
          Enviar a (opcional)
          <input
            type="email"
            value={email}
            maxLength={254}
            placeholder="nombre@correo.example"
            onChange={(event) => setEmail(event.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Mensaje
          <textarea
            value={message}
            maxLength={200}
            rows={3}
            onChange={(event) => setMessage(event.target.value)}
            className={`${INPUT} py-2`}
          />
        </label>
        {status}
        <DialogFoot>
          <button type="button" onClick={onClose} className={SECONDARY}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={PRIMARY}>
            Emitir
          </button>
        </DialogFoot>
      </form>
    </TeamDialog>
  )
}
