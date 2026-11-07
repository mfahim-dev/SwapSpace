import { describe, expect, it } from 'vitest'
import { loginPathFor, safeNextPath } from './redirect'

describe('safeNextPath (prevents open redirects after login)', () => {
  it.each([
    ['/profile', '/profile'],
    ['/listings?page=2', '/listings?page=2'],
    [null, '/'],
    ['', '/'],
    ['https://evil.example/login', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['javascript:alert(1)', '/'],
  ])('%j -> %j', (next, expected) => {
    expect(safeNextPath(next)).toBe(expected)
  })
})

describe('loginPathFor', () => {
  it('remembers where to come back to', () => {
    expect(loginPathFor('/profile')).toBe('/login?next=%2Fprofile')
    expect(loginPathFor('/')).toBe('/login')
  })
})
