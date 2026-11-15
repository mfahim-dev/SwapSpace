import { createSpot, listSpots, updateSpot, type AdminSpot } from '../../api/admin'
import { AdminHeader, RequireAdmin } from '../../components/admin/AdminShell'
import { ReferenceAdmin, type ReferenceConfig } from '../../components/admin/ReferenceAdmin'
import { useDocumentTitle } from '../../lib/useDocumentTitle'

// ADM-03 Campus spots: the real, public places students meet. Never invented.
const config: ReferenceConfig<AdminSpot> = {
  icon: 'mapPin',
  noun: 'campus spot',
  loadKey: 'admin-spots',
  load: listSpots,
  create: (input) => createSpot({ ...input, description: input.description ?? undefined }),
  update: updateSpot,
  usage: (s) => `Used for ${s.meetingCount} ${s.meetingCount === 1 ? 'meeting' : 'meetings'}`,
  hasSlug: false,
  hideEffect:
    'It disappears from the meeting picker. Meetings already planned there keep showing it. You can show it again later.',
  emptyText: 'Add real, busy public places on campus, like a library entrance or the cafeteria.',
}

export function AdminSpotsPage() {
  useDocumentTitle('Admin: campus spots')
  return (
    <RequireAdmin>
      {() => (
        <div className="container page">
          <AdminHeader intro="Real public places where students meet. Include the campus in the name, e.g. “Library entrance (Dhamtour)”." />
          <ReferenceAdmin config={config} />
        </div>
      )}
    </RequireAdmin>
  )
}
