import 'server-only'
import { z } from 'zod'
import type { ActionState } from '../lib/action-state.ts'
import { formToObject } from '../lib/schemas.ts'
import { AccessError } from './auth.ts'

export class UserError extends Error {}

/**
 * Обгортка для Server Functions форм: валідує FormData через Zod і перетворює
 * очікувані помилки на зрозумілий стан форми замість 500.
 */
export function formAction<S extends z.ZodType>(
  schema: S,
  handler: (data: z.output<S>) => Promise<ActionState | void>,
) {
  return async (_prev: ActionState, formData: FormData): Promise<ActionState> => {
    const values = formToObject(formData)
    delete values.password
    delete values.confirm
    const parsed = schema.safeParse(formToObject(formData))
    if (!parsed.success) {
      return {
        error: 'Перевірте правильність заповнення форми',
        fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
        values,
      }
    }
    try {
      return (await handler(parsed.data)) ?? { ok: true }
    } catch (e) {
      return { error: toMessage(e), values }
    }
  }
}

/** Для дій без форми (кнопки «видалити» тощо) */
export async function guard<T>(fn: () => Promise<T>): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    return { ok: true, data: await fn() }
  } catch (e) {
    return { ok: false, error: toMessage(e) }
  }
}

function toMessage(e: unknown): string {
  if (e instanceof AccessError || e instanceof UserError) return e.message
  if (e instanceof z.ZodError) return 'Некоректні дані запиту'
  console.error('[action]', e)
  return 'Сталася помилка сервера. Спробуйте пізніше.'
}
