import { createCategoryAction, setUserBlockedAction, toggleCategoryAction } from '../actions/admin.ts'
import { CategoryName, RoleSelect } from '../components/client-controls.tsx'
import { ActionButton, ActionForm, Field } from '../components/form.tsx'
import { Badge, Card, PageHeader } from '../components/ui.tsx'
import type { SessionUser } from '../server/context.ts'
import { db } from '../server/db.ts'
import { fmt } from '../server/i18n.ts'

/**
 * Адміністративні сторінки. Запити свідомо не вибирають жодних фінансових
 * полів (суми операцій, показники проєктів) — адміністратор їх не бачить.
 */

const muted = 'text-slate-500 dark:text-slate-400'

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
