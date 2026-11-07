import { describe, expect, it } from 'vitest'
import {
  EMAIL_ERROR,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  PASSWORD_INVALID_ERROR,
  PASSWORD_SHORT_ERROR,
  validateEmail,
  validatePassword,
} from './validation'

// Security requirements as tests (ISO 27001 A.8.26): each name carries its requirement id.

describe('[SEC] REQ-EMAIL: the email field accepts only a plain address', () => {
  it.each(['ana@praza.es', 'a.b+tag@sub.praza.es', 'ANA@PRAZA.ES', '  ana@praza.es  '])(
    'accepts %j',
    (value) => {
      expect(validateEmail(value)).toEqual({ ok: true })
    },
  )

  it.each([
    ['empty', ''],
    ['blank', '   '],
    ['no at sign', 'not-an-email'],
    ['markup in the domain', 'test@<script>'],
    ['markup in the local part', '<script>alert(1)</script>@praza.es'],
    ['no top-level domain', 'ana@praza'],
    ['single-letter top-level domain', 'ana@praza.e'],
    ['space inside', 'a na@praza.es'],
    ['two at signs', 'a@b@praza.es'],
    ['empty local part', '@praza.es'],
    ['dot run in the domain', 'ana@praza..es'],
    ['dot run in the local part', 'a..na@praza.es'],
    ['null byte', 'ana@praza.es\u0000'],
    ['newline (header injection)', 'ana@praza.es\nBcc: x@y.z'],
    ['tab', 'ana@praza.es\tx'],
    ['trailing newline', 'ana@praza.es\n'],
    ['quote and semicolon', `ana';--@praza.es`],
    ['too long', `${'a'.repeat(MAX_EMAIL_LENGTH)}@praza.es`],
  ])('rejects %s', (_label, value) => {
    expect(validateEmail(value)).toEqual({ ok: false, message: EMAIL_ERROR })
  })

  it('answers every invalid email with the same generic message', () => {
    const messages = new Set(
      ['', 'not-an-email', 'test@<script>', 'ghost@praza.es\u0000'].map((value) => {
        const result = validateEmail(value)
        return result.ok ? '' : result.message
      }),
    )

    expect([...messages]).toEqual([EMAIL_ERROR])
  })

  it('never hints whether an account exists', () => {
    expect(EMAIL_ERROR).not.toMatch(/existe|registrad|usuario|cuenta|not exist|unknown|stack/i)
  })
})

describe('[SEC] REQ-PW: the password field enforces length and clean characters', () => {
  it('requires at least 12 characters', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(12)
    expect(validatePassword('a'.repeat(MIN_PASSWORD_LENGTH - 1))).toEqual({
      ok: false,
      message: PASSWORD_SHORT_ERROR,
    })
    expect(validatePassword('a'.repeat(MIN_PASSWORD_LENGTH))).toEqual({ ok: true })
  })

  it('rejects an empty password with the length message', () => {
    expect(validatePassword('')).toEqual({ ok: false, message: PASSWORD_SHORT_ERROR })
  })

  it('does not trim: spaces count and are kept', () => {
    expect(validatePassword(' '.repeat(MIN_PASSWORD_LENGTH))).toEqual({ ok: true })
  })

  it('accepts a long passphrase with symbols and accents', () => {
    expect(validatePassword('contraseña-Muy-Larga_2026!¿?')).toEqual({ ok: true })
  })

  it.each([
    ['null byte', `${'a'.repeat(MIN_PASSWORD_LENGTH)}\u0000`],
    ['newline', `${'a'.repeat(MIN_PASSWORD_LENGTH)}\n`],
    ['escape character', `${'a'.repeat(MIN_PASSWORD_LENGTH)}\u001b`],
    ['delete character', `${'a'.repeat(MIN_PASSWORD_LENGTH)}\u007f`],
  ])('rejects a %s', (_label, value) => {
    expect(validatePassword(value)).toEqual({ ok: false, message: PASSWORD_INVALID_ERROR })
  })

  it('rejects a password beyond the maximum length', () => {
    expect(validatePassword('a'.repeat(MAX_PASSWORD_LENGTH))).toEqual({ ok: true })
    expect(validatePassword('a'.repeat(MAX_PASSWORD_LENGTH + 1))).toEqual({
      ok: false,
      message: PASSWORD_INVALID_ERROR,
    })
  })

  it('keeps the messages generic: no account or internals hints', () => {
    for (const message of [PASSWORD_SHORT_ERROR, PASSWORD_INVALID_ERROR]) {
      expect(message).not.toMatch(/existe|registrad|usuario|incorrecta|not exist|stack|error:/i)
    }
  })
})
