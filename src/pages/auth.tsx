import { forgotPasswordAction, loginAction, registerAction, resetPasswordAction } from '../actions/auth.ts'
import { ActionForm, Alert, Field } from '../components/form.tsx'
import { AuthCard } from '../components/ui.tsx'
import type { DictKey } from '../i18n/index.ts'
import { homeFor } from '../routes.tsx'
import type { SessionUser } from '../server/context.ts'
import { googleEnabled } from '../server/google.ts'
import { fmt, t } from '../server/i18n.ts'
import { verifyEmailToken } from '../server/verify-email.ts'

/** Cumulative discounted flow curve for the landing page example (illustrative points) */
const EXAMPLE_CURVE = [-845, -790, -700, -590, -470, -340, -205, -70, 60, 190, 320, 440, 560, 670, 770, 860, 945, 1010, 1073]

function ExampleCurve() {
  const w = 320
  const h = 96
  const min = Math.min(...EXAMPLE_CURVE)
  const max = Math.max(...EXAMPLE_CURVE)
  const x = (i: number) => (i / (EXAMPLE_CURVE.length - 1)) * w
  const y = (v: number) => h - ((v - min) / (max - min)) * h
  const d = EXAMPLE_CURVE.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 -4 ${w} ${h + 8}`} className="h-24 w-full overflow-visible" aria-hidden="true">
      <line x1="0" x2={w} y1={y(0)} y2={y(0)} className="stroke-slate-400 dark:stroke-slate-600" strokeDasharray="3 4" />
      <path d={d} fill="none" className="stroke-indigo-700 dark:stroke-indigo-300" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={x(7.54)} cy={y(0)} r="4" className="fill-surface stroke-indigo-700 dark:fill-slate-900 dark:stroke-indigo-300" strokeWidth="2" />
    </svg>
  )
}

export function HomePage({ user }: { user: SessionUser | null }) {
  const f = fmt()
  const features = [1, 2, 3, 4].map((i) => [t(`home.f${i}.title` as DictKey), t(`home.f${i}.text` as DictKey)])
  const metrics = (['NPV', 'IRR', 'PI', 'DPP', 'ROI'] as const).map((k) => [k, t(`home.m.${k}`)])
  const example: [string, string, boolean?][] = [
    [t('home.ex.invest'), f.money(-845000, 'UAH')],
    ['NPV', f.money(1072844, 'UAH'), true],
    ['IRR', f.pct(150.15)],
    [t('home.ex.payback'), f.years(1.04)],
  ]
  return (
    <div className="space-y-20 pb-8">
      <section className="grid items-center gap-12 pt-6 lg:grid-cols-[1.25fr_1fr] lg:pt-12">
        <div>
          <h1 className="max-w-2xl text-4xl leading-[1.1] font-semibold text-slate-900 sm:text-5xl dark:text-slate-50">{t('home.title')}</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-400">{t('home.subtitle')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            {user ? (
              <a href={homeFor(user)} className="btn-primary px-5 py-2.5">
                {t('home.goToWork')} →
              </a>
            ) : (
              <>
                <a href="/register" className="btn-primary px-5 py-2.5">
                  {t('home.start')} →
                </a>
                <a href="/login" className="btn-secondary px-5 py-2.5">
                  {t('nav.login')}
                </a>
              </>
            )}
          </div>
        </div>

        <figure className="card p-6">
          <figcaption className="flex items-baseline justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
            <span className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">{t('home.ex.title')}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{t('home.ex.period')}</span>
          </figcaption>
          <dl className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
            {example.map(([k, v, strong]) => (
              <div key={k} className="flex items-baseline justify-between py-2.5">
                <dt className="text-slate-600 dark:text-slate-400">{k}</dt>
                <dd className={`tabular-nums ${strong ? 'font-display text-lg font-semibold text-indigo-800 dark:text-indigo-300' : 'text-slate-900 dark:text-slate-100'}`}>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4">
            <ExampleCurve />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t('home.ex.note')}</p>
          </div>
        </figure>
      </section>

      <section className="grid border-t border-slate-300 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
        {features.map(([title, text], i) => (
          <div key={title} className="border-slate-300 py-6 pr-6 sm:[&:nth-child(even)]:pl-6 lg:border-l lg:pl-6 lg:first:border-l-0 lg:first:pl-0 dark:border-slate-800">
            <div className="font-display text-sm text-slate-400 tabular-nums dark:text-slate-500">{String(i + 1).padStart(2, '0')}</div>
            <h2 className="mt-2 font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-8 lg:grid-cols-[1fr_2fr]">
        <h2 className="font-display text-3xl font-semibold text-slate-900 dark:text-slate-50">{t('home.metrics')}</h2>
        <dl className="border-t border-slate-300 dark:border-slate-800">
          {metrics.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[5rem_1fr] gap-4 border-b border-slate-300 py-3 dark:border-slate-800">
              <dt className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">{k}</dt>
              <dd className="self-center text-slate-600 dark:text-slate-400">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}

function GoogleButton() {
  if (!googleEnabled()) return null
  return (
    <>
      <div className="my-5 flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500">
        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" /> {t('auth.or')} <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
      </div>
      <a href="/auth/google" className="btn-secondary w-full py-2">
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        {t('auth.google')}
      </a>
    </>
  )
}

export function LoginPage({ url }: { url: URL }) {
  const error = url.searchParams.get('error')
  const next = url.searchParams.get('next') ?? ''
  return (
    <AuthCard
      title={t('auth.login')}
      footer={
        <>
          {t('auth.noAccount')}{' '}
          <a href="/register" className="link">
            {t('auth.registerLink')}
          </a>
        </>
      }
    >
      {error && (
        <div className="mb-4">
          <Alert tone="error">{error === 'blocked' ? t('auth.err.blocked') : t('auth.err.oauth')}</Alert>
        </div>
      )}
      <ActionForm action={loginAction} submitLabel={t('auth.loginBtn')} hidden={{ next }}>
        <Field name="email" label={t('auth.email')} type="email" autoComplete="email" required />
        <Field name="password" label={t('auth.password')} type="password" autoComplete="current-password" required />
        <div className="text-right text-sm">
          <a href="/forgot-password" className="link">
            {t('auth.forgot')}
          </a>
        </div>
      </ActionForm>
      <GoogleButton />
    </AuthCard>
  )
}

export function RegisterPage({ url }: { url: URL }) {
  const invite = url.searchParams.get('invite') ?? ''
  return (
    <AuthCard
      title={invite ? t('auth.registerAnalyst') : t('auth.register')}
      footer={
        <>
          {t('auth.haveAccount')}{' '}
          <a href="/login" className="link">
            {t('auth.loginBtn')}
          </a>
        </>
      }
    >
      {invite && (
        <div className="mb-4">
          <Alert tone="info">{t('auth.inviteInfo')}</Alert>
        </div>
      )}
      <ActionForm action={registerAction} submitLabel={t('auth.registerBtn')} hidden={invite ? { invite } : undefined}>
        <Field name="name" label={t('auth.name')} autoComplete="name" required />
        <Field name="email" label={t('auth.email')} type="email" autoComplete="email" required />
        <Field name="password" label={t('auth.password')} type="password" autoComplete="new-password" hint={t('auth.passwordHint')} required />
        <Field name="confirm" label={t('auth.confirm')} type="password" autoComplete="new-password" required />
      </ActionForm>
      {!invite && <GoogleButton />}
    </AuthCard>
  )
}

export function ForgotPage() {
  return (
    <AuthCard
      title={t('auth.forgotTitle')}
      footer={
        <a href="/login" className="link">
          {t('auth.backToLogin')}
        </a>
      }
    >
      <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">{t('auth.forgotText')}</p>
      <ActionForm action={forgotPasswordAction} submitLabel={t('auth.forgotBtn')}>
        <Field name="email" label={t('auth.email')} type="email" autoComplete="email" required />
      </ActionForm>
    </AuthCard>
  )
}

export function ResetPage({ url }: { url: URL }) {
  const token = url.searchParams.get('token') ?? ''
  return (
    <AuthCard
      title={t('auth.resetTitle')}
      footer={
        <a href="/login" className="link">
          {t('auth.toLogin')}
        </a>
      }
    >
      {token ? (
        <ActionForm action={resetPasswordAction} submitLabel={t('auth.resetBtn')} hidden={{ token }}>
          <Field name="password" label={t('auth.newPassword')} type="password" autoComplete="new-password" hint={t('auth.passwordHint')} required />
          <Field name="confirm" label={t('auth.confirm')} type="password" autoComplete="new-password" required />
        </ActionForm>
      ) : (
        <Alert tone="error">{t('auth.invalidLink')}</Alert>
      )}
    </AuthCard>
  )
}

export async function VerifyPage({ url }: { url: URL }) {
  const ok = await verifyEmailToken(url.searchParams.get('token'))
  return (
    <AuthCard title={t('auth.verifyTitle')}>
      {ok ? (
        <div className="space-y-4">
          <Alert tone="success">{t('auth.verifyOk')}</Alert>
          <a href="/login" className="btn-primary">
            {t('auth.loginBtn')}
          </a>
        </div>
      ) : (
        <Alert tone="error">{t('auth.verifyFail')}</Alert>
      )}
    </AuthCard>
  )
}
