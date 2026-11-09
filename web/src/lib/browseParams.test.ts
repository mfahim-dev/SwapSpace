import { describe, expect, it } from 'vitest'
import { browseQuery } from '../api/listings'
import { activeFilterCount, hasAnyFilter, parseBrowseParams } from './browseParams'

const parse = (qs: string) => parseBrowseParams(new URLSearchParams(qs))

describe('parseBrowseParams', () => {
  it('gives empty filters for a plain /listings', () => {
    expect(parse('')).toEqual({
      q: undefined,
      category: undefined,
      type: [],
      mode: [],
      availability: [],
      sort: 'newest',
      page: 1,
    })
  })

  it('reads search, category, lists, sort and page from the URL', () => {
    expect(
      parse(
        'q=sql+joins&category=databases&type=skill&mode=free_help,skill_exchange&availability=tue_morning&sort=oldest&page=3',
      ),
    ).toEqual({
      q: 'sql joins',
      category: 'databases',
      type: ['skill'],
      mode: ['free_help', 'skill_exchange'],
      availability: ['tue_morning'],
      sort: 'oldest',
      page: 3,
    })
  })

  it('falls back to safe defaults for a nonsense page number', () => {
    expect(parse('page=abc')).toMatchObject({ page: 1 })
    expect(parse('page=-4')).toMatchObject({ page: 1 })
  })

  it('keeps an unknown sort as-is (the API validates it and the page offers Clear)', () => {
    expect(parse('sort=random')).toMatchObject({ sort: 'random' })
    expect(parse('')).toMatchObject({ sort: 'newest' })
  })
})

describe('browseQuery', () => {
  it('leaves out defaults so URLs stay short', () => {
    expect(browseQuery(parse(''))).toBe('')
    expect(browseQuery(parse('sort=newest&page=1'))).toBe('')
  })

  it('round-trips: parse(browseQuery(x)) gives x back', () => {
    const filters = parse('q=calc&type=physical_resource&mode=lend,swap&page=2&sort=oldest')
    expect(parse(browseQuery(filters))).toEqual(filters)
  })
})

describe('activeFilterCount / hasAnyFilter', () => {
  it('counts switched-on filters (not search or sort)', () => {
    expect(activeFilterCount(parse('category=general&mode=lend,swap&sort=oldest'))).toBe(2)
    expect(hasAnyFilter(parse('q=sql'))).toBe(true)
    expect(hasAnyFilter(parse('sort=oldest&page=2'))).toBe(false)
  })
})
