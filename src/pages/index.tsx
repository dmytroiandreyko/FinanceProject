import type React from 'react'
import type { ResolvedRoute } from '../routes.tsx'
import { AccessError } from '../server/auth.ts'
import type { SessionUser } from '../server/context.ts'
import { AdminAuditPage, AdminCategoriesPage, AdminUsersPage } from './admin.tsx'
import { ForgotPage, HomePage, LoginPage, RegisterPage, ResetPage, VerifyPage } from './auth.tsx'
import { DashboardPage, ProjectEditPage, ProjectNewPage, ProjectPage, ProjectsPage, SharedPage } from './projects.tsx'

type Rendered = { title?: string; node: React.ReactNode }

function ErrorPage({ code, title, text }: { code: number; title: string; text: string }) {
  return (
    <div className="mx-auto mt-16 max-w-md text-center">
      <p className="text-5xl font-bold text-indigo-600">{code}</p>
      <h1 className="mt-3 text-xl font-semibold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{text}</p>
      <a href="/" className="btn-primary mt-6">
        На головну
      </a>
    </div>
  )
}

const forbidden = (text = 'У вашої ролі немає доступу до цієї сторінки.'): Rendered => ({
  title: 'Доступ заборонено',
  node: <ErrorPage code={403} title="Доступ заборонено" text={text} />,
})

export async function renderPage(route: ResolvedRoute, url: URL, user: SessionUser | null): Promise<Rendered> {
  if (route.kind === 'not-found') return { title: 'Не знайдено', node: <ErrorPage code={404} title="Сторінку не знайдено" text="Перевірте адресу." /> }
  if (route.kind === 'forbidden') return forbidden()
  if (route.kind === 'redirect') return { node: null }

  const [param] = route.params
  try {
    switch (route.page) {
      case 'home':
        return { node: <HomePage user={user} /> }
      case 'login':
        return { title: 'Вхід', node: <LoginPage url={url} /> }
      case 'register':
        return { title: 'Реєстрація', node: <RegisterPage url={url} /> }
      case 'forgot':
        return { title: 'Відновлення пароля', node: <ForgotPage /> }
      case 'reset':
        return { title: 'Новий пароль', node: <ResetPage url={url} /> }
      case 'verify':
        return { title: 'Підтвердження email', node: await VerifyPage({ url }) }
      case 'dashboard':
        return { title: 'Дашборд', node: await DashboardPage({ user: user! }) }
      case 'projects':
        return { title: 'Проєкти', node: await ProjectsPage({ user: user! }) }
      case 'project-new':
        return { title: 'Новий проєкт', node: await ProjectNewPage() }
      case 'project-edit':
        return { title: 'Налаштування проєкту', node: await ProjectEditPage({ id: param }) }
      case 'project':
        return { title: 'Проєкт', node: await ProjectPage({ id: param, url }) }
      case 'shared':
        return { title: 'Доступні проєкти', node: await SharedPage({ user: user! }) }
      case 'admin-users':
        return { title: 'Користувачі', node: await AdminUsersPage({ user: user!, url }) }
      case 'admin-categories':
        return { title: 'Категорії', node: await AdminCategoriesPage() }
      case 'admin-audit':
        return { title: 'Журнал аудиту', node: await AdminAuditPage({ url }) }
    }
  } catch (e) {
    if (e instanceof AccessError) return forbidden(e.message)
    throw e
  }
}
