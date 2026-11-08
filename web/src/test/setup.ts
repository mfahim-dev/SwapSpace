import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// findBy* waits up to 3 s (default 1 s): screens here load two things in a row (options,
// then data), and CI machines are slower than a laptop. Real failures still fail, just later.
configure({ asyncUtilTimeout: 3000 })

// Remove rendered components after each test so tests don't affect each other.
afterEach(() => {
  cleanup()
})

// jsdom (the fake browser tests run in) has <dialog> but not its methods. Minimal
// stand-ins: open/close toggle the `open` attribute, which is what real browsers do.
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}
