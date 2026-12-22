import { iconFor } from '@/features/categories/icons'

const SIZES = {
  sm: { box: 'size-8 rounded-lg', icon: 'size-4' },
  md: { box: 'size-10 rounded-xl', icon: 'size-5' },
  lg: { box: 'size-12 rounded-2xl', icon: 'size-6' },
} as const

/** Coloured rounded tile with a category/account icon. */
export function IconBadge({
  icon,
  color,
  size = 'md',
}: {
  icon: string | null | undefined
  color: string | null | undefined
  size?: keyof typeof SIZES
}) {
  const Icon = iconFor(icon)
  const c = color ?? '#94a3b8'
  const s = SIZES[size]
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${s.box}`}
      style={{ backgroundColor: `${c}26`, color: c }}
      aria-hidden
    >
      <Icon className={s.icon} />
    </span>
  )
}
