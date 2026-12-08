import { pauseSpan } from './format'
import { loadPauses } from './hours-api'
import { Card } from './parts'

export function PausesCard() {
  return (
    <Card
      id="pausas"
      title="Historial de pausas"
      load={loadPauses}
      forbidden="No tienes permiso para ver las pausas."
    >
      {(pauses) =>
        pauses.length === 0 ? (
          <p>Todavía no hay pausas.</p>
        ) : (
          <ul className="flex max-h-96 flex-col gap-3 overflow-y-auto">
            {pauses.map((pause) => (
              <li key={pause.id} className="border-b border-ink pb-2 break-words">
                <p className="[font:var(--text-price)]">
                  {pauseSpan(pause.paused_at, pause.ended_at ?? pause.resume_at)}
                </p>
                <p className="[font:var(--text-small)] text-ink-muted">{pause.by}</p>
                {pause.reason && <p className="[font:var(--text-small)]">{pause.reason}</p>}
              </li>
            ))}
          </ul>
        )
      }
    </Card>
  )
}
