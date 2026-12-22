// cleanup-imports: deletes import screenshots older than 30 days.
// Called once a day by pg_cron with the x-cron-secret header (same vault secret
// as send-notifications). The transactions created from them are not touched.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { ApiError, corsHeaders, errorResponse, json } from '../_shared/http.ts'

const RETENTION_DAYS = 30
const CHUNK = 100

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    })
    const { data: valid } = await admin.rpc('verify_cron_secret', { p_secret: req.headers.get('x-cron-secret') ?? '' })
    if (!valid) throw new ApiError('unauthorized', 'Bad cron secret.', 401)

    const { data: expired, error } = await admin.rpc('expired_import_objects', { p_days: RETENTION_DAYS })
    if (error) throw new ApiError('db_error', error.message, 500)
    const names = (expired ?? []).map((r: { name: string }) => r.name)

    let deleted = 0
    for (let i = 0; i < names.length; i += CHUNK) {
      const chunk = names.slice(i, i + CHUNK)
      const { data: removed, error: rmError } = await admin.storage.from('imports').remove(chunk)
      if (rmError) throw new ApiError('storage_error', rmError.message, 500)
      deleted += removed?.length ?? 0
      await admin.from('import_batches').update({ storage_path: null }).in('storage_path', chunk)
    }
    return json({ deleted })
  } catch (e) {
    return errorResponse(e)
  }
})
