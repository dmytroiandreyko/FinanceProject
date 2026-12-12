import type { Role, SessionUser } from './server/context.ts'

/**
 * Route table with access rules (RBAC). Checked on the server
 * before rendering the page; Server Functions also check permissions themselves.
 */
type Access = 'public' | 'guest' | Role[]

export type PageName =
  | 'home'
  | 'login'
  | 'register'
  | 'forgot'
  | 'reset'
  | 'verify'
  | 'dashboard'
  | 'projects'
  | 'project-new'
  | 'project'
  | 'project-edit'
  | 'shared'
  | 'admin-overview'
  | 'admin-users'
  | 'admin-categories'
  | 'admin-audit'

const ROUTES: { pattern: RegExp; page: PageName; access: Access }[] = [
  { pattern: /^\/$/, page: 'home', access: 'public' },
  { pattern: /^\/login$/, page: 'login', access: 'guest' },
  { pattern: /^\/register$/, page: 'register', access: 'guest' },
  { pattern: /^\/forgot-password$/, page: 'forgot', access: 'guest' },
  { pattern: /^\/reset-password$/, page: 'reset', access: 'guest' },
  { pattern: /^\/verify-email$/, page: 'verify', access: 'public' },
  { pattern: /^\/dashboard$/, page: 'dashboard', access: ['USER'] },
  { pattern: /^\/projects$/, page: 'projects', access: ['USER'] },
  { pattern: /^\/projects\/new$/, page: 'project-new', access: ['USER'] },
  { pattern: /^\/projects\/([\w-]+)\/edit$/, page: 'project-edit', access: ['USER'] },
  { pattern: /^\/projects\/([\w-]+)$/, page: 'project', access: ['USER', 'ANALYST'] },
  { pattern: /^\/shared$/, page: 'shared', access: ['ANALYST'] },
  { pattern: /^\/admin$/, page: 'admin-overview', access: ['ADMIN'] },
  { pattern: /^\/admin\/users$/, page: 'admin-users', access: ['ADMIN'] },
  { pattern: /^\/admin\/categories$/, page: 'admin-categories', access: ['ADMIN'] },
  { pattern: /^\/admin\/audit$/, page: 'admin-audit', access: ['ADMIN'] },
]

export type ResolvedRoute =
  | { kind: 'page'; page: PageName; params: string[] }
  | { kind: 'redirect'; to: string }
  | { kind: 'forbidden' }
  | { kind: 'not-found' }

export function homeFor(user: SessionUser): string {
  return user.role === 'ADMIN' ? '/admin' : user.role === 'ANALYST' ? '/shared' : '/dashboard'
}

export function resolveRoute(url: URL, user: SessionUser | null): ResolvedRoute {
  for (const r of ROUTES) {
    const m = url.pathname.match(r.pattern)
    if (!m) continue
    if (r.access === 'guest' && user) return { kind: 'redirect', to: homeFor(user) }
    if (Array.isArray(r.access)) {
      if (!user) return { kind: 'redirect', to: `/login?next=${encodeURIComponent(url.pathname + url.search)}` }
      if (!r.access.includes(user.role)) return { kind: 'forbidden' }
    }
    return { kind: 'page', page: r.page, params: m.slice(1) }
  }
  return { kind: 'not-found' }
}
