import type React from 'react'
import type { ResolvedRoute } from '../routes.tsx'
import { AccessError } from '../server/auth.ts'
import type { SessionUser } from '../server/context.ts'
import { t } from '../server/i18n.ts'
import { AdminAuditPage, AdminCategoriesPage, AdminOverviewPage, AdminUsersPage } from './admin.tsx'
import { ForgotPage, HomePage, LoginPage, RegisterPage, ResetPage, VerifyPage } from './auth.tsx'
import { DashboardPage, ProjectEditPage, ProjectNewPage, ProjectPage, ProjectsPage, SharedPage } from './projects.tsx'

type Rendered = { title?: string; node: React.ReactNode }

function ErrorPage({ code, title, text }: { code: number; title: string; text: string }) {
  return (
    <div className="mx-auto mt-16 max-w-md text-center">
      <p className="text-5xl font-bold text-indigo-600 dark:text-indigo-400">{code}</p>
      <h1 className="mt-3 text-xl font-semibold text-slate-900 dark:text-slate-100">{title}</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{text}</p>
      <a href="/" className="btn-primary mt-6">
        {t('common.toHome')}
      </a>
    </div>
  )
}

const forbidden = (text = t('page.forbidden.text')): Rendered => ({
  title: t('page.forbidden'),
  node: <ErrorPage code={403} title={t('page.forbidden')} text={text} />,
})

export async function renderPage(route: ResolvedRoute, url: URL, user: SessionUser | null): Promise<Rendered> {
  if (route.kind === 'not-found') {
    return { title: t('page.notFound'), node: <ErrorPage code={404} title={t('page.notFound')} text={t('page.notFound.text')} /> }
  }
  if (route.kind === 'forbidden') return forbidden()
  if (route.kind === 'redirect') return { node: null }

  const [param] = route.params
  try {
    switch (route.page) {
      case 'home':
        return { node: <HomePage user={user} /> }
      case 'login':
        return { title: t('auth.login'), node: <LoginPage url={url} /> }
      case 'register':
        return { title: t('auth.register'), node: <RegisterPage url={url} /> }
      case 'forgot':
        return { title: t('auth.forgotTitle'), node: <ForgotPage /> }
      case 'reset':
        return { title: t('auth.resetTitle'), node: <ResetPage url={url} /> }
      case 'verify':
        return { title: t('auth.verifyTitle'), node: await VerifyPage({ url }) }
      case 'dashboard':
        return { title: t('nav.dashboard'), node: await DashboardPage({ user: user! }) }
      case 'projects':
        return { title: t('nav.projects'), node: await ProjectsPage({ user: user! }) }
      case 'project-new':
        return { title: t('pform.newTitle'), node: await ProjectNewPage() }
      case 'project-edit':
        return { title: t('pform.settings'), node: await ProjectEditPage({ id: param }) }
      case 'project':
        return { title: t('nav.projects'), node: await ProjectPage({ id: param, url }) }
      case 'shared':
        return { title: t('nav.shared'), node: await SharedPage({ user: user! }) }
      case 'admin-overview':
        return { title: t('nav.adminOverview'), node: await AdminOverviewPage() }
      case 'admin-users':
        return { title: t('nav.users'), node: await AdminUsersPage({ user: user!, url }) }
      case 'admin-categories':
        return { title: t('nav.categories'), node: await AdminCategoriesPage() }
      case 'admin-audit':
        return { title: t('nav.audit'), node: await AdminAuditPage({ url }) }
    }
  } catch (e) {
    if (e instanceof AccessError) return forbidden(e.message)
    throw e
  }
}
