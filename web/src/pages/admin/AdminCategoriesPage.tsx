import { createCategory, listCategories, updateCategory, type AdminCategory } from '../../api/admin'
import { AdminHeader, RequireAdmin } from '../../components/admin/AdminShell'
import { ReferenceAdmin, type ReferenceConfig } from '../../components/admin/ReferenceAdmin'
import { useDocumentTitle } from '../../lib/useDocumentTitle'

// ADM-02 Categories: the subjects shared by offers and needs.
const config: ReferenceConfig<AdminCategory> = {
  icon: 'tag',
  noun: 'category',
  loadKey: 'admin-categories',
  load: listCategories,
  create: (input) => createCategory({ ...input, slug: input.slug ?? '', description: input.description ?? undefined }),
  update: updateCategory,
  usage: (c) =>
    `${c.listingCount} ${c.listingCount === 1 ? 'listing' : 'listings'} · ${c.needCount} ${c.needCount === 1 ? 'need' : 'needs'}`,
  hasSlug: true,
  slugOf: (c) => c.slug,
  hideEffect:
    "Students can't choose it for new posts or filter by it any more. Posts that already use it keep it. You can show it again later.",
  emptyText: 'The categories shipped with the app are added by its database migration.',
}

export function AdminCategoriesPage() {
  useDocumentTitle('Admin: categories')
  return (
    <RequireAdmin>
      {() => (
        <div className="container page">
          <AdminHeader intro="Subjects shared by offers and needs. Hidden, never deleted: posts point to them." />
          <ReferenceAdmin config={config} />
        </div>
      )}
    </RequireAdmin>
  )
}
