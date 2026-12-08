import { useState } from 'react'
import { Navigate } from 'react-router'
import { ApiError } from '../../../shared/api/errors'
import { BAR_ROUTE, LOGIN_ROUTE } from '../../auth/routes'
import { Block, BlockFailure, Skeleton } from '../blocks'
import { ACTION } from '../controls'
import { useResource } from '../use-resource'
import { BarFrame } from './BarFrame'
import { changesOf, errorsOf, toForm, type BarErrors, type BarForm } from './bar-form'
import { OwnerPinDialog } from './OwnerPinDialog'
import { loadProfile, saveProfile, type Profile, type ProfileChange } from './venue'

const INPUT =
  'min-h-12 w-full min-w-0 rounded-[4px] border-2 border-ink-muted bg-paper px-3 text-ink [font:var(--text-body)] aria-invalid:border-vino disabled:opacity-60'

type FieldProps = {
  name: keyof BarForm
  label: string
  form: BarForm
  errors: BarErrors
  onChange: (name: keyof BarForm, value: string) => void
  type?: string
  maxLength?: number
  placeholder?: string
}

function Field({ name, label, form, errors, onChange, ...input }: FieldProps) {
  const error = errors[name]
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={name} className="[font:var(--text-price)]">
        {label}
      </label>
      <input
        id={name}
        value={form[name]}
        onChange={(event) => onChange(name, event.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className={INPUT}
        {...input}
      />
      {error && (
        <p id={`${name}-error`} className="[font:var(--text-small)] text-vino">
          {error}
        </p>
      )}
    </div>
  )
}

function saveMessage(error: ApiError): string {
  return error.kind === 'invalid' ? 'Revisa los datos del bar.' : error.message
}

function BarFields({ profile, onSaved }: { profile: Profile; onSaved: (next: Profile) => void }) {
  const [form, setForm] = useState(() => toForm(profile))
  const [errors, setErrors] = useState<BarErrors>({})
  const [pending, setPending] = useState<ProfileChange | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [failure, setFailure] = useState('')
  const [sessionEnded, setSessionEnded] = useState(false)

  const change = (name: keyof BarForm, value: string) => {
    setForm((previous) => ({ ...previous, [name]: value }))
    setNotice('')
  }

  const askToSave = () => {
    const found = errorsOf(form)
    setErrors(found)
    setFailure('')
    setNotice('')
    if (Object.keys(found).length > 0) return
    const changes = changesOf(form, profile)
    if (Object.keys(changes).length === 0) setNotice('No hay cambios que guardar.')
    else setPending(changes)
  }

  const save = async (changes: ProfileChange, confirmation: string) => {
    setPending(null)
    setSaving(true)
    try {
      const saved = await saveProfile(changes, confirmation)
      setForm(toForm(saved))
      onSaved(saved)
      setNotice('Cambios guardados.')
    } catch (error) {
      const refused = error as ApiError
      if (refused.kind === 'unauthorized') setSessionEnded(true)
      else setFailure(saveMessage(refused))
    }
    setSaving(false)
  }

  if (sessionEnded) return <Navigate to={LOGIN_ROUTE} replace />

  const shared = { form, errors, onChange: change }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        askToSave()
      }}
      className="flex flex-col gap-5"
    >
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Block id="identidad" title="Identidad">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="name" label="Nombre comercial" maxLength={120} {...shared} />
              <Field name="legal_name" label="Razón social" maxLength={120} {...shared} />
              <Field name="tax_id" label="NIF" maxLength={20} {...shared} />
              <Field name="phone_e164" label="Teléfono" type="tel" maxLength={25} {...shared} />
            </div>
          </Block>
          <Block id="direccion" title="Dirección">
            <Field name="address_line" label="Dirección" maxLength={200} {...shared} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Field name="postal_code" label="Código postal" maxLength={12} {...shared} />
              <Field name="city" label="Ciudad" maxLength={80} {...shared} />
              <label className="flex min-w-0 flex-col gap-2 [font:var(--text-price)]">
                País
                <select
                  value={form.country}
                  onChange={(event) => change('country', event.target.value)}
                  className={INPUT}
                >
                  <option value="ES">España</option>
                </select>
              </label>
            </div>
            <Field
              name="maps_url"
              label="Enlace de Google Maps"
              type="url"
              maxLength={500}
              placeholder="https://maps.app.goo.gl/…"
              {...shared}
            />
          </Block>
          <Block id="redes" title="Redes">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                name="instagram_url"
                label="Instagram"
                type="url"
                maxLength={500}
                placeholder="https://instagram.com/…"
                {...shared}
              />
              <Field
                name="facebook_url"
                label="Facebook"
                type="url"
                maxLength={500}
                placeholder="https://facebook.com/…"
                {...shared}
              />
            </div>
          </Block>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <Block id="region" title="Región e idioma">
            <label className="flex flex-col gap-2 [font:var(--text-price)]">
              Zona horaria
              <select disabled value={profile.timezone} className={INPUT}>
                <option>{profile.timezone}</option>
              </select>
            </label>
            <label className="flex flex-col gap-2 [font:var(--text-price)]">
              Idioma por defecto de la web
              <select
                value={form.default_locale}
                onChange={(event) => change('default_locale', event.target.value)}
                className={INPUT}
              >
                <option value="es">Español</option>
                <option value="gl">Galego</option>
              </select>
            </label>
          </Block>
          <Block id="vista-previa" title="Vista previa · Visítanos">
            <div className="flex flex-col gap-1 border-2 border-ink bg-paper p-4 [font:var(--text-small)] [overflow-wrap:anywhere]">
              <p className="[font:var(--text-heading)] uppercase">{form.name}</p>
              <p>{[form.address_line, form.postal_code, form.city].filter(Boolean).join(', ')}</p>
              <p>{form.phone_e164}</p>
              {form.maps_url.startsWith('https://') && (
                <a
                  href={form.maps_url}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  Cómo llegar
                </a>
              )}
            </div>
          </Block>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-4">
        <p role="status" className="[font:var(--text-small)]">
          {notice}
        </p>
        {failure && (
          <p role="alert" className="[font:var(--text-small)] text-vino">
            {failure}
          </p>
        )}
        <button
          type="submit"
          disabled={saving}
          className={`${ACTION} border-[length:var(--line-hair)] border-ink bg-naranja text-on-naranja shadow-block disabled:opacity-40`}
        >
          Guardar
        </button>
      </div>

      {pending && (
        <OwnerPinDialog
          onConfirmed={(confirmation) => void save(pending, confirmation)}
          onClose={() => setPending(null)}
          onSessionEnded={() => setSessionEnded(true)}
        />
      )}
    </form>
  )
}

/** "Datos del bar": what the public site shows about the bar. Saving asks for the PIN. */
export function BarDataPage() {
  const profile = useResource(loadProfile)

  if (profile.error?.kind === 'unauthorized') return <Navigate to={LOGIN_ROUTE} replace />

  return (
    <BarFrame
      current={BAR_ROUTE}
      eyebrow="Ajustes del bar · se muestran en la web pública y en Visítanos"
      title="Datos del bar"
    >
      {profile.data ? (
        <BarFields profile={profile.data} onSaved={profile.update} />
      ) : profile.error ? (
        <BlockFailure
          error={profile.error}
          forbidden="No tienes permiso para ver los datos del bar."
          onRetry={profile.reload}
        />
      ) : (
        <div role="status" aria-label="Cargando">
          <Skeleton lines={8} />
        </div>
      )}
    </BarFrame>
  )
}
