import { useEffect } from 'react'
import { RouterProvider } from 'react-router'
import { AuthSyncBanner } from './features/auth/AuthSyncBanner'
import { startAuthSync } from './features/auth/auth-sync'
import { router } from './app/router'
import { UpdatePrompt } from './app/UpdatePrompt'
import { FloatingThemeToggle } from './app/FloatingThemeToggle'
import { watchUse } from './shared/last-use'

export default function App() {
  useEffect(() => startAuthSync(router), [])
  useEffect(() => watchUse(), [])

  return (
    <>
      <RouterProvider router={router} />
      <AuthSyncBanner />
      <UpdatePrompt />
      <FloatingThemeToggle router={router} />
    </>
  )
}
