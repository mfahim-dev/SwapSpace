import { useEffect } from 'react'

// Every page gets its own browser-tab title. Screen readers announce it, and it helps
// people with many tabs open.
export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · SwapSpace` : 'SwapSpace'
  }, [title])
}
