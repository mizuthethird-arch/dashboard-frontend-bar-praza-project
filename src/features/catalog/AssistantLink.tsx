import { Link } from 'react-router'
import { ASSISTANT_ROUTE } from '../auth/routes'
import { useFlags } from '../dashboard/use-flags'
import { BUTTON, CARD, CARD_TITLE, NOTE_TEXT } from './ui'

/** Leads from a saved dish to the assistant, where its texts are proposed and accepted. */
export function AssistantLink({ productId }: { productId: string }) {
  const isOn = useFlags()
  if (!isOn('intel.ai_drafts')) return null
  return (
    <section className={CARD} aria-labelledby="dish-drafts">
      <h2 id="dish-drafts" className={CARD_TITLE}>
        Textos propuestos
      </h2>
      <p className={NOTE_TEXT}>
        Pide una descripción o una traducción. Guarda antes los cambios de este plato.
      </p>
      <Link
        to={`${ASSISTANT_ROUTE}?plato=${encodeURIComponent(productId)}`}
        className={`${BUTTON} self-start`}
      >
        Abrir el Asistente IA
      </Link>
    </section>
  )
}
