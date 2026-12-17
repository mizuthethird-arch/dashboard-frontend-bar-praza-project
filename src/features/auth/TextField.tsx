import { useState } from 'react'
import { FIELD, FIELD_INVALID } from './login-views-shared'
import { EyeIcon, EyeOffIcon } from './LoginIcons'

export type TextFieldProps = {
  id: string
  name: string
  type: 'text' | 'email' | 'password'
  autoComplete: 'email' | 'current-password' | 'new-password' | 'name'
  placeholder: string
  label: string
  maxLength: number
  // The value the field starts with. The typed value is read from the form, as for every field.
  defaultValue?: string
  hideLabel?: boolean
  // A password field gets a button that shows or hides what was typed.
  revealable?: boolean
  error?: string
  // The typed value was refused: outlined like an error, with the message told elsewhere.
  invalid?: boolean
  onEdit: () => void
}

// One field with its label and its (generic) error: the error is announced and tied
// to the input, and the typed value is never rendered anywhere else.
export function TextField({
  id,
  name,
  type,
  autoComplete,
  placeholder,
  label,
  maxLength,
  defaultValue,
  hideLabel = false,
  revealable = false,
  error,
  invalid = false,
  onEdit,
}: TextFieldProps) {
  const errorId = `${id}-error`
  const [revealed, setRevealed] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : '[font:var(--text-price)]'}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={revealable && revealed ? 'text' : type}
          autoComplete={autoComplete}
          maxLength={maxLength}
          defaultValue={defaultValue}
          required
          placeholder={placeholder}
          aria-invalid={error || invalid ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={onEdit}
          className={`${FIELD} ${revealable ? 'pr-14' : ''} ${error || invalid ? FIELD_INVALID : ''}`}
        />
        {revealable && (
          <button
            type="button"
            aria-label="Mostrar contraseña"
            aria-pressed={revealed}
            aria-controls={id}
            onClick={() => setRevealed((current) => !current)}
            className="absolute inset-y-0 right-0 flex w-14 items-center justify-center text-ink hover:bg-ink hover:text-paper active:bg-ink active:text-paper focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-ink"
          >
            {revealed ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-vino [font:var(--text-small)]">
          {error}
        </p>
      )}
    </div>
  )
}
