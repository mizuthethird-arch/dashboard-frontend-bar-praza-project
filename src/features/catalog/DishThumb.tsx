import type { Photo } from './carta-api'
import { CameraIcon } from './icons'

/** The 400 px photo of a dish, or the design's placeholder: sunken paper, a line and a camera. */
export function DishThumb({
  photo,
  name,
  className,
}: {
  photo: Photo | null
  name: string
  className: string
}) {
  const frame = `${className} flex-none overflow-hidden border-[length:var(--line-ui)] border-ink bg-paper-deep`
  if (photo === null) {
    return (
      <span
        aria-hidden="true"
        data-testid="photo-placeholder"
        className={`${frame} grid place-items-center text-ink-muted`}
      >
        <CameraIcon size={18} />
      </span>
    )
  }
  return <img src={photo.thumb_url} alt={name} className={`${frame} object-cover`} />
}
