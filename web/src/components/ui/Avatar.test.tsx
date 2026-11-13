import { fireEvent, render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Avatar } from './Avatar'

describe('Avatar', () => {
  it('shows initials when there is no photo (hidden from screen readers: the name is next to it)', () => {
    const { container } = render(<Avatar name="Sara Khan" size="lg" />)
    const avatar = container.firstElementChild!
    expect(avatar).toHaveTextContent('SK')
    expect(avatar).toHaveAttribute('aria-hidden', 'true')
    expect(avatar).toHaveClass('avatar', 'avatar--lg')
  })

  it('shows the photo when the API sent one', () => {
    const { container } = render(<Avatar name="Sara Khan" photoUrl="https://signed.example/p.webp" />)
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://signed.example/p.webp')
    expect(container.firstElementChild).toHaveClass('avatar--photo')
  })

  it('falls back to initials when the link stopped working (expired)', () => {
    const { container } = render(<Avatar name="Sara Khan" photoUrl="https://signed.example/old.webp" />)
    fireEvent.error(container.querySelector('img')!)
    expect(container.querySelector('img')).toBeNull()
    expect(container.firstElementChild).toHaveTextContent('SK')
  })
})
