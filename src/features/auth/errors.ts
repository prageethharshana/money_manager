/** Turns Supabase auth errors into plain-English messages. */
export function authErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error)
  const lower = msg.toLowerCase()
  if (lower.includes('invalid login credentials')) return 'Wrong email or password.'
  if (lower.includes('email not confirmed')) return 'Please confirm your email first — check your inbox for the link.'
  if (lower.includes('user already registered')) return 'An account with this email already exists. Try signing in.'
  if (lower.includes('rate limit') || lower.includes('too many')) return 'Too many attempts. Please wait a minute and try again.'
  if (lower.includes('signups not allowed') || lower.includes('signup is disabled')) return 'New sign-ups are turned off for this app.'
  if (lower.includes('failed to fetch') || lower.includes('network')) return 'No connection. Check your internet and try again.'
  if (lower.includes('password')) return msg
  return msg || 'Something went wrong. Please try again.'
}

export const MIN_PASSWORD_LENGTH = 8
