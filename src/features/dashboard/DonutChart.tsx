export interface DonutSlice {
  id: string
  label: string
  value: number
  color: string
}

const SIZE = 184
const THICKNESS = 26
const R = (SIZE - THICKNESS) / 2
const CIRC = 2 * Math.PI * R
const GAP = 3 // px of surface between slices

/**
 * Lightweight SVG donut (no chart library). Each slice is a stroked arc of one circle;
 * a small gap separates slices. The hole shows the total, or the slice that is
 * hovered / tapped. Slices are listed in the legend below, which carries the figures.
 */
export function DonutChart({
  slices,
  active,
  onActiveChange,
  centerLabel,
  centerValue,
  ariaLabel,
}: {
  slices: DonutSlice[]
  active: string | null
  onActiveChange: (id: string | null) => void
  centerLabel: string
  centerValue: string
  ariaLabel: string
}) {
  const total = slices.reduce((s, x) => s + x.value, 0)
  const gap = slices.length > 1 ? GAP : 0
  let offset = 0

  return (
    <div className="relative mx-auto" style={{ width: SIZE, height: SIZE }}>
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={ariaLabel}
        className="-rotate-90"
        onPointerLeave={(e) => e.pointerType === 'mouse' && onActiveChange(null)}
      >
        <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" strokeWidth={THICKNESS} className="stroke-surface-2" />
        {slices.map((s) => {
          const len = total > 0 ? (s.value / total) * CIRC : 0
          const dash = Math.max(len - gap, 0.5)
          const el = (
            <circle
              key={s.id}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={s.color}
              strokeWidth={active === s.id ? THICKNESS + 6 : THICKNESS}
              strokeDasharray={`${dash} ${CIRC - dash}`}
              strokeDashoffset={-offset}
              opacity={active && active !== s.id ? 0.35 : 1}
              className="cursor-pointer transition-[opacity,stroke-width] duration-150"
              onPointerEnter={(e) => e.pointerType === 'mouse' && onActiveChange(s.id)}
              onClick={() => onActiveChange(active === s.id ? null : s.id)}
            >
              <title>{s.label}</title>
            </circle>
          )
          offset += len
          return el
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-9 text-center">
        <span className="max-w-full truncate text-xs text-muted">{centerLabel}</span>
        <span className="max-w-full truncate text-lg leading-tight font-bold tabular-nums">{centerValue}</span>
      </div>
    </div>
  )
}
