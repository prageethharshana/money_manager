import { Check } from 'lucide-react'
import { COLORS } from '@/features/categories/icons'

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-muted">Colour</span>
      <div className="grid grid-cols-9 gap-2" role="radiogroup" aria-label="Colour">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value === c}
            aria-label={c}
            onClick={() => onChange(c)}
            className="flex aspect-square items-center justify-center rounded-full"
            style={{ backgroundColor: c }}
          >
            {value === c && <Check className="size-4 text-white" strokeWidth={3} aria-hidden />}
          </button>
        ))}
      </div>
    </div>
  )
}
