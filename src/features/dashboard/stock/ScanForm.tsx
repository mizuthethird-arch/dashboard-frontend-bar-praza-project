import { useState, type FormEvent } from 'react'
import { INPUT, LABEL, SECONDARY, useSave } from '../hours/parts'
import { findByBarcode, isBarcode } from './barcode'
import { CameraScanner, hasCameraScanner } from './CameraScanner'

/** Finds an item by its barcode: typed, read by a USB scanner, which types and presses Enter, or by the camera. */
export function ScanForm({
  onFound,
  onUnknown,
}: {
  onFound: (itemId: string) => void
  onUnknown: () => void
}) {
  const [text, setText] = useState('')
  const [scanning, setScanning] = useState(false)
  const { saving, status, run, refuse } = useSave()

  const find = (barcode: string) => {
    if (!isBarcode(barcode)) return refuse('El código de barras no es válido.')
    void run(async () => {
      const itemId = await findByBarcode(barcode)
      setText('')
      if (itemId === null) onUnknown()
      else onFound(itemId)
    })
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    find(text.trim())
  }

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
        <label className={LABEL}>
          Buscar por código de barras
          <input
            inputMode="numeric"
            maxLength={13}
            value={text}
            onChange={(change) => setText(change.target.value)}
            className={INPUT}
          />
        </label>
        <button type="submit" disabled={saving} className={SECONDARY}>
          Buscar
        </button>
        {hasCameraScanner() && (
          <button type="button" onClick={() => setScanning(!scanning)} className={SECONDARY}>
            {scanning ? 'Cerrar cámara' : 'Usar cámara'}
          </button>
        )}
      </form>
      {scanning && (
        <CameraScanner
          onRead={(barcode) => {
            setScanning(false)
            find(barcode)
          }}
          onFailure={() => {
            setScanning(false)
            refuse('No se pudo abrir la cámara. Escribe el código.')
          }}
        />
      )}
      {status}
    </div>
  )
}
