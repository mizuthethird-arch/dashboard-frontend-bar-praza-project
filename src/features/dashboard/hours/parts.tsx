import { useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import type { ApiError } from '../../../shared/api/errors'
import { LOGIN_ROUTE } from '../../auth/routes'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { ACTION } from '../controls'
import { useResource, type Resource } from '../use-resource'

export const INPUT =
  'min-h-11 w-full min-w-0 border-2 border-ink bg-paper px-3 text-ink [font:var(--text-body)] disabled:opacity-60'
export const LABEL = 'flex min-w-0 flex-col gap-1 [font:var(--text-small)]'
export const CHECK = 'flex min-h-11 items-center gap-2 [&_input]:size-5 [font:var(--text-small)]'
export const PRIMARY = `${ACTION} border-[length:var(--line-hair)] border-ink bg-naranja text-on-naranja shadow-block disabled:opacity-40`
export const SECONDARY = `${ACTION} border-[length:var(--line-hair)] border-ink bg-paper text-ink disabled:opacity-40`

/** A card that loads its own data and draws its loading, failed and signed-out states. */
export function Card<T>({
  id,
  title,
  load,
  forbidden,
  children,
}: {
  id: string
  title: string
  load: () => Promise<T>
  forbidden: string
  children: (data: T, resource: Resource<T>) => ReactNode
}) {
  const resource = useResource(load)
  const { data, error } = resource
  if (error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />
  return (
    <Block id={id} title={title} busy={resource.loading}>
      {data !== undefined ? (
        children(data, resource)
      ) : error ? (
        <BlockFailure error={error} forbidden={forbidden} onRetry={resource.reload} />
      ) : (
        <Skeleton lines={4} />
      )}
    </Block>
  )
}

/** One save at a time, with the words for how it went. A refused session goes to sign-in. */
export function useSave() {
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [sessionEnded, setSessionEnded] = useState(false)

  const refuse = (words: string) => {
    setNotice('')
    setFailure(words)
  }

  const run = async (action: () => Promise<unknown>, done = '') => {
    refuse('')
    setSaving(true)
    try {
      await action()
      setNotice(done)
    } catch (error) {
      const { kind, message } = error as ApiError
      if (kind === 'unauthorized') setSessionEnded(true)
      else setFailure(kind === 'invalid' ? 'Revisa los datos y vuelve a intentarlo.' : message)
    }
    setSaving(false)
  }

  const status = (
    <>
      {sessionEnded && <Navigate to={LOGIN_ROUTE} replace />}
      {failure && (
        <p role="alert" className="[font:var(--text-small)] text-vino">
          {failure}
        </p>
      )}
      {notice && (
        <p role="status" className="[font:var(--text-small)]">
          {notice}
        </p>
      )}
    </>
  )

  return { saving, status, run, refuse }
}
