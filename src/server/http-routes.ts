import 'server-only'
import { requireProjectAccess } from './access.ts'
import { loadProjectAnalytics } from './analytics.ts'
import { periodicitySchema } from '../lib/schemas.ts'
import { audit } from './audit.ts'
import { AccessError } from './auth.ts'
import { finishGoogleLogin, startGoogleLogin } from './google.ts'
import { buildPdf, buildXlsx } from './reports.ts'
import { loadReviews } from './reviews.ts'

/**
 * Plain HTTP routes outside RSC: report downloads and OAuth callbacks.
 * Returns null if the request doesn't match these routes.
 */
export async function handleHttpRoute(request: Request, url: URL): Promise<Response | null> {
  if (request.method !== 'GET') return null

  if (url.pathname === '/auth/google') return startGoogleLogin()
  if (url.pathname === '/auth/google/callback') return finishGoogleLogin(request)

  const m = url.pathname.match(/^\/api\/projects\/([\w-]+)\/report\.(pdf|xlsx)$/)
  if (m) {
    const [, projectId, format] = m
    try {
      await requireProjectAccess(projectId, 'read')
    } catch (e) {
      if (e instanceof AccessError) return new Response(e.message, { status: 403 })
      throw e
    }
    const period = periodicitySchema.safeParse(url.searchParams.get('period'))
    const analytics = await loadProjectAnalytics(projectId, period.success ? period.data : undefined)
    const body = format === 'pdf' ? await buildPdf(analytics, await loadReviews(projectId)) : await buildXlsx(analytics)
    await audit('REPORT_EXPORT', { entity: 'Project', entityId: projectId, details: { format } })
    const filename = `report-${projectId}.${format}`
    return new Response(new Uint8Array(body), {
      headers: {
        'content-type':
          format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(analytics.project.name)}.${format}`,
        'cache-control': 'no-store',
      },
    })
  }
  return null
}
