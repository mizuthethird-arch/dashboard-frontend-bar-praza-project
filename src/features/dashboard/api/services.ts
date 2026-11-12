import { createContext } from 'react'
import { connectConsoleStream, type StreamEvent } from '../console-stream'
import { createDashboardApi, type DashboardApi } from './client'

export type StreamConnect = (options: { onEvent: (event: StreamEvent) => void }) => () => void

export type DashboardServicesValue = {
  api: DashboardApi
  connect: StreamConnect
}

/**
 * The live staff API answers unless VITE_API_MOCK is "true", which serves the demo day and opens no
 * console socket. Nothing else changes between the two.
 */
export const USE_MOCK_API = import.meta.env.VITE_API_MOCK === 'true'

const defaults: DashboardServicesValue = {
  api: createDashboardApi(USE_MOCK_API ? 'mock' : 'live'),
  connect: USE_MOCK_API ? () => () => {} : ({ onEvent }) => connectConsoleStream({ onEvent }),
}

export const DashboardServices = createContext<DashboardServicesValue>(defaults)
