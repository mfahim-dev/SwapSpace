import { createProgramme, listProgrammes, updateProgramme, type AdminProgramme } from '../../api/admin'
import { AdminHeader, RequireAdmin } from '../../components/admin/AdminShell'
import { ReferenceAdmin, type ReferenceConfig } from '../../components/admin/ReferenceAdmin'
import { useDocumentTitle } from '../../lib/useDocumentTitle'

// ADM-05 Programmes: the degree programmes students pick on their profile. Added by admins
// from the university's real list (never invented, never seeded).
const config: ReferenceConfig<AdminProgramme> = {
  icon: 'book',
  noun: 'programme',
  loadKey: 'admin-programmes',
  load: listProgrammes,
  // The shared form calls the set-once key "slug"; for programmes it is the code.
  create: (input) =>
    createProgramme({ code: input.slug ?? '', name: input.name, sortOrder: input.sortOrder, note: input.note }),
  update: (id, input) =>
    updateProgramme(id, { name: input.name, sortOrder: input.sortOrder, isActive: input.isActive, note: input.note }),
  usage: (p) => `Chosen by ${p.profileCount} ${p.profileCount === 1 ? 'student' : 'students'}`,
  hasSlug: true,
  slugOf: (p) => p.code,
  keyLabel: 'Code',
  keyHint: 'As in registration numbers: BCS in SP24-BCS-084. 2 to 6 letters. It can’t be changed later.',
  hasDescription: false,
  hideEffect:
    'Students can’t choose it any more. Students who already chose it keep it until they change it. You can show it again later.',
  emptyText:
    'Add the university’s programmes with the code used in registration numbers. Students with that code get it suggested on their profile.',
}

export function AdminProgrammesPage() {
  useDocumentTitle('Admin: programmes')
  return (
    <RequireAdmin>
      {() => (
        <div className="container page">
          <AdminHeader intro="Degree programmes for student profiles, e.g. BCS “BS Computer Science”. Hidden, never deleted." />
          <ReferenceAdmin config={config} />
        </div>
      )}
    </RequireAdmin>
  )
}
