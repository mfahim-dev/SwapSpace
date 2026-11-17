import { beforeEach, describe, expect, it } from 'vitest'
import { authStorage, rememberMe, setRememberMe } from './authStorage'

const KEY = 'sb-test-auth-token'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('authStorage ("Keep me signed in")', () => {
  it('keeps the session in localStorage by default', () => {
    expect(rememberMe()).toBe(true)
    authStorage.setItem(KEY, 'token')
    expect(localStorage.getItem(KEY)).toBe('token')
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })

  it('keeps it only for this tab when the student unticks the box', () => {
    setRememberMe(false)
    authStorage.setItem(KEY, 'token')
    expect(sessionStorage.getItem(KEY)).toBe('token')
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(authStorage.getItem(KEY)).toBe('token')
  })

  it('moves the session and leaves no copy behind when the choice changes', () => {
    authStorage.setItem(KEY, 'old')
    setRememberMe(false)
    authStorage.setItem(KEY, 'refreshed')
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(sessionStorage.getItem(KEY)).toBe('refreshed')

    setRememberMe(true)
    authStorage.setItem(KEY, 'again')
    expect(sessionStorage.getItem(KEY)).toBeNull()
    expect(localStorage.getItem(KEY)).toBe('again')
  })

  it('clears both places on sign-out', () => {
    localStorage.setItem(KEY, 'a')
    sessionStorage.setItem(KEY, 'b')
    authStorage.removeItem(KEY)
    expect(authStorage.getItem(KEY)).toBeNull()
  })

  it('remembers the choice for the next visit, and ticking it again forgets it', () => {
    setRememberMe(false)
    expect(rememberMe()).toBe(false)
    setRememberMe(true)
    expect(rememberMe()).toBe(true)
    expect(localStorage.getItem('swapspace-remember-me')).toBeNull()
  })
})
