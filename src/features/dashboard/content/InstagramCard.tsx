import { useState, type FormEvent } from 'react'
import { Card, INPUT, LABEL, PRIMARY, SECONDARY, useSave } from '../hours/parts'
import { DataTable } from '../stock/DataTable'
import { CELL } from '../stock/parts'
import { useFlags } from '../use-flags'
import { IMAGE_TYPES, imageProblem, uploadImage } from './content-api'
import { fromLocalInput, whenLabel } from './format'
import { Archived } from './Archived'
import {
  archivePost,
  cancelPost,
  imageIdOf,
  loadArchivedPosts,
  loadPosts,
  retryPost,
  schedulePost,
  type SocialPost,
} from './social-api'

const STATUS: Record<SocialPost['status'], string> = {
  scheduled: 'Programada',
  published: 'Publicada',
  failed: 'Falló: reinténtalo o publícala a mano',
}

function NewPost({ onScheduled }: { onScheduled: (post: SocialPost) => void }) {
  const [caption, setCaption] = useState('')
  const [when, setWhen] = useState('')
  const [image, setImage] = useState('')
  const { saving, status, run, refuse } = useSave()

  const upload = (file: File | undefined) => {
    if (!file) return
    const problem = imageProblem(file)
    if (problem) return refuse(problem)
    void run(async () => setImage(await uploadImage(file)), 'Imagen subida.')
  }
  const save = (event: FormEvent) => {
    event.preventDefault()
    const at = fromLocalInput(when)
    if (!image) return refuse('Sube la imagen de la publicación.')
    if (caption.trim() === '') return refuse('Escribe el texto de la publicación.')
    if (at === null || new Date(at) <= new Date())
      return refuse('Elige una hora que no haya pasado.')
    void run(async () => {
      onScheduled(
        await schedulePost({
          caption: caption.trim(),
          image_id: imageIdOf(image),
          scheduled_at: at,
        }),
      )
      setCaption('')
      setWhen('')
      setImage('')
    }, 'Publicación programada.')
  }

  return (
    <form aria-label="Programar publicación" onSubmit={save} className="flex flex-col gap-3">
      <label className={LABEL}>
        Imagen del plato del día
        <input
          type="file"
          accept={IMAGE_TYPES.join(',')}
          disabled={saving}
          onChange={(change) => upload(change.target.files?.[0])}
          className={INPUT}
        />
      </label>
      {image && (
        <img
          src={image}
          alt="Imagen de la publicación"
          className="aspect-square w-32 border-2 border-ink object-cover"
        />
      )}
      <label className={LABEL}>
        Texto de la publicación
        <textarea
          rows={3}
          maxLength={2200}
          value={caption}
          onChange={(change) => setCaption(change.target.value)}
          className={INPUT}
        />
      </label>
      <label className={LABEL}>
        Fecha y hora
        <input
          type="datetime-local"
          value={when}
          onChange={(change) => setWhen(change.target.value)}
          className={INPUT}
        />
      </label>
      {status}
      <div>
        <button type="submit" disabled={saving} className={PRIMARY}>
          Programar
        </button>
      </div>
    </form>
  )
}

function Posts({ initial }: { initial: SocialPost[] }) {
  const [posts, setPosts] = useState(initial)
  const [archivedCount, setArchivedCount] = useState(0)
  const { saving, status, run } = useSave()

  const retry = (id: string) =>
    void run(async () => {
      const again = await retryPost(id)
      setPosts(posts.map((post) => (post.id === id ? again : post)))
    }, 'Se publica en menos de un minuto.')
  const cancel = (id: string) =>
    void run(async () => {
      await cancelPost(id)
      setPosts(posts.filter((post) => post.id !== id))
    }, 'Publicación cancelada.')
  const archive = (id: string) =>
    void run(async () => {
      await archivePost(id)
      setPosts(posts.filter((post) => post.id !== id))
      setArchivedCount(archivedCount + 1)
    }, 'Publicación archivada. En Instagram sigue publicada: si hace falta, bórrala allí.')

  return (
    <>
      <NewPost onScheduled={(post) => setPosts([post, ...posts])} />
      {status}
      {posts.length === 0 ? (
        <p>Todavía no hay publicaciones.</p>
      ) : (
        <DataTable headings={['Texto', 'Programada', 'Estado', 'Acciones']}>
          {posts.map((post) => (
            <tr key={post.id}>
              <td className={CELL}>{post.caption}</td>
              <td className={`${CELL} whitespace-nowrap`}>{whenLabel(post.scheduled_at)}</td>
              <td className={CELL}>{STATUS[post.status]}</td>
              <td className={CELL}>
                <div className="flex flex-wrap gap-2">
                  {post.status === 'failed' && (
                    <button
                      type="button"
                      aria-label={`Reintentar: ${post.caption}`}
                      disabled={saving}
                      onClick={() => retry(post.id)}
                      className={SECONDARY}
                    >
                      Reintentar
                    </button>
                  )}
                  {post.status !== 'published' && (
                    <button
                      type="button"
                      aria-label={`Cancelar publicación: ${post.caption}`}
                      disabled={saving}
                      onClick={() => cancel(post.id)}
                      className={SECONDARY}
                    >
                      Cancelar
                    </button>
                  )}
                  {post.status === 'published' && (
                    <button
                      type="button"
                      aria-label={`Archivar publicación: ${post.caption}`}
                      disabled={saving}
                      onClick={() => archive(post.id)}
                      className={SECONDARY}
                    >
                      Archivar
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      <Archived load={loadArchivedPosts} textOf={(post) => post.caption} version={archivedCount} />
    </>
  )
}

/** The posts of the dish of the day on Instagram. Not shown while the feature is off. */
export function InstagramCard() {
  const isOn = useFlags()
  if (!isOn('content.instagram')) return null
  return (
    <Card
      id="instagram"
      title="Publicaciones en Instagram"
      load={loadPosts}
      forbidden="No tienes permiso para publicar en Instagram."
    >
      {(posts) => <Posts initial={posts} />}
    </Card>
  )
}
