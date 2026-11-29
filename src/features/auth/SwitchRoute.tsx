import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { announceAuthEvent } from './auth-sync'
import { homeFor } from './magic-route'
import { LOGIN_ROUTE } from './routes'
import { endSession, readSession } from './session'
import { goSignedIn } from './sign-in-transition'
import { SwitchPersonScreen } from './SwitchPersonScreen'
import { SwitchPinScreen } from './SwitchPinScreen'
import { UNAVAILABLE_SWITCH_MESSAGE } from './switch-flow'
import { loadPeople, switchPerson, type SwitchablePerson } from './switch-person'

const LOAD_FAILED_MESSAGE = 'No pudimos cargar las personas. Inténtalo de nuevo.'

type List =
  | { kind: 'loading' }
  | { kind: 'ended' }
  | { kind: 'ready'; currentName: string; people: SwitchablePerson[]; notice?: string }

async function loadList(): Promise<List> {
  const [people, session] = await Promise.all([loadPeople(), readSession()])
  if (!session || (!people.ok && people.kind === 'session-ended')) return { kind: 'ended' }
  const currentName = session.user.displayName
  if (!people.ok) return { kind: 'ready', currentName, people: [], notice: LOAD_FAILED_MESSAGE }
  return { kind: 'ready', currentName, people: people.people }
}

/** The shared tablet's switch: the people list, then the PIN of the person picked. */
export function SwitchRoute() {
  const navigate = useNavigate()
  const [list, setList] = useState<List>({ kind: 'loading' })
  const [picked, setPicked] = useState<SwitchablePerson | null>(null)

  useEffect(() => {
    void loadList().then(setList)
  }, [])

  const switched = async () => {
    const session = await readSession()
    announceAuthEvent('login')
    goSignedIn(navigate, homeFor(session?.staff.role ?? ''))
  }

  const signInAgain = () => navigate(LOGIN_ROUTE, { replace: true })

  if (list.kind === 'loading') return null
  if (list.kind === 'ended') return <Navigate to={LOGIN_ROUTE} replace />

  const otherPerson = async () => {
    if (await endSession()) {
      announceAuthEvent('logout')
      return navigate(LOGIN_ROUTE, { replace: true, state: { start: 'email' } })
    }
    setPicked(null)
    setList({ ...list, notice: UNAVAILABLE_SWITCH_MESSAGE })
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center bg-paper p-6 font-body text-ink">
      <div className="mx-auto flex w-full max-w-2xl flex-col">
        {picked ? (
          <SwitchPinScreen
            name={picked.displayName}
            submit={(pin) => switchPerson(picked.id, pin)}
            onSwitched={() => void switched()}
            onSessionEnded={signInAgain}
            onBack={() => setPicked(null)}
            onEmail={() => void otherPerson()}
          />
        ) : (
          <SwitchPersonScreen
            currentName={list.currentName}
            people={list.people}
            notice={list.notice}
            onPick={setPicked}
            onOtherPerson={() => void otherPerson()}
          />
        )}
      </div>
    </main>
  )
}
