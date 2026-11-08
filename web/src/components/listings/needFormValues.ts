// What the need form edits (kept out of NeedForm.tsx so that file only exports components).
export interface NeedFormValues {
  categoryId: string
  title: string
  description: string
  desiredTypes: string[]
  acceptableModes: string[]
  availability: string[]
}

export const EMPTY_NEED_FORM: NeedFormValues = {
  categoryId: '',
  title: '',
  description: '',
  desiredTypes: [],
  acceptableModes: [],
  availability: [],
}
