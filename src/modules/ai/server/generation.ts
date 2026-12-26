/** Public server address for other modules; provider and credential implementations remain private. */
export { generate, getAiConfig, publicAiReady, AiError } from './client'
export type { Prompt, AiConfig } from '../domain/ai'
export type { AiPurpose } from '../domain/routing'

export { supportOutcome } from './telemetry'
export { formatOutcome } from './telemetry'
export type { AiOutcome } from '../domain/telemetry'
import { economyReady, EconomyExhausted } from './economy'

import { DEFAULT_AI, type Prompt } from '../domain/ai'
import type { AiPurpose } from '../domain/routing'
import { configuredTranslation, generateApi, publicAiReady } from './client'

export const freeGenerationReady = () => economyReady('translation')
export const backgroundGenerationReady = async () => await freeGenerationReady() || publicAiReady('translation')

export async function generateBackgroundCopy(prompt: Prompt, signal: AbortSignal, beforeFallback: () => Promise<void>) {
  signal.throwIfAborted()
  if (await freeGenerationReady()) {
    try { return await generateWithoutPaidFallback(prompt, 'translation', signal) }
    catch (error) {
      if (!(error instanceof EconomyExhausted)) throw error
    }
  }
  signal.throwIfAborted()
  await beforeFallback()
  signal.throwIfAborted()
  return configuredTranslation(prompt, signal)
}

/** Force the approved economy sources and their fail-closed routing for a bounded operation. */
export function generateWithoutPaidFallback(prompt: Prompt, purpose: AiPurpose, signal?: AbortSignal) {
  return generateApi(prompt, { ...DEFAULT_AI, provider: 'economy' }, { purpose, signal })
}
