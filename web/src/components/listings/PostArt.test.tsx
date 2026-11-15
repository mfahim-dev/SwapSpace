import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PostArt } from './PostArt'

// The card art is decorative (DESIGN.md §7): hidden from screen readers, the same for the same
// post every time, blue for offers and coral for needs.
describe('PostArt', () => {
  const art = (props: Partial<Parameters<typeof PostArt>[0]> = {}) =>
    render(<PostArt kind="offer" seed="post-1" categorySlug="databases" type="skill" {...props} />).container
      .firstElementChild as HTMLElement

  it('is hidden from screen readers and has no text', () => {
    const element = art()
    expect(element).toHaveAttribute('aria-hidden', 'true')
    expect(element.textContent).toBe('')
  })

  it('looks the same for the same post, and different for another post', () => {
    const style = (seed: string) => art({ seed }).getAttribute('style')
    expect(style('post-1')).toBe(style('post-1'))
    expect(style('post-1')).not.toBe(style('post-2'))
  })

  it('uses the coral need tint for needs and the blue tint for offers', () => {
    expect(art({ kind: 'need' })).toHaveClass('post-art--need')
    expect(art()).toHaveClass('post-art--offer')
  })

  it('draws the category icon, and the type icon for a category it does not know', () => {
    const paths = (slug?: string) => art({ categorySlug: slug }).querySelector('.post-art__icon')!.innerHTML
    expect(paths('databases')).toContain('ellipse') // the database cylinder
    expect(paths('a-new-category')).toBe(paths(undefined)) // falls back to the type icon
    expect(paths('a-new-category')).not.toBe(paths('databases'))
  })
})
