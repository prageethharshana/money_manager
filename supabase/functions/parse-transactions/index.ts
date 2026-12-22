// parse-transactions: reads a bank statement / SMS / receipt screenshot with Gemini
// and returns validated transactions for the user to review. Nothing is written to
// `transactions` here — the app saves only what the user confirms.
//
// Secrets: GEMINI_API_KEY (required), GEMINI_MODEL (optional).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import { ApiError, corsHeaders, errorResponse, json } from '../_shared/http.ts'
import { generateJson } from './gemini.ts'
import { applyRules, validateRows, type CategoryRef } from './validate.ts'

const MAX_BYTES = 10 * 1024 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function buildSchema(expenseLabels: string[], incomeLabels: string[]) {
  return {
    type: 'object',
    properties: {
      unreadable: {
        type: 'boolean',
        description: 'true if the image is not a bank statement, SMS alert, receipt or similar, or is too blurry to read',
      },
      transactions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            date: { type: 'string', format: 'date', description: 'Transaction date as YYYY-MM-DD' },
            amount: { type: 'number', minimum: 0, description: 'Absolute amount, no currency symbol or sign' },
            type: { type: 'string', enum: ['income', 'expense'] },
            description: { type: 'string', description: 'Transaction text as shown, cleaned up' },
            merchant: { type: ['string', 'null'], description: 'Merchant / payee / payer name, or null' },
            currency: { type: ['string', 'null'], description: 'ISO currency code shown (e.g. LKR, USD), or null' },
            category_name: {
              type: 'string',
              enum: [...new Set([...expenseLabels, ...incomeLabels, 'Uncategorised'])],
            },
            confidence: { type: 'number', minimum: 0, maximum: 1, description: 'How sure you are about this row' },
          },
          required: ['date', 'amount', 'type', 'description', 'category_name', 'confidence'],
        },
      },
    },
    required: ['transactions'],
  }
}

function buildPrompt(today: string, currency: string, expenseLabels: string[], incomeLabels: string[]) {
  return `You extract financial transactions from an image for a personal money manager in Sri Lanka.
The image may be a bank or card statement, a mobile banking screenshot, an SMS alert, or a shop receipt.
Today's date is ${today}. The user's main currency is ${currency}.

Rules:
- Return one item per transaction. For a shop receipt, return ONE expense for the receipt total (not each line item).
- type: money coming in (salary, deposit, credit, refund, interest) = "income"; money going out (purchase, payment, withdrawal, debit, fee, charge) = "expense".
- amount: positive number only. Use the transaction amount, never the running balance.
- date: YYYY-MM-DD. If the year is missing, use the most recent past date that fits (not a future date).
- merchant: the shop / company / person if identifiable, otherwise null.
- category_name: choose exactly one of the user's categories for that type, or "Uncategorised" if none fits.
  Expense categories: ${expenseLabels.join(' | ') || '(none)'}
  Income categories: ${incomeLabels.join(' | ') || '(none)'}
- confidence: 0 to 1. Use below 0.6 when text is hard to read or you are guessing.
- Ignore balances, totals of a statement page, available credit, and ads.
- If the image has no transactions, return an empty list. If it is not a financial document or is unreadable, set unreadable to true.`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: { code: 'bad_request', message: 'Use POST' } }, 405)

  let supabase: ReturnType<typeof createClient> | null = null
  let batchId: string | null = null
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) throw new ApiError('unauthorized', 'Please sign in again.', 401)

    // A client acting as the caller: every query below goes through RLS.
    supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    })
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError || !userData.user) throw new ApiError('unauthorized', 'Please sign in again.', 401)

    const apiKey = Deno.env.get('GEMINI_API_KEY')
    if (!apiKey) throw new ApiError('not_configured', 'AI import is not set up yet: the GEMINI_API_KEY secret is missing.', 500)

    const body = await req.json().catch(() => ({}))
    batchId = typeof body?.batch_id === 'string' && UUID.test(body.batch_id) ? body.batch_id : null
    if (!batchId) throw new ApiError('bad_request', 'Missing batch_id.')

    const { data: batch } = await supabase.from('import_batches').select('*').eq('id', batchId).maybeSingle()
    if (!batch) throw new ApiError('not_found', 'Upload not found.', 404)
    if (!batch.storage_path) throw new ApiError('not_found', 'This screenshot was deleted (images are kept for 30 days). Upload it again.', 404)
    await supabase.from('import_batches').update({ status: 'processing', error: null }).eq('id', batchId)

    const { data: file, error: fileError } = await supabase.storage.from('imports').download(batch.storage_path)
    if (fileError || !file) throw new ApiError('not_found', 'The uploaded image could not be found.', 404)
    if (file.size > MAX_BYTES) throw new ApiError('too_large', 'The image is too large (max 10 MB).', 413)
    const mimeType = file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg'
    const base64 = encodeBase64(new Uint8Array(await file.arrayBuffer()))

    const [{ data: cats }, { data: rules }, { data: profile }] = await Promise.all([
      supabase.from('categories').select('id, name, type, parent_id').eq('archived', false),
      supabase.from('merchant_rules').select('pattern, match_type, category_id'),
      supabase.from('profiles').select('default_currency').maybeSingle(),
    ])
    const nameOf = new Map((cats ?? []).map((c) => [c.id, c.name]))
    const categories: CategoryRef[] = (cats ?? []).map((c) => ({
      id: c.id,
      type: c.type,
      label: c.parent_id ? `${nameOf.get(c.parent_id) ?? ''} > ${c.name}` : c.name,
    }))
    const expenseLabels = categories.filter((c) => c.type === 'expense').map((c) => c.label)
    const incomeLabels = categories.filter((c) => c.type === 'income').map((c) => c.label)

    const now = new Date()
    const today = now.toISOString().slice(0, 10)
    const { json: aiJson, model } = await generateJson({
      apiKey,
      prompt: buildPrompt(today, profile?.default_currency ?? 'LKR', expenseLabels, incomeLabels),
      image: { mimeType, base64 },
      schema: buildSchema(expenseLabels, incomeLabels),
    })

    const unreadable = (aiJson as { unreadable?: unknown })?.unreadable === true
    const { rows, dropped } = validateRows(aiJson, categories, now)
    const finalRows = applyRules(rows, rules ?? [], categories)

    if (finalRows.length === 0) {
      const err = unreadable
        ? new ApiError('unreadable', "This image couldn't be read as a statement, SMS or receipt. Try a clearer screenshot.", 422)
        : new ApiError('no_transactions', 'No transactions were found in this image.', 422)
      await supabase
        .from('import_batches')
        .update({ status: 'failed', error: err.message, raw_response: aiJson as never, transaction_count: 0 })
        .eq('id', batchId)
      throw err
    }

    await supabase
      .from('import_batches')
      .update({ status: 'parsed', raw_response: { model, output: aiJson } as never, transaction_count: finalRows.length })
      .eq('id', batchId)

    return json({ batch_id: batchId, model, transactions: finalRows, dropped })
  } catch (e) {
    if (supabase && batchId && !(e instanceof ApiError && (e.code === 'unreadable' || e.code === 'no_transactions'))) {
      await supabase
        .from('import_batches')
        .update({ status: 'failed', error: e instanceof Error ? e.message : String(e) })
        .eq('id', batchId)
    }
    return errorResponse(e)
  }
})
