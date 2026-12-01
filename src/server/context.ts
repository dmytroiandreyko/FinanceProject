import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import type { Locale } from '../i18n/index.ts'

export type Theme = 'light' | 'dark' | 'system'

export type Role = 'USER' | 'ANALYST' | 'ADMIN'

export interface SessionUser {
  id: string
  email: string
  name: string
  role: Role
}

/** Дані поточного HTTP-запиту, доступні у Server Functions і серверних компонентах */
export interface RequestContext {
  request: Request
  url: URL
  ip: string | null
  user: SessionUser | null
  locale: Locale
  theme: Theme
  sessionId: string | null
  /** заголовки Set-Cookie, які буде додано до відповіді */
  setCookies: string[]
}

const storage = new AsyncLocalStorage<RequestContext>()

export function runWithContext<T>(ctx: RequestContext, fn: () => T): T {
  return storage.run(ctx, fn)
}

export function ctx(): RequestContext {
  const c = storage.getStore()
  if (!c) throw new Error('Request context is not available')
  return c
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim())
  }
  return out
}

export function serializeCookie(
  name: string,
  value: string,
  opts: { maxAge?: number; httpOnly?: boolean; path?: string } = {},
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path ?? '/'}`, 'SameSite=Lax']
  if (opts.httpOnly !== false) parts.push('HttpOnly')
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`)
  if (process.env.NODE_ENV === 'production') parts.push('Secure')
  return parts.join('; ')
}
