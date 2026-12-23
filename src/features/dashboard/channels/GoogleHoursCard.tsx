import { useState } from 'react'
import { whenText } from '../bar/audit-format'
import { Card, SECONDARY, useSave } from '../hours/parts'
import { loadGoogleListing, syncGoogleListing, type GoogleListing } from './google-api'

function stateText({ status, last_synced_at: at, last_error: error }: GoogleListing): string {
  if (status === 'disabled') return 'La sincronización con Google está desactivada.'
  const last = at ? ` Último envío: ${whenText(at)}.` : ''
  if (error) {
    return `Sincronización pendiente. Google no lo ha aceptado todavía. Se reintenta solo; si urge, cambia el horario en Google a mano.${last}`
  }
  if (status === 'synced') return `Google tiene el mismo horario que la web.${last}`
  return `Sincronización pendiente. El horario se envía a Google en menos de un minuto.${last}`
}

function Listing({ initial }: { initial: GoogleListing }) {
  const [listing, setListing] = useState(initial)
  const { saving, status, run } = useSave()
  return (
    <>
      <p className="[font:var(--text-small)]">{stateText(listing)}</p>
      {status}
      {listing.status !== 'disabled' && (
        <div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void run(async () => setListing(await syncGoogleListing()))}
            className={SECONDARY}
          >
            Sincronizar horario con Google
          </button>
        </div>
      )}
    </>
  )
}

/** The state of the hours and closures in Google Business. */
export function GoogleHoursCard() {
  return (
    <Card
      id="google"
      title="Horario en Google"
      load={loadGoogleListing}
      forbidden="No tienes permiso para ver Google Business."
    >
      {(listing) => <Listing initial={listing} />}
    </Card>
  )
}
