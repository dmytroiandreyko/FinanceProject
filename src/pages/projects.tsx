import { createProjectAction, deleteProjectAction, updateProjectAction } from '../actions/projects.ts'
import { cancelInviteAction, revokeAccessAction, shareProjectAction } from '../actions/sharing.ts'
import { CashFlowChart, CategoryChart, PaybackChart } from '../components/charts.tsx'
import { ActionButton, ActionForm, DeleteOperationButton, Field } from '../components/form.tsx'
import { OperationForm } from '../components/operation-form.tsx'
import { Badge, Card, Empty, PageHeader, Stat } from '../components/ui.tsx'
import { CURRENCY_WORDS, PERIODICITY_ADVERB, TYPE_LABELS, UNITS, date, money, num, plural, pct, years } from '../lib/format.ts'
import { requireProjectAccess, visibleProjectsWhere } from '../server/access.ts'
import { loadProjectAnalytics, type ProjectAnalytics } from '../server/analytics.ts'
import type { SessionUser } from '../server/context.ts'
import { db } from '../server/db.ts'
import { getCurrentRates, getDiscountRate } from '../server/nbu.ts'

// ---------------------------------------------------------------- список

async function loadProjectCards(user: SessionUser) {
  const projects = await db.project.findMany({
    where: visibleProjectsWhere(user),
    orderBy: { updatedAt: 'desc' },
    select: { id: true },
  })
  return Promise.all(projects.map((p) => loadProjectAnalytics(p.id)))
}

