import { createAnnouncementAction, createCategoryAction, setUserBlockedAction, toggleCategoryAction } from '../actions/admin.ts'
import { AnnouncementControls } from '../components/announcements.tsx'
import { WeeklyCountChart } from '../components/charts.tsx'
import { CategoryName, RoleSelect } from '../components/client-controls.tsx'
import { ActionButton, ActionForm, Field } from '../components/form.tsx'
import { Badge, Card, PageHeader, Stat } from '../components/ui.tsx'
import { aiEnabled } from '../server/ai.ts'
import type { SessionUser } from '../server/context.ts'
import { db } from '../server/db.ts'
import { fmt } from '../server/i18n.ts'
import { getCurrentRates } from '../server/nbu.ts'

/**
 * Admin pages. Queries deliberately select no financial
 * fields (operation amounts, project indicators): the admin never sees them.
 */

const muted = 'text-slate-500 dark:text-slate-400'

const DAY = 24 * 60 * 60 * 1000
const WEEKS = 12

/** Monday 00:00 UTC of the week containing the date */
const weekStart = (d: Date) => {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7))
  return x
}

/** Runs a check and measures how long it took; a thrown error or false result means "down" */
async function probe(fn: () => Promise<unknown>): Promise<{ ok: boolean; ms: number }> {
  const t0 = performance.now()
  try {
    const r = await fn()
    return { ok: r !== null && r !== false, ms: Math.round(performance.now() - t0) }
  } catch {
    return { ok: false, ms: Math.round(performance.now() - t0) }
  }
}

/**
 * System overview: account and usage counts, registrations per week, external service
 * status, recent security events and announcements. Counts only, no financial data.
 */
