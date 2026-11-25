import { useEffect, useEffectEvent, useState } from 'react'
import { ApiError } from './api/client'

type State<T> = { key: unknown; data?: T; error?: ApiError; loading: boolean }

export type Resource<T> = {
  data: T | undefined
  error: ApiError | undefined
  loading: boolean
  reload: () => void
  update: (next: T) => void
}

/**
 * Loads one block's data. A change of `key` drops the old answer and loads again; a reload keeps
 * the answer on screen until the new one arrives. An answer that comes after the block left the
 * page is ignored.
 */
export function useResource<T>(load: () => Promise<T>, key: unknown = null): Resource<T> {
  const [state, setState] = useState<State<T>>({ key, loading: true })
  const [version, setVersion] = useState(0)
  const fetchNow = useEffectEvent(load)

  useEffect(() => {
    let live = true
    fetchNow().then(
      (data) => {
        if (live) setState({ key, data, loading: false })
      },
      (error: unknown) => {
        if (!live) return
        const failure = error instanceof ApiError ? error : new ApiError('server')
        setState((previous) => ({
          key,
          data: previous.key === key ? previous.data : undefined,
          error: failure,
          loading: false,
        }))
      },
    )
    return () => {
      live = false
    }
  }, [version, key])

  const current: State<T> = state.key === key ? state : { key, loading: true }

  return {
    data: current.data,
    error: current.error,
    loading: current.loading,
    reload: () => {
      setState((previous) => ({
        key,
        data: previous.key === key ? previous.data : undefined,
        loading: true,
      }))
      setVersion((value) => value + 1)
    },
    update: (next) => setState({ key, data: next, loading: false }),
  }
}
