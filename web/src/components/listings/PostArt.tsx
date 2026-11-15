import type { CSSProperties } from 'react'
import { Icon, type IconName } from '../ui/Icon'
import { typeIcon } from './listingDisplay'

// The picture area at the top of a listing or need card when there is no photo (DESIGN.md §7).
// Listings have no photos yet (no image column or upload route in the API), so every card uses
// this art for now. It is decorative only: aria-hidden, no text; the card's text says what the
// post is. Colours are design tokens only, so it works in both themes:
//   offers (items, notes, skills) = the blue tint, needs = the coral tint.
// Each post gets a small, fixed variation (gradient angle, tint strength, icon position) worked
// out from its id, so the same post always looks the same and a row of cards doesn't look stamped.

// One icon per category slug (the 13 starter categories). Categories added later by admins
// fall back to the post's type icon (box / file / lightbulb).
const CATEGORY_ICONS: Record<string, IconName> = {
  programming: 'code',
  databases: 'database',
  'networks-systems': 'network',
  'ai-data-science': 'chart',
  mathematics: 'sigma',
  physics: 'atom',
  'electrical-electronics': 'zap',
  'civil-architecture': 'building',
  'business-economics': 'briefcase',
  'life-sciences': 'leaf',
  'languages-writing': 'pen',
  'design-creative': 'palette',
  general: 'box',
}

function categoryIcon(slug: string | undefined, fallbackType: string): IconName {
  return (slug && CATEGORY_ICONS[slug]) || typeIcon(fallbackType)
}

// A small, stable number from a string (FNV-1a). Not for security, only for variety.
function hash(text: string): number {
  let value = 2166136261
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i)
    value = Math.imul(value, 16777619)
  }
  return value >>> 0
}

interface PostArtProps {
  kind: 'offer' | 'need'
  seed: string // the post's id (or its title for samples that have no id)
  categorySlug?: string
  type: string // listing type, or a need's first desired type: the icon when the category has none
  size?: 'card' | 'thumb' // thumb: the small square in list rows (Exchanges, Home)
}

export function PostArt({ kind, seed, categorySlug, type, size = 'card' }: PostArtProps) {
  const h = hash(seed || 'swapspace')
  const style = {
    '--art-angle': `${h % 360}deg`, // any direction, fixed per post
    '--art-strength': `${4 + ((h >>> 7) % 13)}%`, // 4–16% of the solid colour mixed into the tint
    '--art-x': `${40 + ((h >>> 13) % 9)}%`, // icon a little left of centre…
    '--art-y': `${44 + ((h >>> 17) % 9)}%`, // …and a little above or below it
    '--art-tilt': `${-14 + ((h >>> 21) % 10)}deg`, // the faint copy behind leans a little
  } as CSSProperties
  // The faint copy behind always shows the category. In front: the category icon too, except
  // for digital notes, which show a document, so "Notes" and "Skill or help" in the same
  // category never look alike.
  const ghost = categoryIcon(categorySlug, type)
  const icon: IconName = type === 'digital_resource' ? 'file' : ghost
  return (
    <div
      className={
        size === 'thumb'
          ? `post-art post-art--thumb post-art--${kind}`
          : `listing-card__media post-art post-art--${kind}`
      }
      style={style}
      aria-hidden="true"
    >
      <Icon name={ghost} size={size === 'thumb' ? 64 : 160} strokeWidth={1.25} className="post-art__ghost" />
      <Icon name={icon} size={size === 'thumb' ? 22 : 56} strokeWidth={1.75} className="post-art__icon" />
    </div>
  )
}
