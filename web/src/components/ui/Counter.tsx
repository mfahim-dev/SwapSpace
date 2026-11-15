// "12/80" next to a field label; turns red (and tells screen readers) when over the limit.
export function Counter({ length, limit }: { length: number; limit: number }) {
  const over = length > limit
  return (
    <span className={`small ${over ? 'error-text' : 'muted'}`} aria-live={over ? 'polite' : 'off'}>
      {length}/{limit}
      {over && (
        <>
          {' '}
          <span className="visually-hidden">characters, too long</span>
        </>
      )}
    </span>
  )
}
