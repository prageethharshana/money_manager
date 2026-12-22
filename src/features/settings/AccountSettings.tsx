import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useUser } from '@/features/auth/useAuth'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'

export function AccountSettings() {
  const user = useUser()
  const [busy, setBusy] = useState(false)

  async function signOut() {
    setBusy(true)
    await supabase.auth.signOut()
    // AuthProvider clears cached data; RequireAuth redirects to /login.
  }

  return (
    <Card title="Signed in as">
      <p className="mb-4 truncate font-medium">{user.email}</p>
      <Button variant="danger" block loading={busy} onClick={signOut}>
        <LogOut className="size-5" aria-hidden />
        Sign out
      </Button>
    </Card>
  )
}
