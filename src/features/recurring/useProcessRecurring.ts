import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useUser } from '@/features/auth/useAuth'
import { invalidateMoneyQueries } from '@/features/accounts/api'
import { processRecurring } from '@/features/recurring/api'

const done = new Set<string>()

/** Once per app session (per user): create any due "add automatically" recurring transactions. */
export function useProcessRecurring() {
  const user = useUser()
  const qc = useQueryClient()
  useEffect(() => {
    if (done.has(user.id) || !navigator.onLine) return
    done.add(user.id)
    processRecurring()
      .then((count) => {
        if (count > 0) {
          void qc.invalidateQueries({ queryKey: ['recurring'] })
          void invalidateMoneyQueries(qc)
        }
      })
      .catch((e) => {
        done.delete(user.id)
        console.warn('Could not process recurring transactions', e)
      })
  }, [user.id, qc])
}
