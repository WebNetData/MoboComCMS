import { createHmac } from 'node:crypto'
import { authSecret } from '@/platform/config/env'
import { effectiveBaseUrl, effectiveModel, type AiConfig } from '../domain/ai'
import type { AiCredentialPool } from '../domain/credentials'

/** Private matching key for an effective API configuration. Never include it in a DTO. */
export function aiRouteEvidence(config: AiConfig, pool?: AiCredentialPool | null) {
  const credentials = pool
    ? ['pool', pool.keys.filter(key => key.enabled).map(key => [key.id, key.version])]
    : ['single', config.apiKey]
  return createHmac('sha256', authSecret())
    .update(JSON.stringify(['mobocom-ai-route-evidence-v1', config.provider, effectiveModel(config), effectiveBaseUrl(config), credentials]))
    .digest('hex')
}
