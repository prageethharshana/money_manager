export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

export type ErrorCode =
  | 'bad_request'
  | 'unauthorized'
  | 'not_found'
  | 'not_configured'
  | 'too_large'
  | 'unreadable'
  | 'no_transactions'
  | 'rate_limited'
  | 'ai_error'

export class ApiError extends Error {
  constructor(public code: ErrorCode, message: string, public status = 400) {
    super(message)
  }
}

export function errorResponse(e: unknown): Response {
  if (e instanceof ApiError) return json({ error: { code: e.code, message: e.message } }, e.status)
  console.error(e)
  return json({ error: { code: 'ai_error', message: 'Something went wrong while reading the image. Please try again.' } }, 500)
}
