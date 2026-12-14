import { describe, expect, it } from 'vitest'
import { BILL, COMP, PAN_ID, PULPO_ID, VINO_ID } from '../../../test/bill-api'
import {
  accountLabel,
  accountTotal,
  compableLines,
  equalPreview,
  euros,
  groupsFrom,
  parsePercent,
  partLabel,
  refundable,
  refundRefusalText,
  refusalText,
  unitsOf,
} from './bill-form'

describe('euros', () => {
  it('shows cents with a comma and the euro sign', () => {
    expect(euros(3650)).toBe('36,50 €')
    expect(euros(5)).toBe('0,05 €')
  })
})

describe('refusalText', () => {
  it('has words for the refusals of the API', () => {
    for (const code of [
      'split_in_progress',
      'split_open',
      'part_paid',
      'no_open_shift',
      'not_found',
      'order_total_unavailable',
      'validation_error',
    ]) {
      expect(refusalText(code)).not.toBe(refusalText('something_else'))
    }
  })

  it('has generic words for a code it does not know', () => {
    expect(refusalText('weird')).toBe('No se pudo hacer. Inténtalo de nuevo.')
  })
})

describe('labels', () => {
  it('names accounts A, B, C', () => {
    expect([0, 1, 2].map(accountLabel)).toEqual(['Cuenta A', 'Cuenta B', 'Cuenta C'])
  })

  it('names a part by its label or its position', () => {
    expect(partLabel({ position: 2, label: null })).toBe('Parte 2')
    expect(partLabel({ position: 1, label: 'Cuenta A' })).toBe('Cuenta A')
  })
})

describe('equalPreview', () => {
  it('gives what each pays and the extra cents of the first part', () => {
    expect(equalPreview(3650, 4)).toEqual({ each: 912, extra: 2 })
    expect(equalPreview(3600, 4)).toEqual({ each: 900, extra: 0 })
  })
})

describe('split by dishes', () => {
  const units = unitsOf(BILL.items)

  it('makes one unit for each unit of each line', () => {
    expect(units.map((unit) => unit.line_id)).toEqual([PULPO_ID, VINO_ID, VINO_ID, PAN_ID])
    expect(new Set(units.map((unit) => unit.key)).size).toBe(4)
  })

  it('groups the units by account, counting each line', () => {
    expect(groupsFrom(units, [0, 0, 1, 1], 2)).toEqual([
      {
        label: 'Cuenta A',
        lines: [
          { line_id: PULPO_ID, qty: 1 },
          { line_id: VINO_ID, qty: 1 },
        ],
      },
      {
        label: 'Cuenta B',
        lines: [
          { line_id: VINO_ID, qty: 1 },
          { line_id: PAN_ID, qty: 1 },
        ],
      },
    ])
  })

  it('leaves an account without units with no lines', () => {
    expect(groupsFrom(units, [0, 0, 0, 0], 2)[1]?.lines).toEqual([])
  })

  it('adds up what an account costs', () => {
    expect(accountTotal(units, [0, 0, 1, 1], 0)).toBe(2250)
    expect(accountTotal(units, [0, 0, 1, 1], 1)).toBe(500)
  })
})

describe('compableLines', () => {
  it('lists every line with all its units when nothing was comped', () => {
    expect(compableLines(BILL).map((line) => line.left)).toEqual([1, 2, 1])
  })

  it('takes away the units comped before and hides the lines with none left', () => {
    const bill = {
      ...BILL,
      comps: [
        {
          ...COMP,
          kind: 'lines' as const,
          lines: [
            { line_id: VINO_ID, qty: 1 },
            { line_id: PAN_ID, qty: 1 },
          ],
        },
      ],
    }
    expect(compableLines(bill).map((line) => [line.id, line.left])).toEqual([
      [PULPO_ID, 1],
      [VINO_ID, 1],
    ])
  })

  it('ignores comps of other kinds', () => {
    expect(compableLines({ ...BILL, comps: [COMP] }).map((line) => line.left)).toEqual([1, 2, 1])
  })
})

describe('parsePercent', () => {
  it.each([
    ['10', 10],
    ['100', 100],
    [' 5 ', 5],
    ['1', 1],
  ])('reads %s', (text, value) => {
    expect(parsePercent(text)).toBe(value)
  })

  it.each(['0', '101', '', '1.5', 'diez', '-5', '1000'])('refuses %s', (text) => {
    expect(parsePercent(text)).toBeNull()
  })
})

describe('refundRefusalText', () => {
  it('has words for the refusals of a refund', () => {
    const texts = ['forbidden', 'reauth_required', 'not_found', 'validation_error'].map(
      refundRefusalText,
    )
    expect(new Set(texts).size).toBe(4)
    expect(refundRefusalText('reauth_required')).toContain('contraseña')
  })

  it('has generic words for a code it does not know', () => {
    expect(refundRefusalText('boom')).toBe('No se pudo hacer. Inténtalo de nuevo.')
  })
})

describe('refundable', () => {
  it('is what was paid minus what was refunded', () => {
    expect(refundable({ amount_cents: 2000, refunded_cents: 500 })).toBe(1500)
    expect(refundable({ amount_cents: 2000, refunded_cents: 2000 })).toBe(0)
  })
})