function ProjectCards({ items }: { items: ProjectAnalytics[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map(({ project: p, summary: s }) => (
        <a key={p.id} href={`/projects/${p.id}`} className="card block p-5 transition hover:border-indigo-300 hover:shadow-md">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold text-slate-900">{p.name}</h3>
            <Badge tone={s.npv >= 0 ? 'green' : 'red'}>{s.npv >= 0 ? '▲ NPV ≥ 0' : '▼ NPV < 0'}</Badge>
          </div>
          {p.description && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{p.description}</p>}
          <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Прибуток</dt>
              <dd className="font-medium tabular-nums">{money(s.profit, p.currency)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">NPV</dt>
              <dd className="font-medium tabular-nums">{money(s.npv, p.currency)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">IRR</dt>
              <dd className="font-medium tabular-nums">{pct(s.irr)}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-slate-400">
            {p.currency} · старт {date(p.startDate)} · {plural(s.periods.length, UNITS.period)}, аналіз {PERIODICITY_ADVERB[p.periodicity]}
          </p>
        </a>
      ))}
    </div>
  )
}

export async function DashboardPage({ user }: { user: SessionUser }) {
  const [items, rates, recent] = await Promise.all([
    loadProjectCards(user),
    getCurrentRates(),
    db.operation.findMany({
      where: { project: { ownerId: user.id } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { project: { select: { name: true, currency: true, id: true } }, category: { select: { name: true } } },
    }),
  ])
  const positive = items.filter((i) => i.summary.npv >= 0).length
  const totalOps = items.reduce((s, i) => s + i.operations.length, 0)

  return (
    <>
      <PageHeader
        title={`Вітаємо, ${user.name}!`}
        subtitle="Огляд ваших бізнес-проєктів"
        actions={
          <a href="/projects/new" className="btn-primary">
            + Новий проєкт
          </a>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Проєктів" value={String(items.length)} />
        <Stat label="З NPV ≥ 0" value={`${positive} з ${items.length}`} tone={positive > 0 ? 'good' : 'neutral'} hint="ефективні інвестиції" />
        <Stat label="Операцій" value={String(totalOps)} />
        <div className="card p-4">
          <div className="text-xs font-medium tracking-wide text-slate-500 uppercase">Курси НБУ</div>
          {rates ? (
            <ul className="mt-1 grid grid-cols-2 gap-x-3 text-sm tabular-nums">
              {rates.map((r) => (
                <li key={r.cc}>
                  <span className="text-slate-500">{r.cc}</span> {num(r.rate, 4)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-500">API НБУ недоступне</p>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Проєкти</h2>
          {items.length ? (
            <ProjectCards items={items.slice(0, 6)} />
          ) : (
            <Empty title="Поки що немає проєктів">
              <a href="/projects/new" className="link">
                Створіть перший проєкт
              </a>{' '}
              та додайте операції — показники розрахуються автоматично.
            </Empty>
          )}
        </div>
        <Card title="Останні операції">
          {recent.length === 0 ? (
            <p className="text-sm text-slate-500">Операцій ще немає</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {recent.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <a href={`/projects/${o.project.id}?tab=operations`} className="block truncate font-medium text-slate-800 hover:text-indigo-700">
                      {o.category.name}
                    </a>
                    <span className="text-xs text-slate-500">
                      {o.project.name} · {date(o.date)}
                    </span>
                  </div>
                  <span className={`shrink-0 tabular-nums ${o.type === 'INCOME' ? 'text-emerald-700' : 'text-slate-700'}`}>
                    {o.type === 'INCOME' ? '+' : '−'}
                    {money(Number(o.amountBase), o.project.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}

export async function ProjectsPage({ user }: { user: SessionUser }) {
  const items = await loadProjectCards(user)
  return (
    <>
      <PageHeader
        title="Мої проєкти"
        subtitle={`${items.length} проєкт(ів)`}
        actions={
          <a href="/projects/new" className="btn-primary">
            + Новий проєкт
          </a>
        }
      />
      {items.length ? <ProjectCards items={items} /> : <Empty title="Проєктів немає">Створіть перший проєкт, щоб почати облік.</Empty>}
    </>
  )
}

export async function SharedPage({ user }: { user: SessionUser }) {
  const items = await loadProjectCards(user)
  return (
    <>
      <PageHeader title="Доступні проєкти" subtitle="Проєкти, до яких вам надано доступ для перегляду" />
      {items.length ? (
        <ProjectCards items={items} />
      ) : (
        <Empty title="Вам ще не надали доступ до жодного проєкту">Попросіть власника проєкту надіслати запрошення на ваш email.</Empty>
      )}
    </>
  )
}

// ---------------------------------------------------------------- форма проєкту

function ProjectFields({ p, suggestedRate }: { p?: ProjectAnalytics['project']; suggestedRate: { value: number; source: string } }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field name="name" label="Назва проєкту" defaultValue={p?.name} required />
      </div>
      <div className="sm:col-span-2">
        <Field name="description" label="Опис" textarea defaultValue={p?.description} />
      </div>
      <Field
        name="currency"
        label="Валюта обліку"
        defaultValue={p?.currency ?? 'UAH'}
        options={[
          { value: 'UAH', label: 'UAH — гривня' },
          { value: 'USD', label: 'USD — долар США' },
          { value: 'EUR', label: 'EUR — євро' },
        ]}
      />
      <Field name="startDate" label="Дата старту" type="date" defaultValue={p?.startDate ?? new Date().toISOString().slice(0, 10)} required />
      <Field
        name="discountRate"
        label="Ставка дисконтування, % річних"
        type="number"
        step="0.01"
        defaultValue={p?.discountRate ?? suggestedRate.value}
        hint={
          suggestedRate.source === 'nbu'
            ? `Облікова ставка НБУ: ${num(suggestedRate.value)} %`
            : `Рекомендоване значення: ${num(suggestedRate.value)} % (облікова ставка НБУ)`
        }
        required
      />
      <Field
        name="periodicity"
        label="Період аналізу"
        defaultValue={p?.periodicity ?? 'MONTH'}
        options={[
          { value: 'MONTH', label: 'Місяць' },
          { value: 'QUARTER', label: 'Квартал' },
          { value: 'YEAR', label: 'Рік' },
        ]}
      />
    </div>
  )
}

export async function ProjectNewPage() {
  const rate = await getDiscountRate()
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Новий проєкт" />
      <Card>
        <ActionForm action={createProjectAction} submitLabel="Створити проєкт">
          <ProjectFields suggestedRate={rate} />
        </ActionForm>
      </Card>
    </div>
  )
}

export async function ProjectEditPage({ id }: { id: string }) {
  await requireProjectAccess(id, 'write')
  const [a, rate] = await Promise.all([loadProjectAnalytics(id), getDiscountRate()])
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Налаштування проєкту" subtitle={<a href={`/projects/${id}`} className="link">← До проєкту</a>} />
      <Card>
        <ActionForm action={updateProjectAction} submitLabel="Зберегти" hidden={{ projectId: id }}>
          <ProjectFields p={a.project} suggestedRate={rate} />
        </ActionForm>
      </Card>
      <Card title="Небезпечна зона">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">Видалення проєкту знищить усі його операції. Дію не можна скасувати.</p>
          <ActionButton action={deleteProjectAction.bind(null, id)} confirm="Натисніть ще раз для видалення" className="btn-secondary text-red-700">
            Видалити проєкт
          </ActionButton>
        </div>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------- деталі проєкту

const TABS = [
  ['overview', 'Аналітика'],
  ['operations', 'Операції'],
  ['access', 'Доступ'],
] as const

export async function ProjectPage({ id, url }: { id: string; url: URL }) {
  const { isOwner } = await requireProjectAccess(id, 'read')
  const a = await loadProjectAnalytics(id)
  const p = a.project
  const tab = TABS.find(([k]) => k === url.searchParams.get('tab'))?.[0] ?? 'overview'
  const visibleTabs = TABS.filter(([k]) => k !== 'access' || isOwner)

  return (
    <>
      <PageHeader
        title={p.name}
        subtitle={
          <>
            {!isOwner && <>Власник: {p.ownerName} · </>}
            {p.currency} · старт {date(p.startDate)} · ставка дисконтування {num(p.discountRate)} % · аналіз {PERIODICITY_ADVERB[p.periodicity]}
            {!isOwner && (
              <>
                {' '}
                · <Badge tone="amber">лише перегляд</Badge>
              </>
            )}
          </>
        }
        actions={
          <>
            <a href={`/api/projects/${id}/report.pdf`} className="btn-secondary" download>
              ⬇ PDF
            </a>
            <a href={`/api/projects/${id}/report.xlsx`} className="btn-secondary" download>
              ⬇ XLSX
            </a>
            {isOwner && (
              <a href={`/projects/${id}/edit`} className="btn-secondary">
                Налаштування
              </a>
            )}
          </>
        }
      />
      {p.description && <p className="-mt-3 mb-6 max-w-3xl text-sm text-slate-600">{p.description}</p>}

      <nav className="mb-6 flex gap-1 border-b border-slate-200" aria-label="Розділи проєкту">
        {visibleTabs.map(([k, label]) => (
          <a
            key={k}
            href={`/projects/${id}?tab=${k}`}
            aria-current={tab === k ? 'page' : undefined}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {label}
          </a>
        ))}
      </nav>

      {tab === 'overview' && <Overview a={a} />}
      {tab === 'operations' && (
        <Operations a={a} isOwner={isOwner} editId={url.searchParams.get('edit')} page={Math.max(1, Number(url.searchParams.get('page')) || 1)} />
      )}
      {tab === 'access' && isOwner && <Access projectId={id} />}
    </>
  )
}

function Overview({ a }: { a: ProjectAnalytics }) {
  const s = a.summary
  const c = a.project.currency
  if (a.operations.length === 0) {
    return (
      <Empty title="Немає даних для аналізу">
        Додайте доходи, витрати та інвестиції на вкладці{' '}
        <a href={`/projects/${a.project.id}?tab=operations`} className="link">
          «Операції»
        </a>
        .
      </Empty>
    )
  }
  const tone = (v: number | null, good: (x: number) => boolean) => (v === null ? 'neutral' : good(v) ? 'good' : 'bad')
  const cat = (t: string) => a.byCategory.filter((x) => x.type === t)

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Доходи" value={money(s.totalIncome, c)} info="Сума всіх надходжень за проєктом у валюті проєкту (виручка, послуги, підписки тощо)." />
        <Stat label="Витрати" value={money(s.totalExpense, c)} info="Сума поточних витрат проєкту: зарплата, оренда, матеріали, податки тощо. Капіталовкладення сюди не входять." />
        <Stat
          label="Прибуток"
          value={money(s.profit, c)}
          tone={tone(s.profit, (x) => x >= 0)}
          hint="доходи мінус витрати"
          info="Операційний прибуток — різниця між доходами та поточними витратами, без урахування інвестицій."
        />
        <Stat
          label="Рентабельність"
          value={pct(s.salesMargin)}
          hint={`продажів; рентабельність витрат: ${pct(s.costProfitability)}`}
          tone={tone(s.salesMargin, (x) => x >= 0)}
          info="Рентабельність продажів — частка прибутку в доходах. Рентабельність витрат — скільки прибутку приносить кожна гривня витрат."
        />
      </div>

      <div>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Ефективність інвестицій · вкладено {money(s.totalInvestment, c)}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Stat
            label="NPV"
            value={money(s.npv, c)}
            tone={tone(s.npv, (x) => x >= 0)}
            hint={s.npv >= 0 ? 'проєкт вигідний' : 'не окупає ставку дисконтування'}
            info="Чиста приведена вартість (Net Present Value) — скільки проєкт заробить понад вкладене, у сьогоднішніх грошах. Якщо значення додатне, проєкт вигідний."
          />
          <Stat
            label="IRR"
            value={pct(s.irr)}
            tone={tone(s.irr, (x) => x >= a.project.discountRate)}
            hint={s.irr === null ? 'грошові потоки не змінюють знак' : s.irr >= a.project.discountRate ? 'вище ставки дисконтування' : 'нижче ставки дисконтування'}
            info="Внутрішня норма дохідності (Internal Rate of Return) — дохідність проєкту у відсотках річних, за якої він виходить «в нуль». Проєкт привабливий, якщо вона вища за ставку дисконтування."
          />
          <Stat
            label="PI"
            value={s.pi === null ? '—' : num(s.pi, 3)}
            tone={tone(s.pi, (x) => x >= 1)}
            hint={s.pi === null ? 'немає інвестицій' : `${num(s.pi, 2)} ${CURRENCY_WORDS[c].gen} на ${CURRENCY_WORDS[c].acc}`}
            info="Індекс прибутковості (Profitability Index) — скільки гривень доходу дає кожна вкладена гривня з урахуванням знецінення грошей. Значення від 1 і більше означає, що інвестиції окупаються."
          />
          <Stat
            label="DPP"
            value={years(s.dppYears)}
            tone={s.dppYears === null ? 'bad' : 'good'}
            hint={s.dppPeriods !== null ? plural(s.dppPeriods, UNITS[a.project.periodicity]) : 'за наявними даними'}
            info="Дисконтований строк окупності (Discounted Payback Period) — за скільки часу проєкт окупиться з урахуванням знецінення грошей."
          />
          <Stat
            label="ROI"
            value={pct(s.roi)}
            tone={tone(s.roi, (x) => x >= 0)}
            hint={s.roi === null ? 'немає інвестицій' : 'від вкладених коштів'}
            info="Рентабельність інвестицій (Return on Investment) — прибуток у відсотках від вкладених коштів: (прибуток − інвестиції) ÷ інвестиції."
          />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Грошові потоки за періодами">
          <CashFlowChart periods={s.periods} currency={c} />
        </Card>
        <Card title="Окупність: накопичений грошовий потік">
          <PaybackChart periods={s.periods} currency={c} />
          <p className="mt-2 text-xs text-slate-500">Точка перетину дисконтованої кривої з нулем — дисконтований строк окупності (DPP).</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Доходи за категоріями">
          <CategoryChart data={cat('INCOME')} currency={c} kind="income" />
        </Card>
        <Card title="Витрати за категоріями">
          <CategoryChart data={cat('EXPENSE')} currency={c} kind="expense" />
        </Card>
        <Card title="Інвестиції за категоріями">
          <CategoryChart data={cat('INVESTMENT')} currency={c} kind="investment" />
        </Card>
      </div>

      <Card title="Таблиця грошових потоків">
        <div className="-mx-5 -my-5 overflow-x-auto">
          <table className="table tabular-nums">
            <thead>
              <tr>
                <th>Період</th>
                <th className="text-right">Доходи</th>
                <th className="text-right">Витрати</th>
                <th className="text-right">Інвестиції</th>
                <th className="text-right">Чистий потік</th>
                <th className="text-right">Коефіцієнт дисконтування</th>
                <th className="text-right">Дисконтований потік</th>
                <th className="text-right">Накопичений дисконтований потік</th>
              </tr>
            </thead>
            <tbody>
              {s.periods.map((r) => (
                <tr key={r.index}>
                  <td className="whitespace-nowrap">{r.label}</td>
                  <td className="text-right">{num(r.income)}</td>
                  <td className="text-right">{num(r.expense)}</td>
                  <td className="text-right">{num(r.investment)}</td>
                  <td className={`text-right ${r.net < 0 ? 'text-red-700' : ''}`}>{num(r.net)}</td>
                  <td className="text-right text-slate-500">{num(r.discountFactor, 4)}</td>
                  <td className={`text-right ${r.discounted < 0 ? 'text-red-700' : ''}`}>{num(r.discounted)}</td>
                  <td className={`text-right font-medium ${r.cumulativeDiscounted < 0 ? 'text-red-700' : 'text-emerald-700'}`}>{num(r.cumulativeDiscounted)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

const OPS_PAGE = 50

async function Operations({ a, isOwner, editId, page }: { a: ProjectAnalytics; isOwner: boolean; editId: string | null; page: number }) {
  const p = a.project
  const pages = Math.max(1, Math.ceil(a.operations.length / OPS_PAGE))
  const current = Math.min(page, pages)
  const rows = a.operations.slice((current - 1) * OPS_PAGE, current * OPS_PAGE)
  const pageHref = (n: number) => `/projects/${p.id}?tab=operations&page=${n}`
  const categories = isOwner
    ? await db.category.findMany({ where: { isActive: true }, orderBy: [{ type: 'asc' }, { name: 'asc' }], select: { id: true, name: true, type: true } })
    : []
  const editing = editId ? a.operations.find((o) => o.id === editId) : undefined
  const typeTone = { INCOME: 'green', EXPENSE: 'slate', INVESTMENT: 'indigo' } as const

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {isOwner && (
        <div className="lg:order-2">
          <Card
            title={editing ? 'Редагування операції' : 'Нова операція'}
            actions={
              editing && (
                <a href={`/projects/${p.id}?tab=operations`} className="text-xs link">
                  Скасувати
                </a>
              )
            }
          >
            <OperationForm key={editing?.id ?? 'new'} projectId={p.id} projectCurrency={p.currency} categories={categories} operation={editing} />
          </Card>
        </div>
      )}
      <div className={isOwner ? 'lg:col-span-2' : 'lg:col-span-3'}>
        <Card title={`Операції (${a.operations.length})`}>
          {a.operations.length === 0 ? (
            <p className="text-sm text-slate-500">Операцій ще немає.</p>
          ) : (
            <div className="-mx-5 -my-5 overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Дата</th>
                    <th>Тип</th>
                    <th>Категорія</th>
                    <th className="text-right">Сума</th>
                    <th className="text-right">У валюті проєкту</th>
                    {isOwner && <th />}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((o) => (
                    <tr key={o.id} className={o.id === editId ? 'bg-indigo-50' : undefined}>
                      <td className="whitespace-nowrap">{date(o.date)}</td>
                      <td>
                        <Badge tone={typeTone[o.type]}>{TYPE_LABELS[o.type]}</Badge>
                      </td>
                      <td>
                        <div>{o.category}</div>
                        {o.description && <div className="text-xs text-slate-500">{o.description}</div>}
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums">{money(o.amount, o.currency)}</td>
                      <td className="text-right whitespace-nowrap tabular-nums">
                        {money(o.amountBase, p.currency)}
                        {o.currency !== p.currency && <div className="text-xs text-slate-400">курс {num(o.exchangeRate, 4)}</div>}
                      </td>
                      {isOwner && (
                        <td className="text-right whitespace-nowrap">
                          <a href={`/projects/${p.id}?tab=operations&edit=${o.id}`} className="mr-2 text-xs link">
                            Змінити
                          </a>
                          <DeleteOperationButton projectId={p.id} operationId={o.id} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        {pages > 1 && (
          <div className="mt-4 flex items-center gap-3 text-sm">
            {current > 1 && (
              <a className="btn-secondary" href={pageHref(current - 1)}>
                ← Новіші
              </a>
            )}
            <span className="text-slate-500">
              Сторінка {current} з {pages}
            </span>
            {current < pages && (
              <a className="btn-secondary" href={pageHref(current + 1)}>
                Старіші →
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

async function Access({ projectId }: { projectId: string }) {
  const [access, invites] = await Promise.all([
    db.projectAccess.findMany({ where: { projectId }, include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'asc' } }),
    db.projectInvite.findMany({ where: { projectId, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } }),
  ])
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card title="Надати доступ аналітику">
        <p className="mb-4 text-sm text-slate-600">
          Аналітик зможе лише переглядати показники, графіки та звіти. Якщо облікового запису ще немає — буде надіслано запрошення.
        </p>
        <ActionForm action={shareProjectAction} submitLabel="Надати доступ" hidden={{ projectId }}>
          <Field name="email" label="Email аналітика" type="email" required />
        </ActionForm>
      </Card>
      <div className="space-y-6 lg:col-span-2">
        <Card title={`Аналітики з доступом (${access.length})`}>
          {access.length === 0 ? (
            <p className="text-sm text-slate-500">Доступ ще нікому не надано.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {access.map((x) => (
                <li key={x.userId} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>
                    <span className="font-medium">{x.user.name}</span> <span className="text-slate-500">{x.user.email}</span>
                  </span>
                  <ActionButton action={revokeAccessAction.bind(null, projectId, x.userId)} confirm="Відкликати?">
                    Відкликати
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {invites.length > 0 && (
          <Card title="Надіслані запрошення">
            <ul className="divide-y divide-slate-100">
              {invites.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>
                    {i.email} <span className="text-xs text-slate-400">до {date(i.expiresAt)}</span>
                  </span>
                  <ActionButton action={cancelInviteAction.bind(null, projectId, i.id)}>Скасувати</ActionButton>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  )
}
