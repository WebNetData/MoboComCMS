/** Public server address for other modules; provider and credential implementations remain private. */
export { generate, getAiConfig, publicAiReady, AiError } from './client'
export type { Prompt, AiConfig } from '../domain/ai'
export type { AiPurpose } from '../domain/routing'

export { supportOutcome } from './telemetry'
export { formatOutcome } from './telemetry'
export type { AiOutcome } from '../domain/telemetry'
export { economyReady as freeGenerationReady } from './economy'

import { DEFAULT_AI, type Prompt } from '../domain/ai'
import type { AiPurpose } from '../domain/routing'
import { generateApi } from './client'

/** Force the approved economy sources and their fail-closed routing for a bounded operation. */
export function generateWithoutPaidFallback(prompt: Prompt, purpose: AiPurpose, signal?: AbortSignal) {
  return generateApi(prompt, { ...DEFAULT_AI, provider: 'economy' }, { purpose, signal })
}
