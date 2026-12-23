import { PRIMARY } from '../hours/parts'
import { QrCode } from '../QrCode'
import type { TableQr } from './tables-api'

/** The codes just created, to print and cut along the dashed lines. Printing leaves out the rest of the page. */
export function QrSheet({ codes }: { codes: TableQr[] }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="[font:var(--text-small)]">
        Imprime esta hoja ahora: al salir de la página los códigos no se pueden volver a ver.
      </p>
      <button type="button" onClick={() => window.print()} className={`${PRIMARY} self-start`}>
        Imprimir
      </button>
      <ul data-qr-sheet className="grid grid-cols-2 lg:grid-cols-4">
        {codes.map((code) => (
          <li
            key={code.table_id}
            className="flex min-w-0 break-inside-avoid flex-col items-center gap-2 border-[length:var(--line-hair)] border-dashed border-ink p-4 text-center"
          >
            <QrCode url={code.url} label={`Código QR de la mesa ${code.table_label}`} />
            <p className="[font:var(--text-heading)] break-all">{`Mesa ${code.table_label}`}</p>
            <p className="[font:var(--text-small)]">Escanea y pide desde la mesa</p>
            <p className="[font:var(--text-caption)] tracking-[var(--caption-tracking)] uppercase">
              Bar Praza
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
