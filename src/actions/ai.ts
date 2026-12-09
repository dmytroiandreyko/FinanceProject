'use server'

import { z } from 'zod'
import { idSchema } from '../lib/schemas.ts'
import { UserError, guard } from '../server/action-utils.ts'
import { requireProjectAccess } from '../server/access.ts'
import { AiError, askAssistant } from '../server/ai.ts'
import { loadProjectAnalytics } from '../server/analytics.ts'
import { t } from '../server/i18n.ts'

const historySchema = z
  .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(4000) }))
  .min(1)
  .max(20)
  .refine((h) => h[h.length - 1].role === 'user')

// обмеження частоти: не більше 15 запитів на 10 хвилин на користувача (безкоштовні ліміти провайдера невеликі)
const WINDOW_MS = 10 * 60 * 1000
const MAX_REQUESTS = 15
const usage = new Map<string, number[]>()

function takeQuota(userId: string) {
  const now = Date.now()
  const recent = (usage.get(userId) ?? []).filter((ts) => now - ts < WINDOW_MS)
  if (recent.length >= MAX_REQUESTS) return false
  recent.push(now)
  usage.set(userId, recent)
  return true
}

/** Повідомлення AI-помічнику; доступ — як на читання проєкту (власник або аналітик з доступом) */
export async function askAssistantAction(projectId: unknown, history: unknown) {
  return guard(async () => {
    const id = idSchema.parse(projectId)
    const turns = historySchema.parse(history)
    const { user } = await requireProjectAccess(id, 'read')
    if (turns[turns.length - 1].content.length > 1000) throw new UserError(t('ai.err.tooLong'))
    if (!takeQuota(user.id)) throw new UserError(t('ai.err.quota'))
    const a = await loadProjectAnalytics(id)
    try {
      return await askAssistant(a, turns)
    } catch (e) {
      if (e instanceof AiError) throw new UserError(t(e.key))
      throw e
    }
  })
}
