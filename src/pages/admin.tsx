import { createCategoryAction, setUserBlockedAction, toggleCategoryAction } from '../actions/admin.ts'
import { CategoryName, RoleSelect } from '../components/client-controls.tsx'
import { ActionButton, ActionForm, Field } from '../components/form.tsx'
import { Badge, Card, PageHeader } from '../components/ui.tsx'
import { TYPE_LABELS, date, dateTime } from '../lib/format.ts'
import type { SessionUser } from '../server/context.ts'
import { db } from '../server/db.ts'

/**
 * Адміністративні сторінки. Запити свідомо не вибирають жодних фінансових
 * полів (суми операцій, показники проєктів) — адміністратор їх не бачить.
 */

export async function AdminUsersPage({ user, url }: { user: SessionUser; url: URL }) {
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
      _count: { select: { projects: true, sessions: true } },
    },
  })
  return (
    <>
      <PageHeader title="Облікові записи" subtitle={`${users.length} користувач(ів)`} />
      <form className="mb-4 flex max-w-md gap-2" method="get">
        <input name="q" defaultValue={q} placeholder="Пошук за email або ім’ям" className="input" aria-label="Пошук" />
        <button className="btn-secondary">Знайти</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Користувач</th>
              <th>Роль</th>
              <th>Статус</th>
              <th>Проєкти</th>
              <th>Зареєстровано</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <div className="font-medium text-slate-900">{u.name}</div>
                  <div className="text-xs text-slate-500">
                    {u.email} {u.googleId && <Badge>Google</Badge>}
                  </div>
                </td>
                <td>
                  <RoleSelect userId={u.id} role={u.role} disabled={u.id === user.id} />
                </td>
                <td className="space-x-1">
                  {u.isBlocked ? <Badge tone="red">Заблоковано</Badge> : <Badge tone="green">Активний</Badge>}
                  {!u.emailVerified && <Badge tone="amber">email не підтверджено</Badge>}
                </td>
                <td className="tabular-nums">{u._count.projects}</td>
                <td className="whitespace-nowrap">{date(u.createdAt)}</td>
                <td className="text-right">
                  {u.id !== user.id && (
                    <ActionButton action={setUserBlockedAction.bind(null, u.id, !u.isBlocked)} confirm={u.isBlocked ? 'Розблокувати?' : 'Заблокувати?'}>
                      {u.isBlocked ? 'Розблокувати' : 'Заблокувати'}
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
  const categories = await db.category.findMany({
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, type: true, isActive: true, _count: { select: { operations: true } } },
  })
  const groups = (['INCOME', 'EXPENSE', 'INVESTMENT'] as const).map((t) => [t, categories.filter((c) => c.type === t)] as const)
  return (
    <>
      <PageHeader title="Категорії операцій" subtitle="Довідник, спільний для всіх проєктів" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Нова категорія">
          <ActionForm action={createCategoryAction} submitLabel="Додати">
            <Field name="name" label="Назва" required />
            <Field
              name="type"
              label="Тип"
              options={[
                { value: 'INCOME', label: 'Дохід' },
                { value: 'EXPENSE', label: 'Витрата' },
                { value: 'INVESTMENT', label: 'Інвестиція' },
              ]}
            />
          </ActionForm>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          {groups.map(([type, list]) => (
            <Card key={type} title={`${TYPE_LABELS[type]} (${list.length})`}>
              <ul className="divide-y divide-slate-100">
                {list.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                    <div className={c.isActive ? '' : 'text-slate-400 line-through'}>
                      <CategoryName id={c.id} name={c.name} />
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-400">використань: {c._count.operations}</span>
                      <ActionButton action={toggleCategoryAction.bind(null, c.id)}>{c.isActive ? 'Деактивувати' : 'Активувати'}</ActionButton>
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
      <PageHeader title="Журнал аудиту" subtitle={`${total} запис(ів)`} />
      <form className="mb-4 flex max-w-md gap-2" method="get">
        <select name="action" defaultValue={action} className="input" aria-label="Тип події">
          <option value="">Усі події</option>
          {actions.map((a) => (
            <option key={a.action} value={a.action}>
              {a.action}
            </option>
          ))}
        </select>
        <button className="btn-secondary">Фільтр</button>
      </form>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Час</th>
              <th>Подія</th>
              <th>Користувач</th>
              <th>Об’єкт</th>
              <th>Деталі</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap text-xs">{dateTime(l.createdAt)}</td>
                <td>
                  <Badge tone={l.action.includes('FAILED') || l.action.includes('DENIED') ? 'red' : 'slate'}>{l.action}</Badge>
                </td>
                <td className="text-xs">{l.user?.email ?? '—'}</td>
                <td className="text-xs text-slate-500">{l.entity ? `${l.entity} ${l.entityId?.slice(0, 10) ?? ''}` : '—'}</td>
                <td className="max-w-xs truncate font-mono text-xs text-slate-500">{l.details ? JSON.stringify(l.details) : ''}</td>
                <td className="text-xs text-slate-500">{l.ip ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-4 flex items-center gap-3 text-sm">
          {page > 1 && (
            <a className="btn-secondary" href={qs(page - 1)}>
              ← Новіші
            </a>
          )}
          <span className="text-slate-500">
            Сторінка {page} з {pages}
          </span>
          {page < pages && (
            <a className="btn-secondary" href={qs(page + 1)}>
              Старіші →
            </a>
          )}
        </div>
      )}
    </>
  )
}
