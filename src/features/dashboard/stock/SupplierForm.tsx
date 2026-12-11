import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, PRIMARY, SECONDARY } from '../hours/parts'
import { FORM } from './parts'
import { createSupplier, type NewSupplier } from './stock-api'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The form to add a supplier: a name, and an optional phone, email and notes. */
export function SupplierForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (email.trim() && !EMAIL.test(email.trim())) return setProblem('El correo no parece válido')
    const supplier: NewSupplier = { name: name.trim() }
    if (phone.trim()) supplier.phone = phone.trim()
    if (email.trim()) supplier.email = email.trim()
    if (notes.trim()) supplier.notes = notes.trim()
    setBusy(true)
    try {
      const result = await createSupplier(supplier)
      if (typeof result === 'string') return setProblem('Ya hay un proveedor con ese nombre.')
      onDone()
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form aria-label="Nuevo proveedor" onSubmit={save} className={FORM}>
      <h2 className="[font:var(--text-heading)]">Nuevo proveedor</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={LABEL}>
          Nombre
          <input
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Teléfono
          <input
            type="tel"
            maxLength={20}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Correo
          <input
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Notas
          <textarea
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={INPUT}
          />
        </label>
      </div>
      {problem && (
        <p role="alert" className="font-bold">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={busy} className={PRIMARY}>
          Guardar proveedor
        </button>
      </div>
    </form>
  )
}
