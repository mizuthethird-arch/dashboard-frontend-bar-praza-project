import { ApiError } from '../../shared/api/errors'
import { callService } from '../../shared/api/service-call'
import { isRecord } from '../auth/device'
import { useResource } from './use-resource'

async function loadTurnedOff(): Promise<unknown[]> {
  const body = await callService('/feature-flags')
  if (!isRecord(body) || !Array.isArray(body.items)) throw new ApiError('contract')
  return body.items.filter((flag) => isRecord(flag) && flag.enabled === false).map(({ key }) => key)
}

/** Whether a feature is on. While the flags are unknown it is on: the API refuses what is turned off. */
export function useFlags(): (key: string) => boolean {
  const { data } = useResource(loadTurnedOff)
  return (key) => !data?.includes(key)
}
