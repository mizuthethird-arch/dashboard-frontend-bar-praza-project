import { USE_MOCK_API } from '../../../shared/api/mock'
import { createContext } from 'react'
import { connectConsoleStream, type StreamEvent } from '../console-stream'
import { createDashboardApi, type DashboardApi } from './client'

export type StreamConnect = (options: { onEvent: (event: StreamEvent) => void }) => () => void

export type DashboardServicesValue = {
  api: DashboardApi
  connect: StreamConnect
}

export { USE_MOCK_API }

const defaults: DashboardServicesValue = {
  api: createDashboardApi(USE_MOCK_API ? 'mock' : 'live'),
  connect: USE_MOCK_API ? () => () => {} : ({ onEvent }) => connectConsoleStream({ onEvent }),
}

export const DashboardServices = createContext<DashboardServicesValue>(defaults)
