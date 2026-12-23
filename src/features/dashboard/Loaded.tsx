import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE } from '../auth/routes'
import { BlockFailure, Skeleton } from './blocks'
import type { Resource } from './use-resource'

/** What a page loads, or its loading, failed and signed-out states. */
export function Loaded<T>({
  resource,
  forbidden,
  children,
}: {
  resource: Resource<T>
  forbidden: string
  children: (data: T) => ReactNode
}) {
  const { data, error, reload } = resource
  if (error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />
  if (data !== undefined) return children(data)
  if (error) return <BlockFailure error={error} forbidden={forbidden} onRetry={reload} />
  return (
    <div role="status" aria-label="Cargando">
      <Skeleton lines={6} />
    </div>
  )
}
