import './index.css'
import { LogoutButton } from './components/client-controls.tsx'
import { I18nProvider } from './components/i18n.tsx'
import { LanguageSwitcher, ThemeSwitcher } from './components/preferences.tsx'
import { translator, type DictKey, type Locale } from './i18n/index.ts'
import { renderPage } from './pages/index.tsx'
import type { ResolvedRoute } from './routes.tsx'
import type { SessionUser, Theme } from './server/context.ts'

export async function Root({
  url,
  route,
  user,
  locale,
  theme,
}: {
  url: URL
  route: ResolvedRoute
  user: SessionUser | null
  locale: Locale
  theme: Theme
}) {
  const t = translator(locale)
  const content = await renderPage(route, url, user)
  return (
    <html lang={locale} data-theme={theme}>
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="color-scheme" content="light dark" />
        <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%234f46e5'/><path d='M8 22l6-6 4 4 6-8' stroke='white' stroke-width='3' fill='none' stroke-linecap='round'/></svg>" />
        <title>{content.title ? `${content.title} · FinProject` : `FinProject — ${t('app.tagline')}`}</title>
      </head>
      <body className="min-h-screen bg-slate-50 font-sans text-slate-800 antialiased dark:bg-slate-950 dark:text-slate-200">
        <I18nProvider locale={locale}>
          <Nav user={user} pathname={url.pathname} locale={locale} theme={theme} />
          <main className="mx-auto w-full max-w-[1600px] px-4 py-8 sm:px-6">{content.node}</main>
          <footer className="mx-auto max-w-[1600px] px-6 pb-8 text-xs text-slate-400 dark:text-slate-500">
            FinProject · {t('app.footer')}
          </footer>
        </I18nProvider>
      </body>
    </html>
  )
}

function Nav({ user, pathname, locale, theme }: { user: SessionUser | null; pathname: string; locale: Locale; theme: Theme }) {
  const t = translator(locale)
  const links: [string, DictKey][] =
    user?.role === 'USER'
      ? [
          ['/dashboard', 'nav.dashboard'],
          ['/projects', 'nav.projects'],
        ]
      : user?.role === 'ANALYST'
        ? [['/shared', 'nav.shared']]
        : user?.role === 'ADMIN'
          ? [
              ['/admin/users', 'nav.users'],
              ['/admin/categories', 'nav.categories'],
              ['/admin/audit', 'nav.audit'],
            ]
          : []
  return (
    <header className="border-b border-transparent bg-slate-900 text-white dark:border-slate-800">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
        <a href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-500 text-sm">₴</span>
          FinProject
        </a>
        <nav className="flex flex-1 flex-wrap gap-1">
          {links.map(([href, key]) => {
            const active = pathname === href || (href !== '/' && pathname.startsWith(href + '/'))
            return (
              <a
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-md px-3 py-1.5 text-sm ${active ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
              >
                {t(key)}
              </a>
            )
          })}
        </nav>
        <div className="flex items-center gap-2">
          <LanguageSwitcher locale={locale} />
          <ThemeSwitcher initial={theme} />
        </div>
        {user ? (
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-slate-300 sm:inline">
              {user.name} · <span className="text-slate-400">{t(`role.${user.role}`)}</span>
            </span>
            <LogoutButton />
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm">
            <a href="/login" className="rounded-md px-3 py-1.5 text-slate-300 hover:text-white">
              {t('nav.login')}
            </a>
            <a href="/register" className="rounded-md bg-indigo-500 px-3 py-1.5 font-medium hover:bg-indigo-400">
              {t('nav.register')}
            </a>
          </div>
        )}
      </div>
    </header>
  )
}
