import { useState } from 'react'
import { initials } from '../../lib/initials'

interface AvatarProps {
  name: string | null | undefined
  // For initials when there is no name yet (an email's local part, or 'S' for "SwapSpace member").
  fallback?: string
  // A signed link from the API, only sent when the viewer may see the photo.
  photoUrl?: string | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
  text?: string // initials already worked out by the caller (the header)
}

// A person's picture: their approved photo, or their initials. Always decorative
// (aria-hidden): the name is written next to it, so screen readers don't hear it twice.
// A link that expired (pages left open for hours) falls back to the initials.
export function Avatar({ name, fallback = 'S', photoUrl, size = 'md', className, text }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const showPhoto = Boolean(photoUrl) && failedUrl !== photoUrl
  const classes = ['avatar', size === 'md' ? null : `avatar--${size}`, showPhoto ? 'avatar--photo' : null, className]
    .filter(Boolean)
    .join(' ')
  return (
    <span className={classes} aria-hidden="true">
      {showPhoto ? (
        <img src={photoUrl!} alt="" loading="lazy" decoding="async" onError={() => setFailedUrl(photoUrl!)} />
      ) : (
        (text ?? initials(name, fallback))
      )}
    </span>
  )
}
