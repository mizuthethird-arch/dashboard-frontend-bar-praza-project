import { SECONDARY } from '../hours/parts'
import { TeamDialog } from '../team/TeamDialog'
import { monthName } from './format'
import { exportUrl } from './timeclock-api'

/** "Exportar mes": the files of the working-time record for an inspection. */
export function ExportDialog({
  month,
  staffId,
  person,
  onClose,
}: {
  month: string
  staffId: string
  person: string
  onClose: () => void
}) {
  return (
    <TeamDialog label="Exportar mes" onClose={onClose}>
      <h2 className="[font:var(--text-heading)]">Exportar mes</h2>
      <p>{`${monthName(month)} · ${person}`}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <a href={exportUrl(month, 'csv', staffId)} download className={SECONDARY}>
          Descargar CSV
        </a>
        <a href={exportUrl(month, 'pdf', staffId)} download className={SECONDARY}>
          Descargar PDF
        </a>
      </div>
      <p className="[font:var(--text-small)] text-ink-muted">
        Incluye las correcciones, los registros originales y el total de horas de cada persona.
      </p>
      <button type="button" onClick={onClose} className={`${SECONDARY} self-end`}>
        Cerrar
      </button>
    </TeamDialog>
  )
}
