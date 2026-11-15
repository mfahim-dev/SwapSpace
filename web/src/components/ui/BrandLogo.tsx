// The SwapSpace logo (files in public/brand/). Both theme versions are in the page and CSS
// shows the one that matches <html data-theme> (index.css "Brand"), so the right logo is there
// on the very first paint and switches with the theme without any JavaScript.
// Sizes come from the files' own proportions, so nothing shifts while they load.

const LOCKUP_RATIO = 298.9 / 42.6 // wordmark + mark
const MARK_RATIO = 92 / 76 // mark only

interface LogoProps {
  height?: number
  className?: string
  alt?: string // "" when a text label next to it already says SwapSpace
}

export function BrandLockup({ height = 28, className = '', alt = 'SwapSpace' }: LogoProps) {
  const width = Math.round(height * LOCKUP_RATIO)
  return (
    <span className={`brand-logo ${className}`.trim()}>
      <img className="brand-logo__light" src="/brand/lockup.svg" alt={alt} width={width} height={height} />
      <img className="brand-logo__dark" src="/brand/lockup-dark.svg" alt={alt} width={width} height={height} />
    </span>
  )
}

export function BrandMark({ height = 28, className = '', alt = 'SwapSpace' }: LogoProps) {
  const width = Math.round(height * MARK_RATIO)
  return (
    <span className={`brand-logo ${className}`.trim()}>
      <img className="brand-logo__light" src="/brand/mark.svg" alt={alt} width={width} height={height} />
      <img className="brand-logo__dark" src="/brand/mark-dark.svg" alt={alt} width={width} height={height} />
    </span>
  )
}
