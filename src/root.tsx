import './index.css'
import { I18nProvider } from './components/i18n.tsx'
import { BRAND, LOGO_DATA_URI } from './components/logo.ts'
import { AnnouncementBanner } from './components/announcements.tsx'
import { UserMenu } from './components/preferences.tsx'
import { translator, type DictKey, type Locale } from './i18n/index.ts'
import { renderPage } from './pages/index.tsx'
import type { ResolvedRoute } from './routes.tsx'
import type { SessionUser, Theme } from './server/context.ts'
import { db } from './server/db.ts'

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
  const [content, announcements] = await Promise.all([
    renderPage(route, url, user),
    user ? db.announcement.findMany({ where: { active: true }, orderBy: { createdAt: 'desc' }, take: 3, select: { id: true, title: true, text: true, tone: true } }) : [],
  ])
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
          {announcements.length > 0 && <AnnouncementBanner items={announcements} />}
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-8 sm:px-8">{content.node}</main>
          <footer className="border-t border-slate-200 dark:border-slate-800">
            <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-baseline sm:justify-between sm:pr-28 sm:pl-8 pb-24 sm:pb-6 dark:text-slate-400">
              <div>
                <span className="font-display mr-2 text-base text-slate-900 dark:text-slate-100">{BRAND}</span>
                {t('app.footer')}
              </div>
              <div>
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
              ['/admin', 'nav.adminOverview'],
              ['/admin/users', 'nav.users'],
              ['/admin/categories', 'nav.categories'],
              ['/admin/audit', 'nav.audit'],
            ]
          : []
  return (
    <header className="border-b border-slate-200 bg-surface dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 px-4 sm:flex-nowrap sm:px-8">
        <a href="/" className="flex items-center gap-2.5 py-3">
          <img src={LOGO_DATA_URI} alt="" width={28} height={28} className="h-7 w-7" />
          <span className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">{BRAND}</span>
        </a>
        {links.length > 0 && (
          <nav className="order-last -mx-1 flex w-full items-center gap-1 overflow-x-auto pb-2 [scrollbar-width:none] sm:order-none sm:mx-0 sm:w-auto sm:flex-1 sm:pb-0">
            {links.map(([href, key]) => {
              const active = pathname === href || (href !== '/' && href !== '/admin' && pathname.startsWith(href + '/'))
              return (
                <a
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition ${
                    active
                      ? 'bg-indigo-50 font-medium text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100'
                  }`}
                >
                  {t(key)}
                </a>
              )
            })}
          </nav>
        )}
        {user ? (
          <div className="ml-auto sm:ml-0">
            <UserMenu user={{ name: user.name, email: user.email, role: user.role }} locale={locale} theme={theme} />
          </div>
        ) : (
          <div className="ml-auto flex items-center gap-2 py-2 text-sm">
            <UserMenu user={null} locale={locale} theme={theme} />
            <a href="/login" className="px-2 py-1.5 text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white">
              {t('nav.login')}
            </a>
            <a href="/register" className="btn-primary py-1.5">
              {t('nav.register')}
            </a>
          </div>
        )}
      </div>
    </header>
  )
}
