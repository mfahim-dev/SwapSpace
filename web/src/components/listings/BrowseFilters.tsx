import type { BrowseFilters as Filters, ListingMeta } from '../../api/listings'
import { ChoiceGroup } from '../ui/ChoiceGroup'
import { Icon } from '../ui/Icon'
import { SelectMenu } from '../ui/SelectMenu'
import { AvailabilityGrid } from './AvailabilityGrid'
import { typeIcon } from './listingDisplay'

interface BrowseFiltersProps {
  id: string
  meta: ListingMeta
  filters: Filters
  typeLegend?: string // "Type" for listings, "Looking for" for needs
  open: boolean // only matters below the desktop breakpoint (CSS shows it always on desktop)
  onChange: (changes: Partial<Filters>) => void
  onClear: () => void
}

// Used only if an older API doesn't send `sorts` yet.
const FALLBACK_SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
]

// The filter panel of the browse page. Every control changes the URL straight away
// (the page reloads results); all labels and rules come from the API.
export function BrowseFilters({ id, meta, filters, typeLegend = 'Type', open, onChange, onClear }: BrowseFiltersProps) {
  const { options, categories } = meta

  // Only show exchange modes that fit the chosen types (from the API's rules), so nobody
  // filters for "lend" + "skill" and wonders why nothing comes back.
  const chosenTypes = options.types.filter((t) => filters.type.includes(t.value))
  const allowedModes = chosenTypes.length > 0 ? new Set(chosenTypes.flatMap((t) => t.allowedExchangeModes)) : null
  const modes = options.exchangeModes.filter((m) => !allowedModes || allowedModes.has(m.value))

  function changeTypes(type: string[]) {
    const rules = options.types.filter((t) => type.includes(t.value))
    const allowed = rules.length > 0 ? new Set(rules.flatMap((t) => t.allowedExchangeModes)) : null
    // Drop chosen modes that no longer fit (same idea as the create form).
    onChange({ type, mode: filters.mode.filter((m) => !allowed || allowed.has(m)) })
  }

  return (
    <aside id={id} className={`browse-filters card${open ? ' is-open' : ''}`} aria-label="Filters">
      <div className="browse-filters__head">
        <h2 className="browse-filters__title">
          <Icon name="filter" size={18} /> Filters
        </h2>
        <button type="button" className="link-button small" onClick={onClear}>
          Clear all
        </button>
      </div>

      <SelectMenu
        label="Category"
        placeholder="All categories"
        options={[
          { value: '', label: 'All categories', description: null },
          ...categories.map((c) => ({ value: c.slug, label: c.name, description: c.description })),
        ]}
        value={filters.category ?? ''}
        onChange={(category) => onChange({ category: category || undefined })}
      />

      <ChoiceGroup
        legend={typeLegend}
        name="type"
        multiple
        choices={options.types.map((t) => ({ value: t.value, label: t.label, icon: typeIcon(t.value) }))}
        value={filters.type}
        onChange={changeTypes}
      />

      <ChoiceGroup
        legend="Exchange"
        name="mode"
        multiple
        choices={modes.map((m) => ({ value: m.value, label: m.label }))}
        value={filters.mode.filter((m) => modes.some((option) => option.value === m))}
        onChange={(mode) => onChange({ mode })}
      />

      <details className="browse-filters__when" open={filters.availability.length > 0 || undefined}>
        <summary>
          <Icon name="clock" size={16} /> Free at certain times
          {filters.availability.length > 0 && <span className="badge badge--info">{filters.availability.length}</span>}
        </summary>
        <AvailabilityGrid
          legend="When do you need it?"
          hint="Shows listings whose owner is usually free at any of the chosen times."
          emptyText="Nothing chosen: any time."
          options={options}
          value={filters.availability}
          onChange={(availability) => onChange({ availability })}
        />
      </details>

      <SelectMenu
        label="Sort"
        placeholder="Newest first"
        options={options.sorts ?? FALLBACK_SORTS}
        value={filters.sort}
        onChange={(sort) => onChange({ sort })}
      />
    </aside>
  )
}
