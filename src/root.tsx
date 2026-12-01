import './index.css'
import { I18nProvider } from './components/i18n.tsx'
import { BRAND, LOGO_DATA_URI } from './components/logo.ts'
import { UserMenu } from './components/preferences.tsx'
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
        <link rel="icon" type="image/svg+xml" href={LOGO_DATA_URI} />
        <title>{content.title ? `${content.title} · ${BRAND}` : `${BRAND} — ${t('app.tagline')}`}</title>
      </head>
      <body className="flex min-h-screen flex-col bg-page font-sans text-slate-800 antialiased dark:bg-slate-950 dark:text-slate-200">
        <I18nProvider locale={locale}>
          <Nav user={user} pathname={url.pathname} locale={locale} theme={theme} />
          <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-8 sm:px-6">{content.node}</main>
          <footer className="border-t border-slate-300/70 dark:border-slate-800">
            <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 py-6 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="flex items-center gap-3">
                <img src={LOGO_DATA_URI} alt="" width={28} height={28} className="h-7 w-7" />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{BRAND}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{t('app.footer')}</div>
                </div>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                © {new Date().getFullYear()} {BRAND}
              </div>
            </div>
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
          <img src={LOGO_DATA_URI} alt="" width={32} height={32} className="h-8 w-8" />
          {BRAND}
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
        {user ? (
          <UserMenu user={{ name: user.name, email: user.email, role: user.role }} locale={locale} theme={theme} />
        ) : (
          <div className="flex items-center gap-2 text-sm">
            <UserMenu user={null} locale={locale} theme={theme} />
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
