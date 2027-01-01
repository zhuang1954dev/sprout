import type { Band } from './useLineSync'

/** 目前這一行的淡底色，放在捲動區中、不擋點擊 */
export function LineBand({ band }: { band: Band | null | undefined }) {
  if (!band) return null
  return <div aria-hidden data-line-band className="pointer-events-none absolute inset-x-0 bg-accent-tint" style={band} />
}
