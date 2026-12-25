import { useState } from 'react'
import { SECONDARY } from '../hours/parts'
import { useResource } from '../use-resource'
import { whenLabel } from './format'

type ArchivedItem = { id: string; archived_at?: string | null }

type ArchivedProps<T> = {
  load: () => Promise<T[]>
  textOf: (item: T) => string
}

function ArchivedList<T extends ArchivedItem>({ load, textOf }: ArchivedProps<T>) {
  const { data, error } = useResource(load)
  if (error)
    return (
      <p role="alert" className="[font:var(--text-small)] text-vino">
        No se pudieron cargar los archivados.
      </p>
    )
  if (!data) return <p className="[font:var(--text-small)]">Cargando…</p>
  if (data.length === 0) return <p className="[font:var(--text-body)]">No hay nada archivado.</p>
  return (
    <ul className="flex flex-col gap-3">
      {data.map((item) => (
        <li key={item.id} className="border-2 border-ink-muted bg-paper p-4">
          <p className="[font:var(--text-body)]">{textOf(item)}</p>
          {item.archived_at && (
            <p className="[font:var(--text-small)]">Archivado el {whenLabel(item.archived_at)}</p>
          )}
        </li>
      ))}
    </ul>
  )
}

/** What was archived, to read only. A new `version` loads an open list again. */
export function Archived<T extends ArchivedItem>({
  version,
  ...list
}: ArchivedProps<T> & { version: number }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className={`${SECONDARY} self-start`}
      >
        {isOpen ? 'Ocultar archivados' : 'Ver archivados'}
      </button>
      {isOpen && <ArchivedList key={version} {...list} />}
    </div>
  )
}
