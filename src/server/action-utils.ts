import 'server-only'
import { z } from 'zod'
import { isDictKey } from '../i18n/index.ts'
import type { ActionState } from '../lib/action-state.ts'
import { formToObject } from '../lib/schemas.ts'
import { AccessError } from './auth.ts'
import { t } from './i18n.ts'

/** Expected user-facing error; the message is already translated */
export class UserError extends Error {}

const translateMsg = (m: string) => (isDictKey(m) ? t(m) : m)

/**
 * Wrapper for form Server Functions: validates FormData with Zod and turns
 * expected errors into a readable form state instead of a 500.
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
      const fieldErrors = z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined>
      for (const k of Object.keys(fieldErrors)) fieldErrors[k] = fieldErrors[k]?.map(translateMsg)
      return { error: t('err.form'), fieldErrors, values }
    }
    try {
      return (await handler(parsed.data)) ?? { ok: true }
    } catch (e) {
      return { error: toMessage(e), values }
    }
  }
}

/** For form-less actions ("delete" buttons, etc.) */
export async function guard<T>(fn: () => Promise<T>): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    return { ok: true, data: await fn() }
  } catch (e) {
    return { ok: false, error: toMessage(e) }
  }
}

function toMessage(e: unknown): string {
  if (e instanceof AccessError || e instanceof UserError) return e.message
  if (e instanceof z.ZodError) return t('err.badRequest')
  console.error('[action]', e)
  return t('err.server')
}
