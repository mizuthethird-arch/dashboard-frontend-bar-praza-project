import { useState, type FormEvent } from 'react'
import { BlockFailure, Skeleton } from '../blocks'
import { INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DialogFoot, DialogHead, TeamDialog } from '../team/TeamDialog'
import { useResource } from '../use-resource'
import { COMPETITIONS, loadFeeds, saveFeeds, type FixtureFeeds } from './forecast-api'

const TITLE = 'Calendario de fútbol'
const MAX_TEAMS = 20

function TeamsForm({
  initial,
  onClose,
  onSaved,
}: {
  initial: FixtureFeeds
  onClose: () => void
  onSaved: () => void
}) {
  const [feeds, setFeeds] = useState(initial)
  const [name, setName] = useState('')
  const { saving, status, run, refuse } = useSave()
  const { teams, competition, draft_events: drafts } = feeds

  const add = () => {
    const team = name.trim()
    if (team.length < 2) return refuse('Escribe el nombre del equipo.')
    if (teams.length === MAX_TEAMS) return refuse(`Puedes seguir ${MAX_TEAMS} equipos como máximo.`)
    if (!teams.includes(team)) setFeeds({ ...feeds, teams: [...teams, team] })
    setName('')
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      await saveFeeds(feeds)
      onSaved()
    })
  }

  return (
    <form aria-label={TITLE} onSubmit={save} className="flex flex-col gap-4">
      <label className={LABEL}>
        Competición
        <select
          value={competition ?? ''}
          onChange={(change) => setFeeds({ ...feeds, competition: change.target.value || null })}
          className={INPUT}
        >
          <option value="">Todas las competiciones</option>
          {COMPETITIONS.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
      <ul aria-label="Equipos que seguir" className="flex flex-wrap gap-2">
        {teams.map((team) => (
          <li
            key={team}
            className="flex items-center rounded-full border-2 border-ink bg-paper-deep pl-4 font-bold"
          >
            {team}
            <button
              type="button"
              aria-label={`Quitar ${team}`}
              onClick={() => setFeeds({ ...feeds, teams: teams.filter((row) => row !== team) })}
              className="size-11"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-end gap-3">
        <label className={`${LABEL} flex-1`}>
          Añadir equipo
          <input
            maxLength={60}
            placeholder="Nombre del equipo"
            value={name}
            onChange={(change) => setName(change.target.value)}
            onKeyDown={(key) => {
              if (key.key !== 'Enter') return
              key.preventDefault()
              add()
            }}
            className={INPUT}
          />
        </label>
        <button type="button" onClick={add} className={SECONDARY}>
          Añadir
        </button>
      </div>
      <label className="flex items-center justify-between gap-4 border-2 border-ink p-4">
        <span className="flex flex-col">
          <b>Crear evento en la Agenda automáticamente</b>
          <span className="[font:var(--text-small)] text-ink-muted">
            Como borrador, para revisar antes de publicar.
          </span>
        </span>
        <span className="flex items-center gap-2 [font:var(--text-small)]">
          <input
            type="checkbox"
            role="switch"
            checked={drafts}
            onChange={(change) => setFeeds({ ...feeds, draft_events: change.target.checked })}
            className="size-6"
          />
          {drafts ? 'Activado' : 'Desactivado'}
        </span>
      </label>
      {status}
      <DialogFoot>
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cancelar
        </button>
        <button type="submit" disabled={saving} className={PRIMARY}>
          Guardar
        </button>
      </DialogFoot>
    </form>
  )
}

/** The teams whose matches raise the forecast, and whether each match is drafted in the agenda. */
export function TeamsDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const feeds = useResource(loadFeeds)
  return (
    <TeamDialog label={TITLE} wide onClose={onClose}>
      <DialogHead caption="Inteligencia" title={TITLE} onClose={onClose} />
      {feeds.data ? (
        <TeamsForm initial={feeds.data} onClose={onClose} onSaved={onSaved} />
      ) : feeds.error ? (
        <BlockFailure
          error={feeds.error}
          forbidden="No tienes permiso para elegir los equipos."
          onRetry={feeds.reload}
        />
      ) : (
        <Skeleton lines={4} />
      )}
    </TeamDialog>
  )
}
