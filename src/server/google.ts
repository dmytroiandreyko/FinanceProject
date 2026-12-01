import 'server-only'
import { audit } from './audit.ts'
import { createSession } from './auth.ts'
import { ctx, parseCookies, serializeCookie } from './context.ts'
import { randomToken } from './crypto.ts'
import { db } from './db.ts'
import { appUrl } from './mail.ts'

/** Опційний вхід через Google (OAuth 2.0 Authorization Code flow) */
export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)

const redirectUri = () => appUrl('/auth/google/callback')
const redirect = (to: string, cookies: string[] = []) => {
  const h = new Headers({ location: to })
  for (const c of cookies) h.append('set-cookie', c)
  return new Response(null, { status: 302, headers: h })
}

export function startGoogleLogin(): Response {
  if (!googleEnabled()) return new Response('Google OAuth не налаштовано', { status: 404 })
  const state = randomToken()
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  })
  return redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, [
    serializeCookie('oauth_state', state, { maxAge: 600 }),
  ])
}

export async function finishGoogleLogin(request: Request): Promise<Response> {
  if (!googleEnabled()) return new Response('Google OAuth не налаштовано', { status: 404 })
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const expected = parseCookies(request.headers.get('cookie')).oauth_state
  const clearState = serializeCookie('oauth_state', '', { maxAge: 0 })
  if (!code || !state || state !== expected) return redirect('/login?error=oauth', [clearState])

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(),
      grant_type: 'authorization_code',
    }),
  })
  if (!tokenRes.ok) return redirect('/login?error=oauth', [clearState])
  const { access_token } = (await tokenRes.json()) as { access_token: string }
  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { authorization: `Bearer ${access_token}` },
  })
  if (!infoRes.ok) return redirect('/login?error=oauth', [clearState])
  const info = (await infoRes.json()) as { sub: string; email: string; email_verified: boolean; name?: string }
  if (!info.email_verified) return redirect('/login?error=oauth', [clearState])

  const email = info.email.toLowerCase()
  let user = await db.user.findFirst({ where: { OR: [{ googleId: info.sub }, { email }] } })
  if (user?.isBlocked) return redirect('/login?error=blocked', [clearState])
  if (!user) {
    user = await db.user.create({
      data: { email, name: info.name || email, googleId: info.sub, emailVerified: new Date() },
    })
  } else if (!user.googleId) {
    user = await db.user.update({
      where: { id: user.id },
      data: { googleId: info.sub, emailVerified: user.emailVerified ?? new Date() },
    })
  }
  await createSession({ id: user.id, email: user.email, name: user.name, role: user.role })
  await audit('AUTH_GOOGLE_LOGIN', { userId: user.id })
  return redirect(user.role === 'ADMIN' ? '/admin/users' : '/dashboard', [clearState, ...ctx().setCookies])
}
