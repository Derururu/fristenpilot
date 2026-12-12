import { analyzeLetter } from './extract'
import type { Analysis } from './types'

/**
 * Optional LLM integration point.
 *
 * FristenPilot works fully offline with the local rule-based extractor in
 * `extract.ts` — no API key is required for the complete demo.
 *
 * To plug in an LLM later:
 *   1. Copy `.env.example` to `.env.local` and set VITE_LLM_API_KEY
 *      (and optionally VITE_LLM_ENDPOINT / VITE_LLM_MODEL).
 *      On AWS Amplify, set the same variables in the app's environment
 *      settings instead of committing them.
 *   2. Implement `callLLM()` below: send the letter text to your provider,
 *      ask for structured JSON matching the `Analysis` shape, and — this is
 *      the important part — validate every returned extraction by checking
 *      `text.slice(start, end) === excerpt` before trusting it. Discard or
 *      flag anything that does not verify against the original letter.
 *   3. Prefer a small backend proxy (e.g. an Amplify Function / Lambda) so
 *      the API key is not shipped to the browser. A VITE_* variable is
 *      embedded in the client bundle and is visible to anyone.
 *
 * Until a provider is implemented, `analyzeWithFallback()` always returns
 * the local analysis, whether or not a key is configured.
 */

export interface LLMConfig {
  apiKey?: string
  endpoint?: string
  model?: string
  isConfigured: boolean
}

export function getLLMConfig(env: Record<string, string | undefined> = import.meta.env): LLMConfig {
  const apiKey = env.VITE_LLM_API_KEY?.trim() || undefined
  return {
    apiKey,
    endpoint: env.VITE_LLM_ENDPOINT?.trim() || undefined,
    model: env.VITE_LLM_MODEL?.trim() || undefined,
    isConfigured: Boolean(apiKey),
  }
}

export interface LLMProvider {
  name: string
  isConfigured(): boolean
  /** Return an Analysis, or null to fall back to local extraction. */
  analyze(text: string): Promise<Analysis | null>
}

/** Stub provider: intentionally makes no network call. */
export const stubLLMProvider: LLMProvider = {
  name: 'stub (local extraction only)',
  isConfigured: () => getLLMConfig().isConfigured,
  async analyze(): Promise<Analysis | null> {
    // TODO: implement your provider call here (see file header).
    // Returning null makes analyzeWithFallback() use local extraction.
    return null
  },
}

export interface AnalysisResult {
  analysis: Analysis
  source: 'local' | 'llm'
  note?: string
}

export async function analyzeWithFallback(
  text: string,
  provider: LLMProvider = stubLLMProvider,
  now: Date = new Date(),
): Promise<AnalysisResult> {
  if (provider.isConfigured()) {
    try {
      const llmResult = await provider.analyze(text)
      if (llmResult) return { analysis: llmResult, source: 'llm' }
      return {
        analysis: analyzeLetter(text, now),
        source: 'local',
        note: 'LLM provider is a stub — local extraction was used. No data left this device.',
      }
    } catch {
      return {
        analysis: analyzeLetter(text, now),
        source: 'local',
        note: 'LLM call failed — local extraction was used instead.',
      }
    }
  }
  return { analysis: analyzeLetter(text, now), source: 'local' }
}
