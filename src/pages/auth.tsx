import { forgotPasswordAction, loginAction, registerAction, resetPasswordAction } from '../actions/auth.ts'
import { ActionForm, Alert, Field } from '../components/form.tsx'
import { AuthCard } from '../components/ui.tsx'
import type { SessionUser } from '../server/context.ts'
import { googleEnabled } from '../server/google.ts'
import { verifyEmailToken } from '../server/verify-email.ts'

export function HomePage({ user }: { user: SessionUser | null }) {
  const features = [
    ['Облік операцій', 'Доходи, витрати та інвестиції за проєктами й категоріями з автоматичним перерахунком валют за курсом НБУ.'],
    ['Показники ефективності', 'NPV, IRR, PI, DPP і ROI, прибуток і рентабельність — розраховуються на сервері.'],
    ['Графіки та звіти', 'Динаміка грошових потоків, крива окупності та структура витрат. Експорт у PDF і XLSX.'],
    ['Спільна робота', 'Надавайте аналітикам доступ лише для перегляду. Розмежування прав за ролями.'],
  ]
  const metrics = [
    ['NPV', 'скільки проєкт заробить понад вкладене, у сьогоднішніх грошах'],
    ['IRR', 'дохідність проєкту у відсотках, за якої він виходить «в нуль»'],
    ['PI', 'скільки гривень доходу дає кожна вкладена гривня'],
    ['DPP', 'за скільки часу проєкт окупиться з урахуванням знецінення грошей'],
    ['ROI', 'прибуток у відсотках від вкладених коштів'],
  ]
  return (
    <div className="space-y-12">
      <section className="rounded-2xl bg-gradient-to-br from-indigo-600 to-slate-900 px-6 py-14 text-white sm:px-12">
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Фінансовий аналіз та оцінювання ефективності бізнес-проєктів
        </h1>
        <p className="mt-4 max-w-2xl text-indigo-100">
          Для малого й середнього бізнесу, стартапів і фінансових аналітиків: від обліку операцій до інвестиційних показників
          і готових звітів.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          {user ? (
            <a href={user.role === 'ADMIN' ? '/admin/users' : user.role === 'ANALYST' ? '/shared' : '/dashboard'} className="rounded-lg bg-white px-5 py-2.5 font-medium text-indigo-700 hover:bg-indigo-50">
              Перейти до роботи
            </a>
          ) : (
            <>
              <a href="/register" className="rounded-lg bg-white px-5 py-2.5 font-medium text-indigo-700 hover:bg-indigo-50">
                Почати безкоштовно
              </a>
              <a href="/login" className="rounded-lg border border-white/40 px-5 py-2.5 font-medium hover:bg-white/10">
                Увійти
              </a>
            </>
          )}
        </div>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(([t, d]) => (
          <div key={t} className="card p-5">
            <h2 className="font-semibold text-slate-900">{t}</h2>
            <p className="mt-2 text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </section>
      <section className="card p-6">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">Що рахує система</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          {metrics.map(([k, v]) => (
            <div key={k} className="flex gap-3">
              <dt className="w-12 shrink-0 font-mono font-semibold text-indigo-700">{k}</dt>
              <dd className="text-sm text-slate-600">— {v}</dd>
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
      <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
        <span className="h-px flex-1 bg-slate-200" /> або <span className="h-px flex-1 bg-slate-200" />
      </div>
      <a href="/auth/google" className="btn-secondary w-full py-2">
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        Увійти через Google
      </a>
    </>
  )
}

export function LoginPage({ url }: { url: URL }) {
  const error = url.searchParams.get('error')
  const next = url.searchParams.get('next') ?? ''
  return (
    <AuthCard
      title="Вхід"
      footer={
        <>
          Немає облікового запису?{' '}
          <a href="/register" className="link">
            Зареєструватися
          </a>
        </>
      }
    >
      {error && (
        <div className="mb-4">
          <Alert tone="error">{error === 'blocked' ? 'Обліковий запис заблоковано' : 'Не вдалося увійти через Google'}</Alert>
        </div>
      )}
      <ActionForm action={loginAction} submitLabel="Увійти" hidden={{ next }}>
        <Field name="email" label="Email" type="email" autoComplete="email" required />
        <Field name="password" label="Пароль" type="password" autoComplete="current-password" required />
        <div className="text-right text-sm">
          <a href="/forgot-password" className="link">
            Забули пароль?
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
      title={invite ? 'Реєстрація аналітика' : 'Реєстрація'}
      footer={
        <>
          Вже маєте обліковий запис?{' '}
          <a href="/login" className="link">
            Увійти
          </a>
        </>
      }
    >
      {invite && (
        <div className="mb-4">
          <Alert tone="info">Вас запрошено переглядати проєкт. Використайте email, на який надійшло запрошення.</Alert>
        </div>
      )}
      <ActionForm action={registerAction} submitLabel="Створити обліковий запис" hidden={invite ? { invite } : undefined}>
        <Field name="name" label="Ім’я" autoComplete="name" required />
        <Field name="email" label="Email" type="email" autoComplete="email" required />
        <Field name="password" label="Пароль" type="password" autoComplete="new-password" hint="Щонайменше 8 символів, літера й цифра" required />
        <Field name="confirm" label="Повторіть пароль" type="password" autoComplete="new-password" required />
      </ActionForm>
      {!invite && <GoogleButton />}
    </AuthCard>
  )
}

export function ForgotPage() {
  return (
    <AuthCard title="Відновлення пароля" footer={<a href="/login" className="link">Повернутися до входу</a>}>
      <p className="mb-4 text-sm text-slate-600">Вкажіть email — ми надішлемо посилання для встановлення нового пароля.</p>
      <ActionForm action={forgotPasswordAction} submitLabel="Надіслати посилання">
        <Field name="email" label="Email" type="email" autoComplete="email" required />
      </ActionForm>
    </AuthCard>
  )
}

export function ResetPage({ url }: { url: URL }) {
  const token = url.searchParams.get('token') ?? ''
  return (
    <AuthCard title="Новий пароль" footer={<a href="/login" className="link">Перейти до входу</a>}>
      {token ? (
        <ActionForm action={resetPasswordAction} submitLabel="Змінити пароль" hidden={{ token }}>
          <Field name="password" label="Новий пароль" type="password" autoComplete="new-password" hint="Щонайменше 8 символів, літера й цифра" required />
          <Field name="confirm" label="Повторіть пароль" type="password" autoComplete="new-password" required />
        </ActionForm>
      ) : (
        <Alert tone="error">Посилання недійсне.</Alert>
      )}
    </AuthCard>
  )
}

export async function VerifyPage({ url }: { url: URL }) {
  const ok = await verifyEmailToken(url.searchParams.get('token'))
  return (
    <AuthCard title="Підтвердження email">
      {ok ? (
        <div className="space-y-4">
          <Alert tone="success">Email підтверджено! Тепер можна увійти.</Alert>
          <a href="/login" className="btn-primary">
            Увійти
          </a>
        </div>
      ) : (
        <Alert tone="error">Посилання недійсне, застаріле або вже використане.</Alert>
      )}
    </AuthCard>
  )
}