export async function AdminOverviewPage() {
  const f = fmt()
  const { t } = f
  const now = Date.now()
  const firstWeek = new Date(weekStart(new Date()).getTime() - (WEEKS - 1) * 7 * DAY)
  const [byRole, blocked, unverified, newWeek, projects, operations, reviews, active, failed, regs, security, announcements, dbCheck, nbuCheck] =
    await Promise.all([
      db.user.groupBy({ by: ['role'], _count: { _all: true } }),
      db.user.count({ where: { isBlocked: true } }),
      db.user.count({ where: { emailVerified: null } }),
      db.user.count({ where: { createdAt: { gte: new Date(now - 7 * DAY) } } }),
      db.project.count(),
      db.operation.count(),
      db.review.count(),
      db.auditLog.findMany({
        where: { action: { in: ['AUTH_LOGIN', 'AUTH_GOOGLE_LOGIN'] }, createdAt: { gte: new Date(now - 7 * DAY) }, userId: { not: null } },
        distinct: ['userId'],
        select: { userId: true },
      }),
      db.auditLog.count({ where: { action: 'AUTH_LOGIN_FAILED', createdAt: { gte: new Date(now - DAY) } } }),
      db.user.findMany({ where: { createdAt: { gte: firstWeek } }, select: { createdAt: true } }),
      db.auditLog.findMany({
        where: { action: { in: ['AUTH_LOGIN_FAILED', 'ACCESS_DENIED', 'ADMIN_USER_BLOCK', 'ADMIN_USER_ROLE'] } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: { user: { select: { email: true } } },
      }),
      db.announcement.findMany({ orderBy: [{ active: 'desc' }, { createdAt: 'desc' }], take: 20, include: { createdBy: { select: { name: true } } } }),
      probe(() => db.$queryRaw`SELECT 1`),
      probe(() => getCurrentRates()),
    ])
  const count = (role: string) => byRole.find((r) => r.role === role)?._count._all ?? 0
  const totalUsers = byRole.reduce((s, r) => s + r._count._all, 0)
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const start = new Date(firstWeek.getTime() + i * 7 * DAY)
    return { start, label: `${String(start.getUTCDate()).padStart(2, '0')}.${String(start.getUTCMonth() + 1).padStart(2, '0')}`, count: 0 }
  })
  for (const r of regs) {
    const i = Math.floor((weekStart(r.createdAt).getTime() - firstWeek.getTime()) / (7 * DAY))
    if (weeks[i]) weeks[i].count++
  }
  const services: { name: string; ok: boolean; detail: string }[] = [
    { name: t('admin.svc.db'), ok: dbCheck.ok, detail: dbCheck.ok ? t('admin.svc.ms', { ms: dbCheck.ms }) : t('admin.svc.down') },
    { name: t('admin.svc.nbu'), ok: nbuCheck.ok, detail: nbuCheck.ok ? t('admin.svc.ms', { ms: nbuCheck.ms }) : t('admin.svc.down') },
    {
      name: t('admin.svc.ai'),
      ok: aiEnabled(),
      detail: aiEnabled() ? (process.env.AI_MODEL ?? t('admin.svc.configured')) : t('admin.svc.notConfigured'),
    },
    {
      name: t('admin.svc.mail'),
      ok: Boolean(process.env.SMTP_HOST),
      detail: process.env.SMTP_HOST ? t('admin.svc.smtp') : t('admin.svc.mailConsole'),
    },
  ]

  return (
    <>
      <PageHeader title={t('admin.overview')} subtitle={t('admin.overviewSub')} />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label={t('admin.st.users')}
            value={f.num(totalUsers, 0)}
            hint={t('admin.st.usersHint', { users: count('USER'), analysts: count('ANALYST'), admins: count('ADMIN') })}
            tone="info"
          />
          <Stat label={t('admin.st.active')} value={f.num(active.length, 0)} hint={t('admin.st.activeHint', { n: newWeek })} />
          <Stat
            label={t('admin.st.projects')}
            value={f.num(projects, 0)}
            hint={t('admin.st.projectsHint', { ops: f.num(operations, 0), reviews: f.num(reviews, 0) })}
          />
          <Stat
            label={t('admin.st.failed')}
            value={f.num(failed, 0)}
            tone={failed >= 10 ? 'bad' : 'neutral'}
            hint={t('admin.st.failedHint', { blocked, unverified })}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card title={t('admin.regs')} className="lg:col-span-2">
            <WeeklyCountChart rows={weeks.map(({ label, count }) => ({ label, count }))} name={t('admin.regsName')} />
          </Card>
          <Card title={t('admin.services')}>
            <ul className="space-y-3 text-sm">
              {services.map((s) => (
                <li key={s.name} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span className={`size-2.5 rounded-full ${s.ok ? 'bg-emerald-500' : 'bg-red-500'}`} aria-hidden="true" />
                    {s.name}
                  </span>
                  <span className={`text-right text-xs ${muted}`}>{s.detail}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title={t('admin.ann')}>
            <ActionForm action={createAnnouncementAction} submitLabel={t('admin.annPublish')}>
              <Field name="title" label={t('admin.annTitle')} required />
              <Field name="text" label={t('admin.annText')} textarea hint={t('admin.annHint')} required />
              <Field
                name="tone"
                label={t('admin.annTone')}
                options={(['INFO', 'WARNING'] as const).map((v) => ({ value: v, label: t(`admin.annTone.${v}`) }))}
              />
            </ActionForm>
            {announcements.length > 0 && (
              <ul className="mt-5 divide-y divide-slate-100 border-t border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {announcements.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                    <div className={`min-w-0 flex-1 ${a.active ? '' : 'opacity-60'}`}>
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <Badge tone={a.active ? (a.tone === 'WARNING' ? 'amber' : 'indigo') : 'slate'}>
                          {a.active ? t(`admin.annTone.${a.tone}`) : t('admin.annHidden')}
                        </Badge>
                        <span className={`text-xs ${muted}`}>
                          {f.dateTime(a.createdAt)}
                          {a.createdBy ? ` · ${a.createdBy.name}` : ''}
                        </span>
                      </div>
                      {a.title && <p className="font-medium">{a.title}</p>}
                      <p className="whitespace-pre-line">{a.text}</p>
                    </div>
                    <AnnouncementControls id={a.id} active={a.active} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card
            title={t('admin.security')}
            actions={
              <a href="/admin/audit" className="link text-xs">
                {t('admin.allAudit')}
              </a>
            }
          >
            {security.length === 0 ? (
              <p className={`text-sm ${muted}`}>{t('admin.securityNone')}</p>
            ) : (
              <ul className="space-y-3 text-sm">
                {security.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span>
                      <Badge tone={e.action === 'AUTH_LOGIN_FAILED' || e.action === 'ACCESS_DENIED' ? 'red' : 'slate'}>{e.action}</Badge>{' '}
                      <span className={muted}>{e.user?.email ?? (e.details as { email?: string } | null)?.email ?? '—'}</span>
                    </span>
                    <span className={`text-xs ${muted}`}>
                      {f.dateTime(e.createdAt)}
                      {e.ip ? ` · ${e.ip}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}

export async function AdminUsersPage({ user, url }: { user: SessionUser; url: URL }) {
  const f = fmt()
  const { t } = f
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100)
  const users = await db.user.findMany({
    where: q ? { OR: [{ email: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }] } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isBlocked: true,
      emailVerified: true,
      googleId: true,
      createdAt: true,
      _count: { select: { projects: true } },
    },
  })
  return (
    <>
      <PageHeader title={t('admin.users')} subtitle={t('admin.usersCount', { n: users.length })} />
      <form className="mb-4 flex max-w-md gap-2" method="get">
        <input name="q" defaultValue={q} placeholder={t('admin.search')} className="input" aria-label={t('admin.search')} />
        <button className="btn-secondary">{t('common.search')}</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>{t('admin.col.user')}</th>
              <th>{t('admin.col.role')}</th>
              <th>{t('admin.col.status')}</th>
              <th>{t('admin.col.projects')}</th>
              <th>{t('admin.col.registered')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <div className="font-medium text-slate-900 dark:text-slate-100">{u.name}</div>
                  <div className={`text-xs ${muted}`}>
                    {u.email} {u.googleId && <Badge>Google</Badge>}
                  </div>
                </td>
                <td>
                  <RoleSelect userId={u.id} role={u.role} disabled={u.id === user.id} />
                </td>
                <td className="space-x-1">
                  {u.isBlocked ? <Badge tone="red">{t('admin.blocked')}</Badge> : <Badge tone="green">{t('admin.active')}</Badge>}
                  {!u.emailVerified && <Badge tone="amber">{t('admin.unverified')}</Badge>}
                </td>
                <td className="tabular-nums">{u._count.projects}</td>
                <td className="whitespace-nowrap">{f.date(u.createdAt)}</td>
                <td className="text-right">
                  {u.id !== user.id && (
                    <ActionButton
                      action={setUserBlockedAction.bind(null, u.id, !u.isBlocked)}
                      confirm={t(u.isBlocked ? 'admin.unblockConfirm' : 'admin.blockConfirm')}
                    >
                      {t(u.isBlocked ? 'admin.unblock' : 'admin.block')}
                    </ActionButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export async function AdminCategoriesPage() {
  const { t } = fmt()
  const categories = await db.category.findMany({
    where: { ownerId: null },
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, nameEn: true, type: true, isActive: true, _count: { select: { operations: true } } },
  })
  const groups = (['INCOME', 'EXPENSE', 'INVESTMENT'] as const).map((type) => [type, categories.filter((c) => c.type === type)] as const)
  return (
    <>
      <PageHeader title={t('admin.categories')} subtitle={t('admin.categoriesSub')} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={t('admin.newCategory')}>
          <ActionForm action={createCategoryAction} submitLabel={t('admin.add')}>
            <Field name="name" label={t('admin.categoryName')} required />
            <Field name="nameEn" label={t('admin.categoryNameEn')} hint={t('admin.categoryNameEnHint')} />
            <Field
              name="type"
              label={t('admin.categoryType')}
              options={(['INCOME', 'EXPENSE', 'INVESTMENT'] as const).map((v) => ({ value: v, label: t(`type.${v}`) }))}
            />
          </ActionForm>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          {groups.map(([type, list]) => (
            <Card key={type} title={`${t(`typePlural.${type}`)} (${list.length})`}>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {list.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                    <div className={c.isActive ? '' : 'text-slate-400 line-through dark:text-slate-500'}>
                      <CategoryName id={c.id} name={c.name} nameEn={c.nameEn} />
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-400 dark:text-slate-500">{t('admin.usages', { n: c._count.operations })}</span>
                      <ActionButton action={toggleCategoryAction.bind(null, c.id)}>{t(c.isActive ? 'admin.deactivate' : 'admin.activate')}</ActionButton>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </div>
    </>
  )
}

const PAGE_SIZE = 50

export async function AdminAuditPage({ url }: { url: URL }) {
  const f = fmt()
  const { t } = f
  const action = (url.searchParams.get('action') ?? '').slice(0, 64)
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
  const where = action ? { action } : undefined
  const [logs, total, actions] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { email: true } } },
    }),
    db.auditLog.count({ where }),
    db.auditLog.findMany({ distinct: ['action'], select: { action: true }, orderBy: { action: 'asc' } }),
  ])
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const qs = (p: number) => `?${new URLSearchParams({ ...(action ? { action } : {}), page: String(p) })}`

  return (
    <>
      <PageHeader title={t('admin.audit')} subtitle={t('admin.auditCount', { n: total })} />
      <form className="mb-4 flex max-w-md gap-2" method="get">
        <select name="action" defaultValue={action} className="input" aria-label={t('admin.col.event')}>
          <option value="">{t('admin.allEvents')}</option>
          {actions.map((a) => (
            <option key={a.action} value={a.action}>
              {a.action}
            </option>
          ))}
        </select>
        <button className="btn-secondary">{t('admin.filter')}</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>{t('admin.col.time')}</th>
              <th>{t('admin.col.event')}</th>
              <th>{t('admin.col.user')}</th>
              <th>{t('admin.col.object')}</th>
              <th>{t('admin.col.details')}</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="text-xs whitespace-nowrap">{f.dateTime(l.createdAt)}</td>
                <td>
                  <Badge tone={l.action.includes('FAILED') || l.action.includes('DENIED') ? 'red' : 'slate'}>{l.action}</Badge>
                </td>
                <td className="text-xs">{l.user?.email ?? '—'}</td>
                <td className={`text-xs ${muted}`}>{l.entity ? `${l.entity} ${l.entityId?.slice(0, 10) ?? ''}` : '—'}</td>
                <td className={`max-w-xs truncate font-mono text-xs ${muted}`}>{l.details ? JSON.stringify(l.details) : ''}</td>
                <td className={`text-xs ${muted}`}>{l.ip ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-4 flex items-center gap-3 text-sm">
          {page > 1 && (
            <a className="btn-secondary" href={qs(page - 1)}>
              {t('common.newer')}
            </a>
          )}
          <span className={muted}>{t('common.pageOf', { page, pages })}</span>
          {page < pages && (
            <a className="btn-secondary" href={qs(page + 1)}>
              {t('common.older')}
            </a>
          )}
        </div>
      )}
    </>
  )
}
