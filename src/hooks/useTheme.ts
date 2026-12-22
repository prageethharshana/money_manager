import { use } from 'react'
import { ThemeContext } from '@/app/providers/ThemeProvider'

export function useTheme() {
  const ctx = use(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>')
  return ctx
}
