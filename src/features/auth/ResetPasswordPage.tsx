import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/useAuth'
import { AuthLayout } from '@/features/auth/AuthLayout'
import { authErrorMessage, MIN_PASSWORD_LENGTH } from '@/features/auth/errors'
import { TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'
import { SplashScreen } from '@/components/ui/SplashScreen'

/** Landing page of the emailed reset link: the link signs the user in, then they choose a new password. */
export function ResetPasswordPage() {
  const { session, loading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (loading) return <SplashScreen />

  if (!session) {
    return (
      <AuthLayout title="Link expired">
        <Alert tone="error">This reset link is invalid or has expired. Please request a new one.</Alert>
        <p className="mt-6 text-center">
          <Link to="/forgot-password" className="font-semibold text-brand">
            Request a new link
          </Link>
        </p>
      </AuthLayout>
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (password.length < MIN_PASSWORD_LENGTH || password !== confirm) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(authErrorMessage(error))
    else navigate('/', { replace: true })
  }

  return (
    <AuthLayout title="Choose a new password">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        />
        <TextField
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={confirm && confirm !== password ? 'Passwords do not match' : undefined}
        />
        <Button type="submit" block loading={busy} disabled={password.length < MIN_PASSWORD_LENGTH || password !== confirm}>
          Save password
        </Button>
      </form>
    </AuthLayout>
  )
}
