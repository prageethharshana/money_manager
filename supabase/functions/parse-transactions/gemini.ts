import { ApiError } from '../_shared/http.ts'

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models'

/** Model to try first comes from the GEMINI_MODEL secret; the rest are fallbacks if a model ID is retired. */
export function modelCandidates(): string[] {
  const configured = Deno.env.get('GEMINI_MODEL')?.trim()
  return [...new Set([configured, 'gemini-3.8-flash', 'gemini-3.6-flash'].filter((m): m is string => !!m))]
}

interface GeminiRequest {
  apiKey: string
  prompt: string
  image: { mimeType: string; base64: string }
  schema: Record<string, unknown>
}

/**
 * Calls generateContent with a JSON response schema and returns the parsed JSON.
 * Google's docs show two spellings of the structured-output config, so if the
 * first is rejected as an invalid argument the alternative is tried.
 */
export async function generateJson({ apiKey, prompt, image, schema }: GeminiRequest): Promise<{ json: unknown; model: string }> {
  const configs = [
    { responseMimeType: 'application/json', responseJsonSchema: schema },
    { responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema } } },
  ]
  let lastError: unknown
  for (const model of modelCandidates()) {
    for (const generationConfig of configs) {
      const res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [{ text: prompt }, { inlineData: { mimeType: image.mimeType, data: image.base64 } }],
            },
          ],
          generationConfig,
        }),
      })

      if (res.ok) {
        const body = await res.json()
        const candidate = body?.candidates?.[0]
        const text: string = (candidate?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
        if (!text) {
          const reason = candidate?.finishReason ?? body?.promptFeedback?.blockReason ?? 'empty response'
          throw new ApiError('unreadable', `The AI could not read this image (${reason}).`, 422)
        }
        try {
          return { json: JSON.parse(text), model }
        } catch {
          throw new ApiError('ai_error', 'The AI returned an invalid response. Please try again.', 502)
        }
      }

      const errText = await res.text()
      lastError = `${res.status} ${errText.slice(0, 500)}`
      if (res.status === 429) {
        throw new ApiError('rate_limited', 'The AI usage limit has been reached. Please wait a minute (or until tomorrow for the daily limit) and try again.', 429)
      }
      if (res.status === 401 || res.status === 403) {
        throw new ApiError('not_configured', 'The Gemini API key was rejected. Check the GEMINI_API_KEY secret.', 500)
      }
      if (res.status === 404) break // model not available: next model
      if (res.status === 400 && /unknown name|invalid json payload|cannot find field/i.test(errText)) continue // other config spelling
      if (res.status >= 500) throw new ApiError('ai_error', 'The AI service is temporarily unavailable. Please try again shortly.', 503)
      throw new ApiError('ai_error', 'The AI could not process this image.', 502)
    }
  }
  console.error('Gemini failed for all models/configs:', lastError)
  throw new ApiError('ai_error', 'No available Gemini model accepted the request. Set the GEMINI_MODEL secret to a current model ID.', 502)
}
