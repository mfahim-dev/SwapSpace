import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '../ui/Icon'

// Your own avatar with a small round pencil on its frame (bottom right), like most profile
// pages. `action` is the pencil: a link to the photo settings, or a button that opens them.
export function EditableAvatar({ children, action }: { children: ReactNode; action: ReactNode }) {
  return (
    <span className="avatar-edit">
      {children}
      {action}
    </span>
  )
}

// The pencil as a link to the photo section of your profile settings (Home, your public profile).
export function EditPhotoLink({ hasPhoto }: { hasPhoto: boolean }) {
  return (
    <Link
      to="/profile#photo"
      className="avatar-edit__button"
      aria-label={hasPhoto ? 'Change your profile photo' : 'Add a profile photo'}
      title={hasPhoto ? 'Change your profile photo' : 'Add a profile photo'}
    >
      <Icon name="edit" size={14} />
    </Link>
  )
}
