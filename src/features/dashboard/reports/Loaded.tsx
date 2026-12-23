import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { LOGIN_ROUTE } from '../../auth/routes'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { useResource } from '../use-resource'

/** Loads the data of several cards at once. While it loads, or when it fails, one card stands for all. */
export function Loaded<T>({
  title,
  load,
  children,
}: {
  title: string
  load: () => Promise<T>
  children: (data: T) => ReactNode
}) {
  const { data, error, loading, reload } = useResource(load)
  if (error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />
  if (data !== undefined) return children(data)
  return (
    <Block id="cargando" title={title} busy={loading}>
      {error ? (
        <BlockFailure
          error={error}
          forbidden="No tienes permiso para ver los informes."
          onRetry={reload}
        />
      ) : (
        <Skeleton lines={4} />
      )}
    </Block>
  )
}
