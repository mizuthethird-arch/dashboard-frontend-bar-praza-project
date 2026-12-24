import { AuthShell, Toast } from './AuthShell'
import { AccessOptions, EmailSignIn } from './EmailSignIn'
import { ForgetDeviceView } from './ForgetDeviceView'
import { GoogleLeaving } from './GoogleScreens'
import { LinkSent } from './LinkSent'
import { WAITING_VIEWS } from './login-views-shared'
import { MagicLinkSignIn } from './MagicLinkSignIn'
import { canUsePasskeys } from './passkey'
import { PasskeyView } from './PasskeyView'
import { EmailRequest, PasswordResetSent } from './PasswordResetViews'
import { PinScreen } from './PinScreen'
import { SecondFactorView } from './SecondFactorView'
import { useLoginMachine, type LoginOptions } from './useLoginMachine'
import { LoadingView, LockView } from './WaitingViews'

/** The sign-in page: it draws the view useLoginMachine is on. */
export function LoginPage(options: LoginOptions) {
  const { pinDevice } = options
  const {
    view,
    motion,
    headingRef,
    changeView,
    leaveForm,
    toast,
    showToast,
    closeToast,
    google,
    pin,
    signIn,
    factor,
    passkey,
    link,
    code,
    reset,
  } = useLoginMachine(options)

  return (
    <AuthShell hideToggle={WAITING_VIEWS.includes(view)}>
      <div data-panel={view} data-motion={motion} className="flex flex-col gap-6">
        {view === 'options' && (
          <AccessOptions
            headingRef={headingRef}
            onEmail={() => changeView('email')}
            onGoogle={google.start}
            googleBusy={google.starting}
            onPin={pin.offered ? () => changeView('pin') : undefined}
            onPasskey={
              canUsePasskeys()
                ? () => {
                    changeView('passkey')
                    void passkey.start()
                  }
                : undefined
            }
          />
        )}
        {view === 'google' && <GoogleLeaving headingRef={headingRef} />}
        {view === 'pin' && pinDevice && (
          <PinScreen
            headingRef={headingRef}
            device={pinDevice}
            initialLock={pin.lock}
            onLocked={pin.locked}
            onSignedIn={pin.accepted}
            onEmail={(message) => {
              // A view change that is dropped leaves the PIN view as it was, so no toast.
              const accepted = changeView('email')
              if (accepted && message) showToast(message)
              return accepted
            }}
            onDeviceGone={pin.forgetDevice}
            onNotify={showToast}
            onForget={() => changeView('forget')}
            onForgotPin={() => changeView('forgot-pin')}
          />
        )}
        {view === 'forget' && pinDevice && (
          <ForgetDeviceView
            headingRef={headingRef}
            onCancel={() => changeView('pin')}
            onNotify={showToast}
            onForgotten={() => {
              // The device is gone for good: the PIN is not offered again, and the email form opens.
              pin.forgetDevice()
              changeView('email')
            }}
          />
        )}
        {view === 'email' && (
          <EmailSignIn
            headingRef={headingRef}
            onBack={() => leaveForm('options')}
            onMagicLink={() => leaveForm('magic')}
            onForgot={() => changeView('reset')}
            onSignIn={signIn}
          />
        )}
        {view === 'second-factor' && (
          <SecondFactorView
            key={factor.key}
            headingRef={headingRef}
            retry={factor.key > 0}
            pending={factor.pending}
            onSubmit={factor.submit}
            onBack={() => leaveForm('email')}
          />
        )}
        {view === 'passkey' && (
          <PasskeyView
            headingRef={headingRef}
            state={passkey.state}
            onRetry={() => void passkey.start()}
            onEmail={() => leaveForm('email')}
            onBack={() => leaveForm('options')}
          />
        )}
        {view === 'forgot-pin' && (
          <EmailRequest
            headingRef={headingRef}
            title="Restablecer PIN"
            body="Escribe tu correo del equipo y te enviaremos un enlace para crear un PIN nuevo."
            submitLabel="Enviar enlace"
            onBack={() => leaveForm('pin')}
            onRequest={pin.requestLink}
            pending={reset.pending}
          />
        )}
        {view === 'reset' && (
          <EmailRequest
            headingRef={headingRef}
            title="Restablecer contraseña"
            body="Escribe tu correo del equipo y te enviaremos un enlace para crear una contraseña nueva."
            submitLabel="Enviar enlace"
            onBack={() => leaveForm('email')}
            onRequest={reset.request}
            pending={reset.pending}
          />
        )}
        {view === 'reset-sent' && (
          <PasswordResetSent
            headingRef={headingRef}
            onBack={() => changeView('email')}
            onResend={reset.resend}
          />
        )}
        {view === 'magic' && (
          <MagicLinkSignIn
            headingRef={headingRef}
            onBack={() => leaveForm('email')}
            onRequest={link.request}
          />
        )}
        {view === 'lock' && <LockView headingRef={headingRef} />}
        {view === 'loading' && <LoadingView headingRef={headingRef} />}
        {view === 'sent' && (
          <LinkSent
            headingRef={headingRef}
            onBack={() => changeView('magic')}
            onResend={link.resend}
            onPassword={() => changeView('email')}
            onCode={code.submit}
            codePending={code.pending}
            codeKey={code.key}
            codeState={code.state}
            onNewCode={link.resend}
            onStart={() => changeView('options')}
          />
        )}
      </div>
      {toast && <Toast key={toast.id} message={toast.message} onClosed={closeToast} />}
    </AuthShell>
  )
}
