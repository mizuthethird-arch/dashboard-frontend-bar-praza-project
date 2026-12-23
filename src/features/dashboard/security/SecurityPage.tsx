import { SECURITY_ROUTE } from '../../auth/routes'
import { Loaded } from '../Loaded'
import { SectionPage } from '../sections/SectionPage'
import { SettingsSubnav } from '../SettingsSubnav'
import { useResource } from '../use-resource'
import { PasskeysCard } from './PasskeysCard'
import { loadProtection } from './security-api'
import { TotpCard } from './TotpCard'

function Protections() {
  const resource = useResource(loadProtection)
  return (
    <Loaded resource={resource} forbidden="No tienes permiso para ver la seguridad de tu cuenta.">
      {(protection) => (
        <>
          <TotpCard protection={protection} onChanged={resource.reload} />
          <PasskeysCard passkeys={protection.passkeys} onChanged={resource.reload} />
        </>
      )}
    </Loaded>
  )
}

/** "Seguridad y accesos": the second factor and the passkeys of one's own account. */
export function SecurityPage() {
  return (
    <SectionPage
      route={SECURITY_ROUTE}
      tabs={<SettingsSubnav current={SECURITY_ROUTE} />}
      caption="Personal · tu cuenta"
      title="Seguridad y accesos"
    >
      <Protections />
    </SectionPage>
  )
}
