// What the listing form edits. Kept out of ListingForm.tsx so that file only exports
// components (React fast refresh can then reload it in place while developing).
export interface ListingFormValues {
  type: string
  categoryId: string
  title: string
  description: string
  exchangeModes: string[]
  condition: string // '' = none
  availability: string[]
  rightsDeclaration: boolean
}

export const EMPTY_LISTING_FORM: ListingFormValues = {
  type: '',
  categoryId: '',
  title: '',
  description: '',
  exchangeModes: [],
  condition: '',
  availability: [],
  rightsDeclaration: false,
}
