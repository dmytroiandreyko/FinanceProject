import {
  ArrowLeftRight,
  ChartColumn,
  Landmark,
  LayoutDashboard,
  Receipt,
  ShieldAlert,
  Target,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { createProjectAction, deleteProjectAction, updateProjectAction } from '../actions/projects.ts'
import { cancelInviteAction, revokeAccessAction, shareProjectAction } from '../actions/sharing.ts'
import { AiAssistant } from '../components/ai-assistant.tsx'
import { ScrollActiveTab } from '../components/client-controls.tsx'
import { CashFlowChart, CategoryChart, PaybackChart, PlanFactChart, SimpleChart } from '../components/charts.tsx'
import { LaunchProjectButton, SavePlanButton, UnlaunchButton } from '../components/plan-controls.tsx'
import { FinancingForm } from '../components/financing-form.tsx'
import { ActionButton, ActionForm, DeleteFinancingButton, DeleteOperationButton, DeleteSeriesButton, Field } from '../components/form.tsx'
import { OperationForm } from '../components/operation-form.tsx'
import { OpsFilter } from '../components/ops-filter.tsx'
import { PeriodPicker } from '../components/period-picker.tsx'
import { DeleteReviewButton, ReviewForm } from '../components/review-form.tsx'
import { RiskPanel } from '../components/risk.tsx'
import { DeleteEmployeeButton, EmployeeForm, PayrollSwitch } from '../components/tax-forms.tsx'
import { Badge, Card, Empty, PageHeader, Stat } from '../components/ui.tsx'
import { Switch } from '../components/ui/switch.tsx'
import type { DictKey } from '../i18n/index.ts'
import { categoryLabel, sortCategories, visibleCategoriesWhere } from '../lib/category.ts'
import { monthlyRate, type Periodicity } from '../lib/finance.ts'
import { isSource, itemSchedule, monthlyDepreciation, sourceAmount, upfrontNeed } from '../lib/financing.ts'
import { comparePlanFact, monthKey, type CategoryMonths } from '../lib/plan-fact.ts'
import { periodicitySchema } from '../lib/schemas.ts'
import { basesFor, netSalary, staffEsv, TAX_KINDS, TAX_REGIMES, type TaxKind, type TaxRegime } from '../lib/taxes.ts'
import { requireProjectAccess, visibleProjectsWhere } from '../server/access.ts'
import { aiEnabled } from '../server/ai.ts'
import { loadProjectAnalytics, type ProjectAnalytics } from '../server/analytics.ts'
import type { SessionUser } from '../server/context.ts'
import { db } from '../server/db.ts'
import { fmt } from '../server/i18n.ts'
import { getCurrentRates, getDiscountRate, getInflation } from '../server/nbu.ts'
import { latestVerdicts, loadReviews, type ReviewVerdict } from '../server/reviews.ts'

const muted = 'text-slate-500 dark:text-slate-400'
const heading = 'text-slate-900 dark:text-slate-100'

// ---------------------------------------------------------------- list

async function loadProjectCards(user: SessionUser) {
  const projects = await db.project.findMany({
    where: visibleProjectsWhere(user),
    orderBy: { updatedAt: 'desc' },
    select: { id: true },
  })
  const ids = projects.map((p) => p.id)
  // owners see the latest analyst verdict, an analyst sees their own
  const [items, verdicts] = await Promise.all([
    Promise.all(ids.map((id) => loadProjectAnalytics(id))),
    latestVerdicts(ids, user.role === 'ANALYST' ? user.id : undefined),
  ])
  return items.map((a) => ({ ...a, verdict: verdicts.get(a.project.id) ?? null }))
}

const VERDICT_TONE: Record<ReviewVerdict, 'green' | 'amber' | 'red'> = { RECOMMEND: 'green', CONDITIONAL: 'amber', REJECT: 'red' }

function ProjectCards({
  items,
  cols = 'md:grid-cols-2 xl:grid-cols-3',
}: {
  items: (ProjectAnalytics & { verdict: ReviewVerdict | null })[]
  cols?: string
}) {
  const f = fmt()
  const { t } = f
  return (
    <div className={`grid gap-4 ${cols}`}>
      {items.map(({ project: p, summary: s, simple, operations, verdict }) => {
        const now = new Date()
        const badge =
          simple.totalInvested === 0
            ? { tone: 'slate' as const, text: t('projects.badge.noInvest') }
            : simple.paybackMonth === null
              ? { tone: 'red' as const, text: t('projects.badge.never') }
              : simple.paybackMonth <= now
                ? { tone: 'green' as const, text: t('projects.badge.paid') }
                : { tone: 'amber' as const, text: t('projects.badge.will', { month: f.month(simple.paybackMonth) }) }
        const perMonth = simple.avgMonthlyProfit
        return (
        <a
          key={p.id}
          href={`/projects/${p.id}`}
          className="card group flex flex-col p-5 transition hover:border-slate-500 dark:hover:border-slate-600"
        >
          <div className="flex items-start justify-between gap-3">
            <h3 className={`font-display text-lg leading-snug font-semibold ${heading} group-hover:underline group-hover:decoration-slate-400 group-hover:underline-offset-4`}>{p.name}</h3>
            <Badge tone={badge.tone}>{badge.text}</Badge>
          </div>
          {p.description && <p className={`mt-1 line-clamp-2 text-sm ${muted}`}>{p.description}</p>}
          <div className="mt-5">
            <div className={`text-xs ${muted}`}>{t('projects.perMonth')}</div>
            <div className={`font-display text-2xl font-semibold tabular-nums ${perMonth !== null && perMonth < 0 ? 'text-red-700 dark:text-red-400' : heading}`}>
              {perMonth === null ? '—' : f.money(perMonth, p.currency)}
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
            <div>
              <dt className={`text-xs ${muted}`}>{t('projects.profit')}</dt>
              <dd className="tabular-nums">{f.money(s.profit, p.currency)}</dd>
            </div>
            <div>
              <dt className={`text-xs ${muted}`}>{t('projects.payback')}</dt>
              <dd className="tabular-nums">
                {simple.paybackMonths === null ? '—' : t('projects.paybackIn', { months: f.plural(simple.paybackMonths, 'MONTH') })}
              </dd>
            </div>
          </dl>
          {verdict && (
            <div className="mt-3 flex items-center gap-2 text-xs">
              <span className={muted}>{t('review.card')}</span>
              <Badge tone={VERDICT_TONE[verdict]}>{t(`review.v.${verdict}`)}</Badge>
            </div>
          )}
          <p className="mt-auto pt-4 text-xs text-slate-500 dark:text-slate-500">
            {t(`stage.${p.stage}`)} · {p.currency} · {t('projects.start', { date: f.date(p.startDate) })} · {t('projects.ops', { n: operations.length })}
          </p>
        </a>
        )
      })}
    </div>
  )
}

export async function DashboardPage({ user }: { user: SessionUser }) {
  const f = fmt()
  const { t } = f
  const [items, rates, recent] = await Promise.all([
    loadProjectCards(user),
    getCurrentRates(),
    db.operation.findMany({
      where: { project: { ownerId: user.id } },
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { project: { select: { name: true, currency: true, id: true } }, category: { select: { name: true, nameEn: true } } },
    }),
  ])
  const withInvest = items.filter((i) => i.simple.totalInvested > 0)
  const positive = withInvest.filter((i) => i.simple.paybackMonth !== null && i.simple.paybackMonth <= new Date()).length
  const totalOps = items.reduce((s, i) => s + i.operations.length, 0)

  return (
    <>
      <PageHeader
        title={t('dash.welcome', { name: user.name })}
        subtitle={t('dash.subtitle')}
        actions={
          <a href="/projects/new" className="btn-primary">
            {t('projects.new')}
          </a>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label={t('dash.projects')} value={String(items.length)} tone="info" />
        <Stat
          label={t('dash.positive')}
          value={withInvest.length ? t('dash.positiveOf', { n: positive, total: withInvest.length }) : '—'}
          tone={positive > 0 ? 'good' : 'neutral'}
          hint={t('dash.positiveHint')}
        />
        <Stat label={t('dash.operations')} value={String(totalOps)} tone="info" />
        <div className="card p-4">
          <div className={`text-sm ${muted}`}>{t('dash.rates')}</div>
          {rates ? (
            <ul className="mt-1 grid gap-x-3 text-sm tabular-nums sm:grid-cols-2">
              {rates.map((r) => (
                <li key={r.cc}>
                  <span className={muted}>{r.cc}</span> {f.num(r.rate, 4)}
                </li>
              ))}
            </ul>
          ) : (
            <p className={`mt-1 text-sm ${muted}`}>{t('dash.ratesDown')}</p>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <h2 className={`mb-3 text-sm font-semibold ${heading}`}>{t('nav.projects')}</h2>
          {items.length ? (
            <ProjectCards items={items.slice(0, 6)} cols="sm:grid-cols-2" />
          ) : (
            <Empty title={t('dash.noProjects')}>
              <a href="/projects/new" className="link">
                {t('dash.createFirst')}
              </a>{' '}
              {t('dash.createFirstTail')}
            </Empty>
          )}
        </div>
        <Card title={t('dash.recent')}>
          {recent.length === 0 ? (
            <p className={`text-sm ${muted}`}>{t('dash.noOps')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {recent.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <a
                      href={`/projects/${o.project.id}?tab=${o.type === 'INVESTMENT' ? 'funding' : 'operations'}`}
                      className="block truncate font-medium text-slate-800 hover:text-indigo-700 dark:text-slate-200 dark:hover:text-indigo-300"
                    >
                      {categoryLabel(o.category, f.locale)}
                    </a>
                    <span className={`text-xs ${muted}`}>
                      {o.project.name} · {f.date(o.date)}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 tabular-nums ${o.type === 'INCOME' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}
                  >
                    {o.type === 'INCOME' ? '+' : '−'}
                    {f.money(Number(o.amountBase), o.project.currency)}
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
  const { t } = fmt()
  const items = await loadProjectCards(user)
  return (
    <>
      <PageHeader
        title={t('projects.mine')}
        subtitle={t('projects.count', { n: items.length })}
        actions={
          <a href="/projects/new" className="btn-primary">
            {t('projects.new')}
          </a>
        }
      />
      {items.length ? <ProjectCards items={items} /> : <Empty title={t('projects.none')}>{t('projects.noneText')}</Empty>}
    </>
  )
}

export async function SharedPage({ user }: { user: SessionUser }) {
  const { t } = fmt()
  const items = await loadProjectCards(user)
  return (
    <>
      <PageHeader title={t('nav.shared')} subtitle={t('shared.subtitle')} />
      {items.length ? <ProjectCards items={items} /> : <Empty title={t('shared.none')}>{t('shared.noneText')}</Empty>}
    </>
  )
}

// ---------------------------------------------------------------- project form

function ProjectFields({
  p,
  regime = 'NONE',
  suggestedRate,
  inflation,
}: {
  p?: ProjectAnalytics['project']
  regime?: TaxRegime
  suggestedRate: { value: number; source: string }
  /** latest actual inflation from the NBU, suggested for new projects */
  inflation: { value: number; month: string } | null
}) {
  const f = fmt()
  const { t } = f
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field name="name" label={t('pform.name')} defaultValue={p?.name} required />
      </div>
      <div className="sm:col-span-2">
        <Field name="description" label={t('pform.description')} textarea defaultValue={p?.description} />
      </div>
      <Field
        name="currency"
        label={t('pform.currency')}
        defaultValue={p?.currency ?? 'UAH'}
        options={(['UAH', 'USD', 'EUR'] as const).map((c) => ({ value: c, label: t(`pform.cur.${c}`) }))}
      />
      <Field name="startDate" label={t('pform.startDate')} type="date" defaultValue={p?.startDate ?? new Date().toISOString().slice(0, 10)} required />
      <Field
        name="discountRate"
        label={t('pform.rate')}
        type="number"
        step="0.01"
        defaultValue={p?.discountRate ?? suggestedRate.value}
        hint={t(suggestedRate.source === 'nbu' ? 'pform.rateNbu' : 'pform.rateDefault', { rate: f.num(suggestedRate.value) })}
        required
      />
      <div className="sm:col-span-2">
        <Field
          name="taxRegime"
          label={t('tax.regime')}
          defaultValue={regime}
          options={TAX_REGIMES.map((r) => ({ value: r, label: t(`tax.regime.${r}` as DictKey) }))}
          hint={t('pform.taxHint')}
        />
      </div>
      {!p && (
        <div className="sm:col-span-2">
          <Field
            name="stage"
            label={t('stage.label')}
            defaultValue="PLANNING"
            options={(['PLANNING', 'ACTIVE'] as const).map((v) => ({ value: v, label: t(`stage.option.${v}`) }))}
            hint={t('stage.hint')}
          />
        </div>
      )}
      <div className="sm:col-span-2">
        <Field
          name="inflationRate"
          label={t('pform.inflation')}
          type="number"
          step="0.1"
          defaultValue={p ? (p.inflationRate ?? '') : (inflation?.value ?? '')}
          hint={
            inflation
              ? t('pform.inflationNbu', { rate: f.num(inflation.value), month: f.month(new Date(inflation.month)) })
              : t('pform.inflationHint')
          }
        />
      </div>
      <div className="flex items-start gap-3 text-sm sm:col-span-2">
        <Switch id="f-indexOps" name="indexOps" defaultChecked={p?.indexOps ?? false} className="mt-0.5" />
        <label htmlFor="f-indexOps" className="cursor-pointer text-slate-700 dark:text-slate-300">
          {t('pform.indexOps')}
          <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{t('pform.indexOpsHint')}</span>
        </label>
      </div>
    </div>
  )
}

export async function ProjectNewPage() {
  const { t } = fmt()
  const [rate, inflation] = await Promise.all([getDiscountRate(), getInflation()])
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t('pform.newTitle')} />
      <Card>
        <ActionForm action={createProjectAction} submitLabel={t('pform.create')}>
          <ProjectFields suggestedRate={rate} inflation={inflation} />
        </ActionForm>
      </Card>
    </div>
  )
}

export async function ProjectEditPage({ id }: { id: string }) {
  const f = fmt()
  const { t } = f
  await requireProjectAccess(id, 'write')
  const [a, rate, inflation] = await Promise.all([loadProjectAnalytics(id), getDiscountRate(), getInflation()])
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title={t('pform.settings')}
        subtitle={
          <a href={`/projects/${id}`} className="link">
            {t('pform.back')}
          </a>
        }
      />
      <Card>
        <ActionForm action={updateProjectAction} submitLabel={t('common.save')} hidden={{ projectId: id }}>
          <ProjectFields p={a.project} regime={a.taxes.regime} suggestedRate={rate} inflation={inflation} />
        </ActionForm>
      </Card>
      <Card title={t('stage.title')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="max-w-md text-sm text-slate-600 dark:text-slate-400">
            <p className="mb-1 font-medium text-slate-900 dark:text-slate-100">
              {a.project.stage === 'ACTIVE' && a.project.launchedAt
                ? t('stage.activeSince', { date: f.date(a.project.launchedAt) })
                : t(`stage.${a.project.stage}`)}
            </p>
            {t(a.project.stage === 'ACTIVE' ? 'stage.activeText' : a.operations.length > 0 ? 'stage.planningText' : 'stage.needOps')}
          </div>
          {a.project.stage === 'ACTIVE' ? (
            <UnlaunchButton projectId={id} />
          ) : (
            a.operations.length > 0 && <LaunchProjectButton projectId={id} />
          )}
        </div>
      </Card>
      <Card title={t('pform.danger')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('pform.dangerText')}</p>
          <ActionButton
            action={deleteProjectAction.bind(null, id)}
            confirm={t('pform.deleteConfirm')}
            className="btn-secondary text-red-700 dark:text-red-400"
          >
            {t('pform.delete')}
          </ActionButton>
        </div>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------- project details

const TABS = [
  ['overview', 'tab.simple'],
  // data entry: everyday cash flow first, then funding sources and taxes
  ['operations', 'tab.operations'],
  ['funding', 'tab.funding'],
  ['taxes', 'tab.taxes'],
  // analysis built on that data
  ['analytics', 'tab.overview'],
  ['plan', 'tab.plan'],
  ['risk', 'tab.risk'],
  ['access', 'tab.access'],
] as const

const TAB_ICONS: Record<(typeof TABS)[number][0], LucideIcon> = {
  overview: LayoutDashboard,
  operations: ArrowLeftRight,
  funding: Landmark,
  taxes: Receipt,
  analytics: ChartColumn,
  plan: Target,
  risk: ShieldAlert,
  access: Users,
}

export async function ProjectPage({ id, url }: { id: string; url: URL }) {
  const f = fmt()
  const { t } = f
  const { isOwner, user } = await requireProjectAccess(id, 'read')
  const period = periodicitySchema.safeParse(url.searchParams.get('period'))
  const requested = TABS.find(([k]) => k === url.searchParams.get('tab'))?.[0] ?? 'overview'
  const atParam = url.searchParams.get('at')
  const a = await loadProjectAnalytics(id, period.success ? period.data : undefined, requested === 'analytics' && atParam ? Number(atParam) : null)
  const p = a.project
  const periodQuery = period.success ? `?period=${period.data}` : ''
  // plan vs actual exists only once the business is running
  const visibleTabs = TABS.filter(([k]) => (k !== 'access' || isOwner) && (k !== 'plan' || p.stage === 'ACTIVE'))
  const tab = visibleTabs.some(([k]) => k === requested) ? requested : 'overview'

  return (
    <>
      <PageHeader
        title={p.name}
        subtitle={
          <>
            {!isOwner && <>{t('project.owner', { name: p.ownerName })} · </>}
            <Badge tone={p.stage === 'ACTIVE' ? 'green' : 'indigo'}>
              {p.stage === 'ACTIVE' && p.launchedAt ? t('stage.activeSince', { date: f.date(p.launchedAt) }) : t(`stage.${p.stage}`)}
            </Badge>{' '}
            · {p.currency} · {t('projects.start', { date: f.date(p.startDate) })} · {t('project.rate', { rate: f.num(p.discountRate) })}
            {!isOwner && (
              <>
                {' '}
                · <Badge tone="amber">{t('project.readonly')}</Badge>
              </>
            )}
          </>
        }
        actions={
          <>
            <a href={`/api/projects/${id}/report.pdf${periodQuery}`} className="btn-secondary" download>
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M10.75 2.75a.75.75 0 0 0-1.5 0v8.69L6.28 8.47a.75.75 0 0 0-1.06 1.06l4.25 4.25a.75.75 0 0 0 1.06 0l4.25-4.25a.75.75 0 1 0-1.06-1.06l-2.97 2.97V2.75Z" /><path d="M3.5 12.75a.75.75 0 0 0-1.5 0v2.5A2.75 2.75 0 0 0 4.75 18h10.5A2.75 2.75 0 0 0 18 15.25v-2.5a.75.75 0 0 0-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5Z" /></svg>
              PDF
            </a>
            <a href={`/api/projects/${id}/report.xlsx${periodQuery}`} className="btn-secondary" download>
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M10.75 2.75a.75.75 0 0 0-1.5 0v8.69L6.28 8.47a.75.75 0 0 0-1.06 1.06l4.25 4.25a.75.75 0 0 0 1.06 0l4.25-4.25a.75.75 0 1 0-1.06-1.06l-2.97 2.97V2.75Z" /><path d="M3.5 12.75a.75.75 0 0 0-1.5 0v2.5A2.75 2.75 0 0 0 4.75 18h10.5A2.75 2.75 0 0 0 18 15.25v-2.5a.75.75 0 0 0-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5Z" /></svg>
              XLSX
            </a>
            {isOwner && (
              <a href={`/projects/${id}/edit`} className="btn-secondary">
                {t('project.settings')}
              </a>
            )}
          </>
        }
      />
      {p.description && <p className="-mt-3 mb-6 max-w-3xl text-sm text-slate-600 dark:text-slate-400">{p.description}</p>}

      <div className="mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <nav
        className="flex max-w-full gap-1 overflow-x-auto whitespace-nowrap rounded-2xl border border-slate-300 bg-surface p-1 [scrollbar-width:none] dark:border-slate-800 dark:bg-slate-900"
        aria-label={t('project.tabs')}
      >
        {visibleTabs.map(([k, key]) => {
          const Icon = TAB_ICONS[k]
          return (
            <a
              key={k}
              href={`/projects/${id}?tab=${k}${period.success ? `&period=${period.data}` : ''}`}
              aria-current={tab === k ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm transition-colors ${
                tab === k
                  ? 'bg-indigo-600 font-medium text-white shadow-sm dark:bg-indigo-400 dark:text-slate-950'
                  : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="size-4" aria-hidden="true" />
              {t(key)}
            </a>
          )
        })}
      </nav>
      <ScrollActiveTab navLabel={t('project.tabs')} />
      {(tab === 'analytics' || tab === 'risk') && (
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <PeriodSwitch projectId={id} tab={tab} current={p.periodicity} />
          {tab === 'analytics' && a.operations.length > 0 && (
            <PeriodPicker
              href={`/projects/${id}?tab=analytics&period=${p.periodicity}`}
              labels={a.summary.periods.map((r) => r.label)}
              current={a.selectedIndex}
            />
          )}
        </div>
      )}
      </div>

      <AiAssistant projectId={id} projectName={p.name} enabled={aiEnabled()} />
      {p.analysisStart && ['overview', 'analytics', 'risk', 'taxes'].includes(tab) && (
        <p className="mb-6 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          {t('project.earlyOps', { from: a.summary.periods[0]?.label ?? f.date(p.analysisStart), start: f.date(p.startDate) })}{' '}
          {isOwner && (
            <a href={`/projects/${id}/edit`} className="link">
              {t('project.earlyOpsFix')}
            </a>
          )}
        </p>
      )}
      {tab === 'overview' && (
        <Reviews a={a} userId={user.id} isAnalyst={user.role === 'ANALYST'} editing={url.searchParams.get('editReview') === '1'} />
      )}
      {tab === 'overview' && <Simple a={a} />}
      {tab === 'analytics' && <Overview a={a} />}
      {tab === 'risk' && <Risk a={a} />}
      {tab === 'plan' && <PlanFact a={a} isOwner={isOwner} />}
      {tab === 'funding' && (
        <Funding a={a} isOwner={isOwner} editId={url.searchParams.get('edit')} editOpId={url.searchParams.get('editOp')} itemId={url.searchParams.get('item')} />
      )}
      {tab === 'operations' && (
        <Operations
          a={a}
          isOwner={isOwner}
          editId={url.searchParams.get('edit')}
          page={Math.max(1, Number(url.searchParams.get('page')) || 1)}
          filter={{ type: url.searchParams.get('type') ?? '', month: url.searchParams.get('month') ?? '', cat: url.searchParams.get('cat') ?? '' }}
        />
      )}
      {tab === 'taxes' && <Taxes a={a} isOwner={isOwner} editId={url.searchParams.get('editEmp')} />}
      {tab === 'access' && isOwner && <Access projectId={id} />}
    </>
  )
}

// ---------------------------------------------------------------- analyst reviews

/**
 * Analysts' conclusions on the Overview tab: the analyst writes and edits their own,
 * the owner reads them (with a note when the project data changed after the review).
 */
async function Reviews({ a, userId, isAnalyst, editing }: { a: ProjectAnalytics; userId: string; isAnalyst: boolean; editing: boolean }) {
  const f = fmt()
  const { t } = f
  const p = a.project
  const reviews = await loadReviews(p.id)
  const own = reviews.find((r) => r.authorId === userId)
  if (!isAnalyst && reviews.length === 0) return null
  const showForm = isAnalyst && (!own || editing)
  return (
    <Card title={t(isAnalyst ? 'review.titleAnalyst' : 'review.title')} className="mb-6">
      {showForm && (
        <div className={reviews.length > (own ? 1 : 0) ? 'mb-5 border-b border-slate-200 pb-5 dark:border-slate-800' : ''}>
          {!own && <p className={`mb-4 text-sm ${muted}`}>{t('review.intro')}</p>}
          <ReviewForm projectId={p.id} review={own ? { verdict: own.verdict, text: own.text } : undefined} />
          {own && (
            <a href={`/projects/${p.id}?tab=overview`} className="link mt-3 inline-block text-sm">
              {t('common.cancel')}
            </a>
          )}
        </div>
      )}
      <ul className="space-y-5">
        {reviews
          .filter((r) => !(showForm && r.authorId === userId))
          .map((r) => {
            const changed = Math.abs(r.npv - a.summary.npv) >= 0.01
            return (
              <li key={r.id}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Badge tone={VERDICT_TONE[r.verdict]}>{t(`review.v.${r.verdict}`)}</Badge>
                  <span className={`text-sm font-medium ${heading}`}>{r.authorId === userId ? t('review.you') : r.authorName}</span>
                  <span className={`text-xs ${muted}`}>{f.date(r.updatedAt)}</span>
                  {r.authorId === userId && (
                    <span className="ml-auto flex items-center gap-2">
                      <a href={`/projects/${p.id}?tab=overview&editReview=1`} className="btn-secondary px-2 py-1 text-xs">
                        {t('common.edit')}
                      </a>
                      <DeleteReviewButton projectId={p.id} />
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm whitespace-pre-line text-slate-700 dark:text-slate-300">{r.text}</p>
                {changed && (
                  <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">
                    {t('review.changed', { then: f.money(r.npv, p.currency), now: f.money(a.summary.npv, p.currency) })}
                  </p>
                )}
              </li>
            )
          })}
      </ul>
    </Card>
  )
}

// ---------------------------------------------------------------- simple overview

/** Answer to one simple question: a big number/date with an explanation below */
function Answer({
  q,
  a,
  note,
  tone = 'neutral',
}: {
  q: string
  a: string
  note?: React.ReactNode
  tone?: 'good' | 'bad' | 'neutral'
}) {
  const color = tone === 'good' ? 'text-emerald-800 dark:text-emerald-300' : tone === 'bad' ? 'text-red-700 dark:text-red-400' : heading
  return (
    <div className="card flex flex-col p-5">
      <div className={`text-sm ${muted}`}>{q}</div>
      <div className={`mt-2 font-display text-2xl leading-tight font-semibold ${color}`}>{a}</div>
      {note && <div className={`mt-2 text-sm leading-relaxed ${muted}`}>{note}</div>}
    </div>
  )
}

function Simple({ a }: { a: ProjectAnalytics }) {
  const f = fmt()
  const { t } = f
  const p = a.project
  const c = p.currency
  const s = a.simple
  if (s.months.length === 0) return <NoData projectId={p.id} />

  const now = new Date()
  const todayKey = now.getUTCFullYear() * 12 + now.getUTCMonth()
  const todayIdx = s.months.findIndex((m) => m.month.getUTCFullYear() * 12 + m.month.getUTCMonth() === todayKey)
  const rows = s.months.map((m) => ({ label: f.month(m.month), profit: m.profit, cash: m.cash }))
  const link = (tab: string, text: string) => (
    <a href={`/projects/${p.id}?tab=${tab}`} className="link">
      {text}
    </a>
  )

  // 1. Payback
  const payback =
    s.totalInvested === 0
      ? { a: t('simple.payback.noInvest'), note: <>{link('funding', t('simple.payback.addInvest'))}</>, tone: 'neutral' as const }
      : s.paybackMonth
        ? {
            a: f.month(s.paybackMonth),
            note: t('simple.payback.yes', { months: f.plural(s.paybackMonths ?? 0, 'MONTH'), invested: f.money(s.totalInvested, c) }),
            tone: 'good' as const,
          }
        : {
            a: t('simple.payback.notYet'),
            note: t('simple.payback.short', { amount: f.money(s.paybackShortfall, c), invested: f.money(s.totalInvested, c) }),
            tone: 'bad' as const,
          }

  // 2. Loans
  const loans =
    s.loans.length === 0
      ? { a: t('simple.loans.none'), note: t('simple.loans.noneNote'), tone: 'neutral' as const }
      : s.debtRemaining === 0
        ? { a: t('simple.loans.paid'), note: t('simple.loans.paidNote', { date: f.month(s.debtFreeMonth!) }), tone: 'good' as const }
        : {
            a: f.month(s.debtFreeMonth!),
            note: t('simple.loans.left', { amount: f.money(s.debtRemaining, c) }),
            tone: 'neutral' as const,
          }

  // 3. Earnings
  const earn =
    s.avgMonthlyProfit === null
      ? { a: t('simple.earn.none'), note: <>{link('operations', t('simple.earn.add'))}</>, tone: 'neutral' as const }
      : {
          a: t('simple.earn.value', { amount: f.money(s.avgMonthlyProfit, c) }),
          note: t('simple.earn.note', { months: f.plural(s.monthsWithIncome, 'MONTH') }),
          tone: s.avgMonthlyProfit >= 0 ? ('good' as const) : ('bad' as const),
        }

  // 4. Cash on hand
  const cash = !s.hasFunding
    ? { a: t('simple.cash.unknown'), note: <>{link('funding', t('simple.cash.addSources'))}</>, tone: 'neutral' as const }
    : (s.minCash ?? 0) >= 0
      ? { a: t('simple.cash.yes'), note: t('simple.cash.yesNote', { amount: f.money(s.minCash ?? 0, c), date: f.month(s.minCashMonth!) }), tone: 'good' as const }
      : { a: t('simple.cash.no'), note: t('simple.cash.noNote', { amount: f.money(-(s.minCash ?? 0), c), date: f.month(s.minCashMonth!) }), tone: 'bad' as const }

  return (
    <div className="space-y-6">
      <IncomeGapNotice a={a} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Answer q={t('simple.payback.q')} {...payback} />
        <Answer q={t('simple.loans.q')} {...loans} />
        <Answer q={t('simple.earn.q')} {...earn} />
        <Answer q={t('simple.cash.q')} {...cash} />
      </div>

      <Card title={t(s.hasFunding ? 'simple.chart.title' : 'simple.chart.titleProfit')}>
        <SimpleChart rows={rows} currency={c} showCash={s.hasFunding} todayIndex={todayIdx >= 0 ? todayIdx : null} />
        <p className={`mt-2 text-xs leading-relaxed ${muted}`}>{t(s.hasFunding ? 'simple.chart.note' : 'simple.chart.noteProfit')}</p>
      </Card>

      {s.loans.length > 0 && (
        <Card title={t('simple.loans.title')}>
          <div className="-mx-5 -my-5 overflow-x-auto">
            <table className="table tabular-nums">
              <thead>
                <tr>
                  <th>{t('fin.f.name')}</th>
                  <th className="text-right">{t('simple.col.amount')}</th>
                  <th className="text-right">{t('fin.preview.payment')}</th>
                  <th className="text-right">{t('fin.preview.interest')}</th>
                  <th>{t('simple.col.until')}</th>
                  <th className="text-right">{t('simple.col.left')}</th>
                </tr>
              </thead>
              <tbody>
                {s.loans.map((l) => (
                  <tr key={l.name + l.firstPayment.toISOString()}>
                    <td>{l.name}</td>
                    <td className="text-right">{f.money(l.amount, c)}</td>
                    <td className="text-right">{f.money(l.monthlyPayment, c)}</td>
                    <td className="text-right">{f.money(l.totalInterest, c)}</td>
                    <td className="whitespace-nowrap">{f.month(l.lastPayment)}</td>
                    <td className={`text-right ${l.paidOff ? 'text-emerald-700 dark:text-emerald-400' : ''}`}>
                      {l.paidOff ? t('simple.loans.paidShort') : f.money(l.remaining, c)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <p className={`text-sm ${muted}`}>
        {t('simple.more')} {link('analytics', t('simple.moreLink'))}
      </p>
    </div>
  )
}

function Overview({ a }: { a: ProjectAnalytics }) {
  const f = fmt()
  const { t } = f
  const s = a.summary
  const c = a.project.currency
  if (a.operations.length === 0) {
    return (
<NoData projectId={a.project.id} />
    )
  }
  const tone = (v: number | null, good: (x: number) => boolean) => (v === null ? 'neutral' : good(v) ? 'good' : 'bad')
  const cat = (type: string) => a.byCategory.filter((x) => x.type === type)
  const kinds = [
    ['INCOME', 'income'],
    ['EXPENSE', 'expense'],
    ['INVESTMENT', 'investment'],
  ] as const

  const noInvest = s.totalInvestment === 0
  const sel = a.selectedIndex
  const row = sel === null ? null : s.periods[sel]
  // the top cards follow the picked period; efficiency indicators always cover the whole project
  const income = row ? row.income : s.totalIncome
  const expense = row ? row.expense : s.totalExpense
  const profit = Math.round((income - expense) * 100) / 100
  const margin = income > 0 ? (profit / income) * 100 : null
  const costProfitability = expense > 0 ? (profit / expense) * 100 : null
  return (
    <div className="space-y-6">
      {noInvest && <NoInvestmentNotice projectId={a.project.id} />}
      <IncomeGapNotice a={a} />
      <ReliabilityNotice a={a} />
      {row && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className={`text-base font-semibold ${heading}`}>{t('period.for', { period: row.label })}</h2>
          <a href={`/projects/${a.project.id}?tab=analytics&period=${a.project.periodicity}`} className="link text-sm">
            {t('period.showAll')}
          </a>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t('stat.income')} value={f.money(income, c)} tone="info" info={t('stat.income.info')} />
        <Stat
          label={t('stat.expense')}
          value={f.money(expense, c)}
          hint={row && row.investment > 0 ? t('period.investment', { amount: f.money(row.investment, c) }) : undefined}
          info={t('stat.expense.info')}
        />
        <Stat
          label={t('stat.profit')}
          value={f.money(profit, c)}
          tone={tone(profit, (x) => x >= 0)}
          hint={t('stat.profit.hint')}
          info={t('stat.profit.info')}
        />
        <Stat
          label={t('stat.margin')}
          value={f.pct(margin === null ? null : Math.round(margin * 100) / 100)}
          hint={t('stat.margin.hint', { value: f.pct(costProfitability === null ? null : Math.round(costProfitability * 100) / 100) })}
          tone={tone(margin, (x) => x >= 0)}
          info={t('stat.margin.info')}
        />
      </div>

      <div>
        <h2 className={`mb-3 text-sm font-semibold ${heading}`}>
          {t('stat.efficiency', { amount: f.money(s.totalInvestment, c) })}
          {row && <span className={`ml-1 font-normal ${muted}`}>· {t('period.wholeNote')}</span>}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Stat
            label="NPV"
            value={f.money(s.npv, c)}
            tone={tone(s.npv, (x) => x >= 0)}
            hint={t(s.npv >= 0 ? 'stat.npv.good' : 'stat.npv.bad')}
            info={t('stat.npv.info')}
          />
          <Stat
            label="IRR"
            value={f.pct(s.irr)}
            tone={tone(s.irr, (x) => x >= a.project.discountRate)}
            hint={
              s.irr === null
                ? t('stat.irr.none')
                : s.irr > IRR_UNREALISTIC
                  ? `${t('irr.monthly', { value: f.pct(monthlyRate(s.irr)) })} · ${t('stat.irr.tooHigh')}`
                  : `${t('irr.monthly', { value: f.pct(monthlyRate(s.irr)) })} · ${t(s.irr >= a.project.discountRate ? 'stat.irr.above' : 'stat.irr.below')}`
            }
            info={t('stat.irr.info')}
          />
          <Stat
            label="PI"
            value={s.pi === null ? '—' : f.num(s.pi, 3)}
            tone={tone(s.pi, (x) => x >= 1)}
            hint={s.pi === null ? t('stat.pi.none') : t(`stat.pi.hint.${c}` as DictKey, { value: f.num(s.pi, 2) })}
            info={t('stat.pi.info')}
          />
          <Stat
            label="DPP"
            value={noInvest ? '—' : f.years(s.dppYears)}
            tone={noInvest ? 'neutral' : s.dppYears === null ? 'bad' : 'good'}
            hint={noInvest ? t('stat.pi.none') : s.dppPeriods !== null ? f.plural(s.dppPeriods, a.project.periodicity) : t('stat.dpp.none')}
            info={t('stat.dpp.info')}
          />
          <Stat
            label="ROI"
            value={f.pct(s.roi)}
            tone={tone(s.roi, (x) => x >= 0)}
            hint={s.roi === null ? t('stat.pi.none') : t('stat.roi.hint')}
            info={t('stat.roi.info')}
          />
        </div>
      </div>

      <InflationBlock a={a} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title={t('chart.cashflow')}>
          <CashFlowChart periods={s.periods} currency={c} todayIndex={a.todayIndex} selected={sel} />
          {a.todayIndex !== null && a.todayIndex < s.periods.length - 1 && <p className={`mt-2 text-xs ${muted}`}>{t('chart.planNote')}</p>}
        </Card>
        <Card title={t('chart.payback')}>
          <PaybackChart periods={s.periods} currency={c} todayIndex={a.todayIndex} selected={sel} />
          <p className={`mt-2 text-xs ${muted}`}>{t('chart.paybackNote')}</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {kinds.map(([type, kind]) => (
          <Card key={type} title={row ? `${t(`chart.byCategory.${type}`)} · ${row.label}` : t(`chart.byCategory.${type}`)}>
            <CategoryChart data={cat(type)} currency={c} kind={kind} />
          </Card>
        ))}
      </div>

      <Card title={t('table.cashflow')}>
        <div className="-mx-5 -my-5 overflow-x-auto">
          <table className="table tabular-nums">
            <thead>
              <tr>
                <th>{t('col.period')}</th>
                {(['col.income', 'col.expense', 'col.investment', 'col.net', 'col.factor', 'col.discounted', 'col.cumulativeDiscounted'] as const).map((k) => (
                  <th key={k} className="text-right">
                    {t(k)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.periods.map((r) => (
                <tr key={r.index} className={r.index === sel ? 'bg-indigo-50 font-medium dark:bg-indigo-500/10' : undefined}>
                  <td className="whitespace-nowrap">{r.label}</td>
                  <td className="text-right">{f.num(r.income)}</td>
                  <td className="text-right">{f.num(r.expense)}</td>
                  <td className="text-right">{f.num(r.investment)}</td>
                  <td className={`text-right ${r.net < 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{f.num(r.net)}</td>
                  <td className={`text-right ${muted}`}>{f.num(r.discountFactor, 4)}</td>
                  <td className={`text-right ${r.discounted < 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{f.num(r.discounted)}</td>
                  <td
                    className={`text-right font-medium ${r.cumulativeDiscounted < 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}
                  >
                    {f.num(r.cumulativeDiscounted)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

/** Results in start-date money: real rate, real IRR and deflated profit (Fisher equation) */
function InflationBlock({ a }: { a: ProjectAnalytics }) {
  const f = fmt()
  const { t } = f
  const c = a.project.currency
  const s = a.summary
  const i = a.inflation
  const muted = 'text-slate-500 dark:text-slate-400'
  if (!i) {
    return <p className={`text-xs ${muted}`}>{t('infl.off')}</p>
  }
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-300">{t('infl.title')}</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label={t('infl.rate')}
          value={f.pct(i.rate)}
          hint={t(i.indexed ? 'infl.indexed' : 'infl.notIndexed')}
          info={t('infl.rate.info')}
        />
        <Stat
          label={t('infl.realRate')}
          value={f.pct(i.realDiscountRate)}
          hint={t('infl.nominal', { value: f.pct(a.project.discountRate) })}
          info={t('infl.realRate.info')}
        />
        <Stat
          label={t('infl.realIrr')}
          value={f.pct(i.realIrr)}
          tone={i.realIrr === null ? 'neutral' : i.realIrr >= i.realDiscountRate ? 'good' : 'bad'}
          hint={i.realIrr === null ? t('stat.irr.none') : t('infl.nominal', { value: f.pct(s.irr) })}
          info={t('infl.realIrr.info')}
        />
        <Stat
          label={t('infl.realNet')}
          value={f.money(i.realNetResult, c)}
          tone={i.realNetResult >= 0 ? 'good' : 'bad'}
          hint={t('infl.nominalMoney', { value: f.money(s.netResult, c) })}
          info={t('infl.realNet.info')}
        />
      </div>
      <p className={`mt-2 text-xs ${muted}`}>{t('infl.note')}</p>
    </div>
  )
}

/** "YYYY-MM" → "MM.YYYY" */
const monthLabel = (m: string) => `${m.slice(5)}.${m.slice(0, 4)}`

/**
 * Plan vs fact: the frozen plan against the current data for the months that have already come.
 * The owner fixes (or replaces) the plan; everyone with access sees the comparison.
 */
async function PlanFact({ a, isOwner }: { a: ProjectAnalytics; isOwner: boolean }) {
  const f = fmt()
  const { t } = f
  const p = a.project
  const c = p.currency
  const baseline = await db.planBaseline.findUnique({ where: { projectId: p.id } })

  if (!baseline) {
    // running project created as such: no forecast was frozen at launch
    return (
      <Card title={t('plan.title')}>
        <div className="max-w-2xl space-y-3 text-sm text-slate-700 dark:text-slate-300">
          <p>{t('plan.introActive')}</p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t('plan.step1')}</li>
            <li>{t('plan.step2Active')}</li>
            <li>{t('plan.step3')}</li>
          </ol>
          {!isOwner ? (
            <p className={muted}>{t('plan.noneReader')}</p>
          ) : a.operations.length === 0 ? (
            <p className={muted}>{t('plan.needOps')}</p>
          ) : (
            <div className="pt-2">
              <SavePlanButton projectId={p.id} label={t('plan.fix')} />
            </div>
          )}
        </div>
      </Card>
    )
  }

  const pf = comparePlanFact(baseline.data as unknown as CategoryMonths[], a.categoryMonths, monthKey(new Date()))
  const signed = (v: number) => `${v > 0 ? '+' : ''}${f.money(v, c)}`
  const diffCls = (bad: boolean, v: number) =>
    Math.abs(v) < 0.005 ? muted : bad ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
  const profitDiff = pf.fact.profit - pf.plan.profit

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm ${muted}`}>
          {p.launchedAt && <>{t('stage.activeSince', { date: f.date(p.launchedAt) })} · </>}
          {t('plan.fixedAt', { date: f.date(baseline.createdAt) })}
        </p>
        {isOwner && (
          <div className="flex items-center gap-2">
            <SavePlanButton projectId={p.id} label={t('plan.replace')} />
          </div>
        )}
      </div>

      {pf.months.length === 0 ? (
        <Empty title={t('plan.nothingYet')}>{t('plan.nothingYetText')}</Empty>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label={t('plan.st.income')}
              value={f.money(pf.fact.income, c)}
              tone={pf.fact.income >= pf.plan.income ? 'good' : 'bad'}
              hint={t('plan.st.incomeHint', { plan: f.money(pf.plan.income, c), pct: f.pct(pf.incomeDone) })}
              info={t('plan.st.income.info')}
            />
            <Stat
              label={t('plan.st.expense')}
              value={f.money(pf.fact.expense, c)}
              tone={pf.fact.expense <= pf.plan.expense ? 'good' : 'bad'}
              hint={t('plan.st.expenseHint', { plan: f.money(pf.plan.expense, c), pct: f.pct(pf.expenseUsed) })}
              info={t('plan.st.expense.info')}
            />
            <Stat
              label={t('plan.st.profit')}
              value={f.money(pf.fact.profit, c)}
              tone={profitDiff >= 0 ? 'good' : 'bad'}
              hint={t('plan.st.profitHint', { plan: f.money(pf.plan.profit, c), diff: signed(profitDiff) })}
            />
            <Stat
              label={t('plan.st.investment')}
              value={f.money(pf.fact.investment, c)}
              hint={t('plan.st.planOnly', { plan: f.money(pf.plan.investment, c) })}
            />
          </div>

          <Card title={t('plan.chart')}>
            <PlanFactChart
              rows={pf.months.map((m) => ({ label: monthLabel(m.month), plan: m.plan.profit, fact: m.fact.profit }))}
              currency={c}
            />
            <p className={`mt-2 text-xs ${muted}`}>{t('plan.chartNote')}</p>
          </Card>

          <Card title={t('plan.byCategory')}>
            <div className="-mx-5 -my-5 overflow-x-auto">
              <table className="table tabular-nums">
                <thead>
                  <tr>
                    <th>{t('col.category')}</th>
                    <th>{t('col.type')}</th>
                    <th className="text-right">{t('plan.col.plan')}</th>
                    <th className="text-right">{t('plan.col.fact')}</th>
                    <th className="text-right">{t('plan.col.diff')}</th>
                    <th className="text-right">%</th>
                  </tr>
                </thead>
                <tbody>
                  {pf.categories.map((r) => (
                    <tr key={r.key}>
                      <td>{r.name}</td>
                      <td className={muted}>{t(`type.${r.type}`)}</td>
                      <td className="text-right">{f.num(r.plan)}</td>
                      <td className="text-right">{f.num(r.fact)}</td>
                      <td className={`text-right font-medium ${diffCls(r.unfavorable, r.diff)}`}>{signed(r.diff)}</td>
                      <td className={`text-right ${diffCls(r.unfavorable, r.diff)}`}>
                        {r.pct === null ? t('plan.unplanned') : `${r.pct > 0 ? '+' : ''}${f.num(r.pct)} %`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title={t('plan.byMonth')}>
            <div className="-mx-5 -my-5 overflow-x-auto">
              <table className="table tabular-nums">
                <thead>
                  <tr>
                    <th>{t('col.period')}</th>
                    <th className="text-right">{t('plan.col.incomePlan')}</th>
                    <th className="text-right">{t('plan.col.incomeFact')}</th>
                    <th className="text-right">{t('plan.col.expensePlan')}</th>
                    <th className="text-right">{t('plan.col.expenseFact')}</th>
                    <th className="text-right">{t('plan.col.profitDiff')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pf.months.map((m) => {
                    const d = m.fact.profit - m.plan.profit
                    return (
                      <tr key={m.month}>
                        <td className="whitespace-nowrap">
                          {monthLabel(m.month)}
                          {m.partial && <span className={`ml-1 text-xs ${muted}`}>({t('plan.partial')})</span>}
                        </td>
                        <td className={`text-right ${muted}`}>{f.num(m.plan.income)}</td>
                        <td className="text-right">{f.num(m.fact.income)}</td>
                        <td className={`text-right ${muted}`}>{f.num(m.plan.expense)}</td>
                        <td className="text-right">{f.num(m.fact.expense)}</td>
                        <td className={`text-right font-medium ${diffCls(d < 0, d)}`}>{signed(d)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <p className={`text-xs ${muted}`}>{t('plan.note')}</p>
        </>
      )}
    </div>
  )
}

function Risk({ a }: { a: ProjectAnalytics }) {
  const p = a.project
  if (a.operations.length === 0) {
    return (
<NoData projectId={p.id} />
    )
  }
  return (
    <div className="space-y-6">
      {a.summary.totalInvestment === 0 && <NoInvestmentNotice projectId={p.id} />}
      <IncomeGapNotice a={a} />
      <ReliabilityNotice a={a} />
      <RiskPanel
      // indicators always come from monthly flows, whatever grouping the page shows;
      // expenses are before taxes, which are recomputed for every scenario
      periods={a.riskBase.income.map((income, m) => ({ income, expense: a.riskBase.expense[m], investment: a.riskBase.investment[m] }))}
      baseIndex={a.riskBase.baseIndex}
      tax={a.riskBase.tax}
      discountRate={p.discountRate}
      periodicity="MONTH"
      currency={p.currency}
      />
    </div>
  )
}

/** Analysis step: how to split time for the charts, cash flow table and indicators */
function PeriodSwitch({ projectId, tab, current }: { projectId: string; tab: string; current: Periodicity }) {
  const { t } = fmt()
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={muted} title={t('period.info')}>
        {t('period.label')}
      </span>
      <div className="inline-flex rounded-full border border-slate-300 bg-surface p-0.5 dark:border-slate-700 dark:bg-slate-900" role="group" aria-label={t('period.label')}>
        {(['MONTH', 'QUARTER', 'YEAR'] as const).map((v) => (
          <a
            key={v}
            href={`/projects/${projectId}?tab=${tab}&period=${v}`}
            aria-current={v === current ? 'true' : undefined}
            className={`rounded-full px-3 py-1 text-xs ${
              v === current
                ? 'bg-indigo-600 font-medium text-white dark:bg-indigo-400 dark:text-slate-950'
                : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t(`period.${v}`)}
          </a>
        ))}
      </div>
    </div>
  )
}

function NoData({ projectId }: { projectId: string }) {
  const { t } = fmt()
  return (
    <Empty title={t('overview.empty')}>
      {t('overview.emptyText')}{' '}
      <a href={`/projects/${projectId}?tab=funding`} className="link">
        {t('overview.emptyInvest')}
      </a>{' '}
      {t('overview.emptyAnd')}{' '}
      <a href={`/projects/${projectId}?tab=operations`} className="link">
        {t('overview.emptyOps')}
      </a>
      .
    </Empty>
  )
}

/**
 * Expenses were entered for a longer span than income (e.g. a year of rent but 3 months of revenue).
 * The last months then have no income and the charts "drop", so explain why and what to do.
 */
function IncomeGapNotice({ a }: { a: ProjectAnalytics }) {
  const f = fmt()
  const { t } = f
  if (!a.lastCost) return null
  const month = (d: string) => d.slice(0, 7)
  if (a.lastIncome && month(a.lastIncome) >= month(a.lastCost)) return null
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
      {a.lastIncome ? t('plan.gap', { income: f.date(a.lastIncome), cost: f.date(a.lastCost) }) : t('plan.noIncome')}{' '}
      <a href={`/projects/${a.project.id}?tab=operations`} className="font-medium underline underline-offset-2">
        {t('plan.gapLink')}
      </a>
    </div>
  )
}

/** IRR above this (% a year) is flagged: it almost always comes from missing start-up costs or a short forecast */
const IRR_UNREALISTIC = 100
/** a forecast shorter than this (months from the project start) makes payback indicators unreliable */
const MIN_FORECAST_MONTHS = 12
/** investments below this share of the money raised suggest start-up costs were not entered */
const MIN_INVESTED_SHARE = 0.3

/**
 * Warns when the efficiency indicators rest on data that can't support them: little of the raised money
 * is entered as investment, the forecast is too short, or IRR comes out implausibly high.
 */
function ReliabilityNotice({ a }: { a: ProjectAnalytics }) {
  const f = fmt()
  const { t } = f
  const s = a.summary
  if (s.totalInvestment === 0) return null
  const c = a.project.currency
  const raised = a.financing.reduce((sum, x) => sum + sourceAmount(x), 0)
  const months = s.monthly.length - s.baseIndex
  const issues: React.ReactNode[] = []
  if (raised > 0 && s.totalInvestment < raised * MIN_INVESTED_SHARE) {
    issues.push(
      <>
        {t('reliab.invest', { raised: f.money(raised, c), invested: f.money(s.totalInvestment, c) })}{' '}
        <a href={`/projects/${a.project.id}?tab=funding`} className="font-medium underline underline-offset-2">
          {t('reliab.investLink')}
        </a>
      </>,
    )
  }
  if (months < MIN_FORECAST_MONTHS) {
    issues.push(
      <>
        {t('reliab.short', { months: f.plural(months, 'MONTH') })}{' '}
        <a href={`/projects/${a.project.id}?tab=operations`} className="font-medium underline underline-offset-2">
          {t('reliab.shortLink')}
        </a>
      </>,
    )
  }
  if (s.irr !== null && s.irr > IRR_UNREALISTIC) issues.push(t('reliab.irr', { irr: f.pct(s.irr) }))
  if (issues.length === 0) return null
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
      <p className="font-medium">{t('reliab.title')}</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5">
        {issues.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  )
}

/** Without invested money, payback, PI and ROI are meaningless, so hint where to enter it */
function NoInvestmentNotice({ projectId }: { projectId: string }) {
  const { t } = fmt()
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
      {t('invest.missing')}{' '}
      <a href={`/projects/${projectId}?tab=funding`} className="font-medium underline underline-offset-2">
        {t('invest.missingLink')}
      </a>
    </div>
  )
}

const OPS_PAGE = 50

/** Categories for the form: most used in the project first, "Other" last */
async function loadFormCategories(a: ProjectAnalytics, types: ('INCOME' | 'EXPENSE' | 'INVESTMENT')[], locale: 'uk' | 'en') {
  const usage = new Map<string, number>()
  for (const o of a.operations) if (!o.item) usage.set(o.categoryId, (usage.get(o.categoryId) ?? 0) + 1)
  const list = await db.category.findMany({
    where: { isActive: true, type: { in: types }, ...visibleCategoriesWhere(a.project.ownerId) },
    select: { id: true, name: true, nameEn: true, type: true },
  })
  return sortCategories(
    list.map((c) => ({ id: c.id, type: c.type, name: categoryLabel(c, locale) })),
    usage,
    locale,
  )
}

type OpsFilterValue = { type: string; month: string; cat: string }

async function Operations({
  a,
  isOwner,
  editId,
  page,
  filter,
}: {
  a: ProjectAnalytics
  isOwner: boolean
  editId: string | null
  page: number
  filter: OpsFilterValue
}) {
  const f = fmt()
  const { t } = f
  const p = a.project
  const types = ['INCOME', 'EXPENSE'] as const
  const all = a.operations.filter((o) => o.type !== 'INVESTMENT')
  const seriesSize = new Map<string, number>()
  for (const o of all) if (o.seriesId) seriesSize.set(o.seriesId, (seriesSize.get(o.seriesId) ?? 0) + 1)

  // Filter: type, month (YYYY-MM), category
  const list = all.filter(
    (o) => (!filter.type || o.type === filter.type) && (!filter.month || o.date.startsWith(filter.month)) && (!filter.cat || o.categoryId === filter.cat),
  )
  const filtered = list.length !== all.length
  const monthOptions = [...new Set(all.map((o) => o.date.slice(0, 7)))]
    .sort()
    .reverse()
    .map((m) => ({ value: m, label: f.month(new Date(m + '-01T00:00:00Z')) }))
  const catOptions = [...new Map(all.map((o) => [o.categoryId, { value: o.categoryId, label: o.category, type: o.type as string }])).values()].sort((x, y) =>
    x.label.localeCompare(y.label, f.locale),
  )

  const pages = Math.max(1, Math.ceil(list.length / OPS_PAGE))
  const current = Math.min(page, pages)
  const rows = list.slice((current - 1) * OPS_PAGE, current * OPS_PAGE)
  const tabBase = `/projects/${p.id}?tab=operations`
  const filterQuery = (['type', 'month', 'cat'] as const)
    .filter((k) => filter[k])
    .map((k) => `&${k}=${encodeURIComponent(filter[k])}`)
    .join('')
  const base = tabBase + filterQuery
  const pageHref = (n: number) => `${base}&page=${n}`
  const categories = isOwner ? await loadFormCategories(a, [...types], f.locale) : []
  const editing = editId ? all.find((o) => o.id === editId && !o.item) : undefined
  // The "in project currency" column is needed only when some operations use another currency
  const foreign = all.some((o) => o.currency !== p.currency)
  const typeTone = { INCOME: 'income', EXPENSE: 'expense', INVESTMENT: 'investment' } as const
  // in a running business, operations after today are still a forecast
  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="space-y-6">
      <p className={`max-w-3xl text-sm leading-relaxed ${muted}`}>{t('ops.explain')}</p>
      {p.stage === 'ACTIVE' && (
        <p className="max-w-3xl rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-100">
          {t('ops.activeHint')}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        {isOwner && (
          <div className="min-w-0 lg:order-2">
            <Card
              title={editing ? t('ops.editTitle') : t('ops.new')}
              actions={
                editing && (
                  <a href={base} className="link text-xs">
                    {t('common.cancel')}
                  </a>
                )
              }
            >
              <OperationForm key={editing?.id ?? 'new'} projectId={p.id} projectCurrency={p.currency} categories={categories} types={[...types]} operation={editing} />
            </Card>
          </div>
        )}
        <div className={`min-w-0 ${isOwner ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
          <Card title={t('ops.title', { n: all.length })}>
            {all.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <OpsFilter base={tabBase} type={filter.type} month={filter.month} cat={filter.cat} months={monthOptions} categories={catOptions} />
                {filtered && <span className={`text-xs ${muted}`}>{t('filter.found', { n: list.length })}</span>}
              </div>
            )}
            {list.length === 0 ? (
              <p className={`text-sm ${muted}`}>{t('ops.none')}</p>
            ) : (
              <div className="-mx-5 -my-5 overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>{t('col.date')}</th>
                      <th className="hidden sm:table-cell">{t('col.type')}</th>
                      <th>{t('col.category')}</th>
                      <th className="text-right">{t('col.amount')}</th>
                      {foreign && <th className="text-right">{t('col.amountBase')}</th>}
                      {isOwner && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((o) => (
                      <tr key={o.id} className={o.id === editId ? 'bg-indigo-50 dark:bg-indigo-500/15' : undefined}>
                        <td className="whitespace-nowrap">
                          {f.date(o.date)}
                          {p.stage === 'ACTIVE' && o.date > today && (
                            <div className="mt-1">
                              <Badge tone="slate">{t('ops.forecast')}</Badge>
                            </div>
                          )}
                        </td>
                        <td className="hidden sm:table-cell">
                          <Badge tone={typeTone[o.type]}>{t(`type.${o.type}`)}</Badge>
                        </td>
                        <td className="min-w-32">
                          <div>{o.category}</div>
                          <div className="mt-1 sm:hidden">
                            <Badge tone={typeTone[o.type]}>{t(`type.${o.type}`)}</Badge>
                          </div>
                          {o.description && !o.item && <div className={`text-xs ${muted}`}>{o.description}</div>}
                          {o.item && (
                            <a href={`/projects/${p.id}?tab=funding&item=${o.item.id}`} className={`text-xs underline decoration-dotted underline-offset-2 ${muted}`}>
                              {t('ops.generated', { name: o.description })}
                            </a>
                          )}
                          {o.seriesId && (
                            <div className={`text-xs ${muted}`}>
                              ↻ {t('ops.recurring', { n: seriesSize.get(o.seriesId) ?? 1 })}
                            </div>
                          )}
                        </td>
                        <td className="text-right whitespace-nowrap tabular-nums">{f.money(o.amount, o.currency)}</td>
                        {foreign && (
                          <td className="text-right whitespace-nowrap tabular-nums">
                            {f.money(o.amountBase, p.currency)}
                            {o.currency !== p.currency && (
                              <div className="text-xs text-slate-400 dark:text-slate-500">{t('ops.rate', { rate: f.num(o.exchangeRate, 4) })}</div>
                            )}
                          </td>
                        )}
                        {isOwner && (
                          <td className="text-right whitespace-nowrap">
                            {!o.item && (
                              <div className="inline-flex items-center gap-1.5">
                                <a href={`${base}&edit=${o.id}`} className="btn-secondary px-2 py-1 text-xs">
                                  <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><path d="M13.59 3.59a2 2 0 0 1 2.82 2.82l-8.5 8.5a2 2 0 0 1-.9.52l-3 .82a.5.5 0 0 1-.62-.61l.82-3a2 2 0 0 1 .52-.9l8.86-8.15Z" /></svg>
                                  <span className="sr-only sm:not-sr-only">{t('common.edit')}</span>
                                </a>
                                <DeleteOperationButton projectId={p.id} operationId={o.id} />
                                {o.seriesId && (seriesSize.get(o.seriesId) ?? 0) > 1 && (
                                  <DeleteSeriesButton projectId={p.id} seriesId={o.seriesId} count={seriesSize.get(o.seriesId) ?? 0} />
                                )}
                              </div>
                            )}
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
                  {t('common.newer')}
                </a>
              )}
              <span className={muted}>{t('common.pageOf', { page: current, pages })}</span>
              {current < pages && (
                <a className="btn-secondary" href={pageHref(current + 1)}>
                  {t('common.older')}
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- financing

async function Funding({
  a,
  isOwner,
  editId,
  editOpId,
  itemId,
}: {
  a: ProjectAnalytics
  isOwner: boolean
  editId: string | null
  editOpId: string | null
  itemId: string | null
}) {
  const f = fmt()
  const { t } = f
  const p = a.project
  const c = p.currency
  const base = `/projects/${p.id}?tab=funding`
  const sources = a.financing.filter((x) => isSource(x.kind))
  const uses = a.financing.filter((x) => !isSource(x.kind) || x.kind === 'LEASING')
  const manual = a.operations.filter((o) => o.type === 'INVESTMENT' && !o.item)
  const opsCount = new Map<string, number>()
  for (const o of a.operations) if (o.item) opsCount.set(o.item.id, (opsCount.get(o.item.id) ?? 0) + 1)

  const totalSources = a.financing.reduce((s, x) => s + sourceAmount(x), 0)
  const totalNeeds = a.financing.reduce((s, x) => s + upfrontNeed(x), 0) + manual.reduce((s, o) => s + o.amountBase, 0)
  const balance = totalSources - totalNeeds
  const totalInterest = a.financing.reduce((s, x) => s + (itemSchedule(x)?.totalInterest ?? 0), 0)

  const editing = editId ? a.financing.find((x) => x.id === editId) : undefined
  // An investment entered manually (as an operation) is edited with the regular operation form
  const editingOp = editOpId ? manual.find((o) => o.id === editOpId) : undefined
  const investCategories = editingOp ? await loadFormCategories(a, ['INVESTMENT'], f.locale) : []
  const selected = itemId ? a.financing.find((x) => x.id === itemId) : undefined
  const schedule = selected ? itemSchedule(selected) : null

  const facts = (x: ProjectAnalytics['financing'][number]) => {
    const s = itemSchedule(x)
    const m = (v: number) => f.money(v, c)
    switch (x.kind) {
      case 'LOAN':
        return t('fin.fact.loan', { rate: f.num(x.rate ?? 0), months: x.months ?? 0, payment: m(s!.regularPayment), interest: m(s!.totalInterest) })
      case 'LEASING':
        return t('fin.fact.leasing', { upfront: m(x.upfront ?? 0), rate: f.num(x.rate ?? 0), months: x.months ?? 0, payment: m(s!.regularPayment) })
      case 'RENT':
        return t('fin.fact.rent', { months: x.months ?? 0, upfront: m(x.upfront ?? 0) })
      case 'EQUIPMENT': {
        const d = monthlyDepreciation(x)
        return d === null ? '' : t('fin.fact.equipment', { dep: m(d) })
      }
      case 'INVESTOR':
        return x.share ? t('fin.fact.investor', { share: f.num(x.share) }) : ''
      default:
        return ''
    }
  }

  const Row = ({ x, amount }: { x: ProjectAnalytics['financing'][number]; amount: number }) => {
    const fact = facts(x)
    const n = opsCount.get(x.id) ?? 0
    return (
      <li className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3 ${x.id === itemId || x.id === editId ? '-mx-5 bg-indigo-50 px-5 dark:bg-indigo-500/15' : ''}`}>
        <div className="min-w-0">
          <div className="font-medium text-slate-900 dark:text-slate-100">{x.name}</div>
          <div className={`text-xs ${muted}`}>
            {t(`fin.kind.${x.kind}`)} · {f.date(x.date.toISOString().slice(0, 10))}
            {n > 0 && <> · {t('projects.ops', { n })}</>}
          </div>
          {fact && <div className={`mt-0.5 text-xs ${muted}`}>{fact}</div>}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="mr-2 font-medium tabular-nums">{f.money(amount, c)}</span>
          {(x.kind === 'LOAN' || x.kind === 'LEASING') && (
            <a href={`${base}&item=${x.id}#schedule`} className="btn-secondary px-2 py-1 text-xs">
              {t('fin.schedule')}
            </a>
          )}
          {isOwner && (
            <>
              <a href={`${base}&edit=${x.id}`} className="btn-secondary px-2 py-1 text-xs">
                {t('common.edit')}
              </a>
              <DeleteFinancingButton projectId={p.id} itemId={x.id} />
            </>
          )}
        </div>
      </li>
    )
  }

  return (
    <div className="space-y-6">
      <p className={`max-w-3xl text-sm leading-relaxed ${muted}`}>{t('fin.intro')}</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t('fin.total.sources')} value={f.money(totalSources, c)} hint={t('fin.total.sourcesHint')} />
        <Stat label={t('fin.total.needs')} value={f.money(totalNeeds, c)} hint={t('fin.total.needsHint')} />
        {sources.length === 0 ? (
          <Stat label={t('fin.total.noSources')} value="—" hint={t('fin.total.noSourcesHint')} />
        ) : (
          <Stat
            label={balance >= 0 ? t('fin.total.left') : t('fin.total.short')}
            value={f.money(Math.abs(balance), c)}
            tone={balance >= 0 ? 'good' : 'bad'}
            hint={t('fin.total.balanceHint')}
          />
        )}
        <Stat label={t('fin.total.interest')} value={f.money(totalInterest, c)} hint={t('fin.total.interestHint')} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {isOwner && (
          <div className="min-w-0 lg:order-2">
            <Card
              title={editingOp ? t('fin.editInvest') : editing ? t('fin.edit') : t('fin.new')}
              actions={
                (editing || editingOp) && (
                  <a href={base} className="link text-xs">
                    {t('common.cancel')}
                  </a>
                )
              }
            >
              {editingOp ? (
                <OperationForm
                  key={editingOp.id}
                  projectId={p.id}
                  projectCurrency={c}
                  categories={investCategories}
                  types={['INVESTMENT']}
                  operation={editingOp}
                />
              ) : (
                <FinancingForm
                  key={editing?.id ?? 'new'}
                  projectId={p.id}
                  currency={c}
                  item={editing && { ...editing, date: editing.date.toISOString().slice(0, 10) }}
                />
              )}
            </Card>
          </div>
        )}
        <div className={`min-w-0 space-y-6 ${isOwner ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
          <Card title={t('fin.sources')}>
            {sources.length === 0 ? (
              <p className={`text-sm ${muted}`}>{t('fin.sourcesEmpty')}</p>
            ) : (
              <ul className="-my-3 divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {sources.map((x) => (
                  <Row key={x.id} x={x} amount={sourceAmount(x)} />
                ))}
              </ul>
            )}
          </Card>
          <Card title={t('fin.uses')}>
            {uses.length === 0 && manual.length === 0 ? (
              <p className={`text-sm ${muted}`}>{t('fin.usesEmpty')}</p>
            ) : (
              <ul className="-my-3 divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {uses.map((x) => (
                  <Row key={x.id} x={x} amount={x.amount} />
                ))}
                {manual.map((o) => (
                  <li
                    key={o.id}
                    className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3 ${o.id === editOpId ? '-mx-5 bg-indigo-50 px-5 dark:bg-indigo-500/15' : ''}`}
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{o.description || o.category}</div>
                      <div className={`text-xs ${muted}`}>
                        {o.category} · {f.date(o.date)} · {t('fin.manual')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="mr-2 font-medium tabular-nums">{f.money(o.amountBase, c)}</span>
                      {isOwner && (
                        <>
                          <a href={`${base}&editOp=${o.id}`} className="btn-secondary px-2 py-1 text-xs">
                            {t('common.edit')}
                          </a>
                          <DeleteOperationButton projectId={p.id} operationId={o.id} />
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {selected && schedule && (
        <div id="schedule">
          <Card
            title={t('fin.schedule.title', { name: selected.name })}
            actions={
              <a href={base} className="link text-xs">
                {t('fin.schedule.close')}
              </a>
            }
          >
            <div className="-mx-5 -my-5 overflow-x-auto">
              <table className="table tabular-nums">
                <thead>
                  <tr>
                    <th>{t('fin.col.n')}</th>
                    <th>{t('fin.col.date')}</th>
                    <th className="text-right">{t('fin.col.payment')}</th>
                    <th className="text-right">{t('fin.col.interest')}</th>
                    <th className="text-right">{t('fin.col.principal')}</th>
                    <th className="text-right">{t('fin.col.balance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.rows.map((r) => (
                    <tr key={r.n}>
                      <td>{r.n}</td>
                      <td className="whitespace-nowrap">{f.date(r.date.toISOString().slice(0, 10))}</td>
                      <td className="text-right font-medium">{f.num(r.payment)}</td>
                      <td className="text-right">{f.num(r.interest)}</td>
                      <td className="text-right">{f.num(r.principal)}</td>
                      <td className={`text-right ${muted}`}>{f.num(r.balance)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td colSpan={2}>{t('fin.col.total')}</td>
                    <td className="text-right">{f.num(schedule.totalPaid)}</td>
                    <td className="text-right">{f.num(schedule.totalInterest)}</td>
                    <td className="text-right">{f.num(schedule.totalPaid - schedule.totalInterest)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- taxes

function Taxes({ a, isOwner, editId }: { a: ProjectAnalytics; isOwner: boolean; editId: string | null }) {
  const f = fmt()
  const { t } = f
  const p = a.project
  const c = p.currency
  const base = `/projects/${p.id}?tab=taxes`
  const { regime, payrollInOps, employees, lines, uahPerUnit } = a.taxes
  const editing = editId ? employees.find((e) => e.id === editId) : undefined

  const isTax = (k: TaxKind) => k !== 'SALARY'
  const totalTax = lines.filter((l) => isTax(l.kind)).reduce((s, l) => s + l.amount, 0)
  const totalSalary = lines.filter((l) => l.kind === 'SALARY').reduce((s, l) => s + l.amount, 0)
  const months = new Set(lines.map((l) => l.month)).size
  const burden = a.summary.totalIncome > 0 ? (totalTax / a.summary.totalIncome) * 100 : null

  // per-year breakdown, only the kinds that occur
  const years = [...new Set(lines.map((l) => l.month.slice(0, 4)))].sort()
  const kinds = TAX_KINDS.filter((k) => lines.some((l) => l.kind === k))
  const cell = (y: string, k: TaxKind) => lines.filter((l) => l.kind === k && l.month.startsWith(y)).reduce((s, l) => s + l.amount, 0)
  const year = new Date().getFullYear()
  const bases = basesFor(year)

  return (
    <div className="space-y-6">
      <p className={`max-w-3xl text-sm leading-relaxed ${muted}`}>{t('tax.intro')}</p>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label={t('tax.total')} value={f.money(totalTax, c)} hint={t('tax.totalHint')} />
        <Stat label={t('tax.perMonth')} value={months ? f.money(totalTax / months, c) : '—'} hint={t('tax.perMonthHint')} />
        <Stat label={t('tax.burden')} value={f.pct(burden)} hint={t('tax.burdenHint')} tone="info" />
        <Stat label={t('tax.payroll')} value={payrollInOps ? t('tax.payrollOps') : f.money(totalSalary, c)} hint={t('tax.payrollHint')} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {isOwner && (
          <div className="min-w-0 space-y-6 lg:order-2">
            <Card
              title={editing ? t('tax.emp.edit') : t('tax.emp.new')}
              actions={
                editing && (
                  <a href={base} className="link text-xs">
                    {t('common.cancel')}
                  </a>
                )
              }
            >
              <EmployeeForm key={editing?.id ?? 'new'} projectId={p.id} employee={editing} />
            </Card>
          </div>
        )}

        <div className={`min-w-0 space-y-6 ${isOwner ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
          <Card
            title={t('tax.regime.title', { regime: t(`tax.regime.${regime}` as DictKey) })}
            actions={
              isOwner && (
                <a href={`/projects/${p.id}/edit`} className="link text-xs">
                  {t('tax.regime.change')}
                </a>
              )
            }
          >
            <p className={`text-sm leading-relaxed ${muted}`}>{t(`tax.regime.${regime}.how` as DictKey)}</p>
            {regime === 'FOP1' && employees.length > 0 && <p className="mt-2 text-sm text-peach-700 dark:text-peach-300">{t('tax.fop1Staff')}</p>}
            {c !== 'UAH' && (
              <p className={`mt-2 text-sm ${uahPerUnit === null ? 'text-peach-700 dark:text-peach-300' : muted}`}>
                {uahPerUnit === null ? t('tax.fxMissing') : t('tax.fx', { cc: c, rate: f.money(uahPerUnit, 'UAH') })}
              </p>
            )}
          </Card>

          <Card title={t('tax.emp.title')}>
            {isOwner && (
              <div className="mb-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                <PayrollSwitch projectId={p.id} checked={payrollInOps} />
              </div>
            )}
            {employees.length === 0 ? (
              <p className={`text-sm ${muted}`}>{t('tax.emp.empty')}</p>
            ) : (
              <ul className="-my-3 divide-y divide-slate-200 text-sm dark:divide-slate-800">
                {employees.map((e) => {
                  const esv = staffEsv(e.salary, year, uahPerUnit ?? 1)
                  return (
                    <li
                      key={e.id}
                      className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3 ${e.id === editId ? '-mx-5 bg-indigo-50 px-5 dark:bg-indigo-500/15' : ''}`}
                    >
                      <div className="min-w-0">
                        <div className={`font-medium ${heading}`}>
                          {e.role}
                          {e.count > 1 && <span className={`font-normal ${muted}`}> × {e.count}</span>}
                        </div>
                        <div className={`text-xs ${muted}`}>
                          {f.date(e.startDate)} — {e.endDate ? f.date(e.endDate) : t('tax.emp.open')}
                        </div>
                        <div className={`mt-0.5 text-xs ${muted}`}>
                          {t('tax.emp.fact', { net: f.money(netSalary(e.salary), c), esv: f.money(esv, c), cost: f.money(e.salary + esv, c) })}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="mr-2 font-medium tabular-nums">{f.money(e.salary * e.count, c)}</span>
                        {isOwner && (
                          <>
                            <a href={`${base}&editEmp=${e.id}`} className="btn-secondary px-2 py-1 text-xs">
                              {t('common.edit')}
                            </a>
                            <DeleteEmployeeButton projectId={p.id} employeeId={e.id} />
                          </>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          <Card title={t('tax.byYear')}>
            {lines.length === 0 ? (
              <p className={`text-sm ${muted}`}>{t(regime === 'NONE' ? 'tax.noRegime' : 'tax.noData')}</p>
            ) : (
              <div className="-mx-5 -my-5 overflow-x-auto">
                <table className="table tabular-nums">
                  <thead>
                    <tr>
                      <th>{t('tax.col.kind')}</th>
                      {years.map((y) => (
                        <th key={y} className="text-right">
                          {y}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {kinds.map((k) => (
                      <tr key={k}>
                        <td className={k === 'SALARY' ? muted : ''}>{t(`tax.kind.${k}` as DictKey)}</td>
                        {years.map((y) => (
                          <td key={y} className={`text-right ${k === 'SALARY' ? muted : ''}`}>
                            {f.num(cell(y, k))}
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr className="font-semibold">
                      <td>{t('tax.col.totalTax')}</td>
                      {years.map((y) => (
                        <td key={y} className="text-right">
                          {f.num(kinds.filter(isTax).reduce((s, k) => s + cell(y, k), 0))}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <p className={`text-xs leading-relaxed ${muted}`}>
            {t('tax.note', { year, minWage: f.money(bases.minWage, 'UAH'), subsistence: f.money(bases.subsistence, 'UAH') })}
          </p>
        </div>
      </div>
    </div>
  )
}

async function Access({ projectId }: { projectId: string }) {
  const f = fmt()
  const { t } = f
  const [access, invites] = await Promise.all([
    db.projectAccess.findMany({
      where: { projectId },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    db.projectInvite.findMany({ where: { projectId, acceptedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } }),
  ])
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card title={t('access.grantTitle')}>
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">{t('access.grantText')}</p>
        <ActionForm action={shareProjectAction} submitLabel={t('access.grant')} hidden={{ projectId }}>
          <Field name="email" label={t('access.email')} type="email" required />
        </ActionForm>
      </Card>
      <div className="space-y-6 lg:col-span-2">
        <Card title={t('access.list', { n: access.length })}>
          {access.length === 0 ? (
            <p className={`text-sm ${muted}`}>{t('access.none')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {access.map((x) => (
                <li key={x.userId} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>
                    <span className="font-medium">{x.user.name}</span> <span className={muted}>{x.user.email}</span>
                  </span>
                  <ActionButton action={revokeAccessAction.bind(null, projectId, x.userId)} confirm={t('access.revokeConfirm')}>
                    {t('access.revoke')}
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {invites.length > 0 && (
          <Card title={t('access.invites')}>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {invites.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span>
                    {i.email} <span className="text-xs text-slate-400 dark:text-slate-500">{t('common.until', { date: f.date(i.expiresAt) })}</span>
                  </span>
                  <ActionButton action={cancelInviteAction.bind(null, projectId, i.id)}>{t('common.cancel')}</ActionButton>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  )
}
