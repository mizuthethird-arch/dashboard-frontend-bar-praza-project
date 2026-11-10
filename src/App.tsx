import { useEffect } from 'react'
import { RouterProvider } from 'react-router'
import { AuthSyncBanner } from './features/auth/AuthSyncBanner'
import { startAuthSync } from './features/auth/auth-sync'
import { router } from './app/router'

export default function App() {
  useEffect(() => startAuthSync(router), [])

  return (
    <>
      <RouterProvider router={router} />
      <AuthSyncBanner />
    </>
  )
}
