import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { MailCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { AuthLayout } from '@/features/auth/AuthLayout'
import { authErrorMessage, MIN_PASSWORD_LENGTH } from '@/features/auth/errors'
import { TextField } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Alert } from '@/components/ui/Alert'

export function SignUpPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false)

  const passwordTooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH
  const mismatch = confirm.length > 0 && confirm !== password

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (password.length < MIN_PASSWORD_LENGTH || password !== confirm) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: name.trim() },
        emailRedirectTo: window.location.origin,
      },
    })
    setBusy(false)
    if (error) return setError(authErrorMessage(error))
    // With "Confirm email" on, there is no session until the link is clicked.
    if (!data.session) setAwaitingConfirmation(true)
  }

  if (awaitingConfirmation) {
    return (
      <AuthLayout title="Check your email">
        <div className="flex flex-col items-center gap-4 text-center">
          <MailCheck className="size-12 text-brand" aria-hidden />
          <p className="text-muted">
            We sent a confirmation link to <span className="font-semibold text-fg">{email}</span>. Open it, then come back
            here and sign in.
          </p>
          <Link to="/login" className="font-semibold text-brand">
            Back to sign in
          </Link>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Create account" subtitle="Your data stays private to you">
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={passwordTooShort ? `At least ${MIN_PASSWORD_LENGTH} characters` : undefined}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        />
        <TextField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={mismatch ? 'Passwords do not match' : undefined}
        />
        <Button
          type="submit"
          block
          loading={busy}
          disabled={!email || password.length < MIN_PASSWORD_LENGTH || password !== confirm}
        >
          Create account
        </Button>
      </form>
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-brand">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
