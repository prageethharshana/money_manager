import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  // Theme switches toggle the `dark` class on <html>.
  const mo = new MutationObserver(onChange)
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => mo.disconnect()
}

/**
 * Resolved value of a CSS custom property, kept in sync with light/dark mode.
 * Needed where colours go into SVG attributes (Recharts), which don't resolve var().
 */
export function useCssVar(name: string): string {
  return useSyncExternalStore(subscribe, () => getComputedStyle(document.documentElement).getPropertyValue(name).trim())
}
