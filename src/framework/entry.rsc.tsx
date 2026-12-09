import {
  createTemporaryReferenceSet,
  decodeAction,
  decodeFormState,
  decodeReply,
  loadServerAction,
  renderToReadableStream,
} from '@vitejs/plugin-rsc/rsc/server'
import type { ReactFormState } from 'react-dom/client'
import { Root } from '../root.tsx'
import { resolveRoute } from '../routes.tsx'
import { resolveSession } from '../server/auth.ts'
import { detectLocale } from '../i18n/index.ts'
import { parseCookies, runWithContext, type RequestContext } from '../server/context.ts'
import { handleHttpRoute } from '../server/http-routes.ts'
import { parseRenderRequest } from './request.tsx'

export type RscPayload = {
  root: React.ReactNode
  /** Server Function result (call after hydration) */
  returnValue?: { ok: boolean; data: unknown }
  /** form state for progressive enhancement (no JS) */
  formState?: ReactFormState
  /** server redirect for client navigation */
  redirect?: string
}

export default { fetch: secureHandler }

/** Security headers for every response: no framing, no MIME sniffing, no Referer leaks */
const SECURITY_HEADERS: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'cross-origin-opener-policy': 'same-origin',
}

async function secureHandler(request: Request): Promise<Response> {
  const res = await handler(request)
  try {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!res.headers.has(k)) res.headers.set(k, v)
    return res
  } catch {
    // headers are immutable (e.g. a fetch response): copy the response
    const copy = new Response(res.body, res)
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!copy.headers.has(k)) copy.headers.set(k, v)
    return copy
  }
}

function clientIp(request: Request): string | null {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || null
}

/** CSRF protection: POST requests are accepted only from the same origin */
function isSameOrigin(request: Request, url: URL): boolean {
  const origin = request.headers.get('origin')
  if (!origin) return true
  try {
    return new URL(origin).host === url.host
  } catch {
    return false
  }
}

function withCookies(res: Response, cookies: string[]): Response {
  for (const c of cookies) res.headers.append('set-cookie', c)
  return res
}

async function handler(request: Request): Promise<Response> {
  const renderRequest = parseRenderRequest(request)
  request = renderRequest.request
  const url = renderRequest.url

  if (request.method === 'POST' && !isSameOrigin(request, url)) {
    return new Response('Forbidden', { status: 403 })
  }

  const session = await resolveSession(request)
  const cookies = parseCookies(request.headers.get('cookie'))
  const context: RequestContext = {
    request,
    url,
    ip: clientIp(request),
    user: session.user,
    locale: detectLocale(cookies.lang, request.headers.get('accept-language')),
    theme: cookies.theme === 'light' || cookies.theme === 'dark' ? cookies.theme : 'system',
    sessionId: session.sessionId,
    setCookies: [],
  }

  return runWithContext(context, async () => {
    const httpResponse = await handleHttpRoute(request, url)
    if (httpResponse) return httpResponse

    let returnValue: RscPayload['returnValue'] | undefined
    let formState: ReactFormState | undefined
    let temporaryReferences: unknown | undefined
    let actionStatus: number | undefined

    if (renderRequest.isAction) {
      if (renderRequest.actionId) {
        const contentType = request.headers.get('content-type')
        const body = contentType?.startsWith('multipart/form-data') ? await request.formData() : await request.text()
        temporaryReferences = createTemporaryReferenceSet()
        const args = await decodeReply(body, { temporaryReferences })
        const action = await loadServerAction(renderRequest.actionId)
        try {
          const data = await action.apply(null, args)
          returnValue = { ok: true, data }
        } catch (e) {
          console.error('[server function]', e)
          returnValue = { ok: false, data: new Error(context.locale === 'en' ? 'Server error' : 'Помилка сервера') }
          actionStatus = 500
        }
      } else {
        // progressive enhancement: <form action={...}> before hydration
        const formData = await request.formData()
        const decodedAction = await decodeAction(formData)
        try {
          const result = await decodedAction()
          formState = await decodeFormState(result, formData)
        } catch {
          return new Response('Internal Server Error: server action failed', { status: 500 })
        }
      }
    }

    // route after handling the action: the user may have signed in/out
    const route = resolveRoute(url, context.user)

    if (route.kind === 'redirect' && !renderRequest.isRsc && !renderRequest.isAction) {
      return withCookies(new Response(null, { status: 302, headers: { location: route.to } }), context.setCookies)
    }

    const rscPayload: RscPayload = {
      root: <Root url={url} route={route} user={context.user} locale={context.locale} theme={context.theme} />,
      formState,
      returnValue,
      redirect: route.kind === 'redirect' ? route.to : undefined,
    }
    const rscStream = renderToReadableStream<RscPayload>(rscPayload, { temporaryReferences })

    if (renderRequest.isRsc) {
      return withCookies(
        new Response(rscStream, {
          status: actionStatus,
          headers: { 'content-type': 'text/x-component;charset=utf-8', 'cache-control': 'no-store' },
        }),
        context.setCookies,
      )
    }

    const ssrEntryModule = await import.meta.viteRsc.loadModule<typeof import('./entry.ssr.tsx')>('ssr', 'index')
    const ssrResult = await ssrEntryModule.renderHTML(rscStream, { formState })

    return withCookies(
      new Response(ssrResult.stream, {
        status: ssrResult.status ?? (route.kind === 'not-found' ? 404 : route.kind === 'forbidden' ? 403 : 200),
        headers: { 'content-type': 'text/html;charset=utf-8' },
      }),
      context.setCookies,
    )
  })
}

if (import.meta.hot) {
  import.meta.hot.accept()
}
