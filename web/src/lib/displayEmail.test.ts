import { describe, expect, it } from 'vitest'
import { displayEmail, emailName } from './displayEmail'

describe('displayEmail', () => {
  it.each([
    ['sp24-bcs-084@cuiatd.edu.pk', 'SP24-BCS-084@cuiatd.edu.pk'],
    ['fa22-bse-012@cuiatd.edu.pk', 'FA22-BSE-012@cuiatd.edu.pk'],
    ['SP24-BCS-084@CUIATD.EDU.PK', 'SP24-BCS-084@cuiatd.edu.pk'],
    ['ali.khan@cuiatd.edu.pk', 'ali.khan@cuiatd.edu.pk'], // a name, not a registration number
    ['sara.test@cuiatd.edu.pk', 'sara.test@cuiatd.edu.pk'],
    ['not-an-email', 'not-an-email'],
  ])('%s -> %s', (input, expected) => {
    expect(displayEmail(input)).toBe(expected)
  })

  it('gives a short name for people without a display name yet', () => {
    expect(emailName('sp24-bcs-084@cuiatd.edu.pk')).toBe('SP24-BCS-084')
  })
})
