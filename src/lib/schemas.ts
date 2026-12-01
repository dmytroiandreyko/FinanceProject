import { z } from 'zod'

/** Усі дані з браузера вважаються недовіреними і проходять ці схеми на сервері */

const trimmed = (max: number) => z.string().trim().max(max, `Не більше ${max} символів`)
const email = z.string().trim().toLowerCase().email('Некоректний email').max(254)
const password = z
  .string()
  .min(8, 'Пароль має містити щонайменше 8 символів')
  .max(128)
  .regex(/[A-Za-zА-Яа-яІіЇїЄєҐґ]/, 'Пароль має містити літеру')
  .regex(/\d/, 'Пароль має містити цифру')
const id = z.string().min(1).max(64).regex(/^[\w-]+$/, 'Некоректний ідентифікатор')
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Некоректна дата')
  .transform((s) => new Date(s + 'T00:00:00Z'))
  .refine((d) => !Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 1990 && d.getUTCFullYear() <= 2100, 'Некоректна дата')

export const currencySchema = z.enum(['UAH', 'USD', 'EUR'])
export const operationTypeSchema = z.enum(['INCOME', 'EXPENSE', 'INVESTMENT'])

export const registerSchema = z
  .object({
    name: trimmed(100).min(2, 'Вкажіть ім’я'),
    email,
    password,
    confirm: z.string(),
    invite: z.string().max(100).optional(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Паролі не збігаються' })

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Вкажіть пароль').max(128),
  // лише локальні шляхи — захист від open redirect
  next: z
    .string()
    .max(300)
    .optional()
    .transform((v) => (v && /^\/(?!\/)[\w\-/?=&%.]*$/.test(v) ? v : undefined)),
})
export const forgotSchema = z.object({ email })
export const resetSchema = z
  .object({ token: z.string().min(10).max(100), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Паролі не збігаються' })

export const projectSchema = z.object({
  name: trimmed(120).min(2, 'Назва занадто коротка'),
  description: trimmed(2000).default(''),
  currency: currencySchema,
  discountRate: z.coerce.number({ message: 'Вкажіть число' }).min(0, 'Ставка не може бути від’ємною').max(200, 'Занадто велика ставка'),
  periodicity: z.enum(['MONTH', 'QUARTER', 'YEAR']),
  startDate: isoDate,
})

export const operationSchema = z.object({
  projectId: id,
  type: operationTypeSchema,
  categoryId: id,
  amount: z.coerce
    .number({ message: 'Вкажіть суму' })
    .positive('Сума має бути більшою за 0')
    .max(1e13, 'Занадто велика сума')
    .transform((n) => Math.round(n * 100) / 100),
  currency: currencySchema,
  date: isoDate,
  description: trimmed(500).default(''),
})

export const shareSchema = z.object({ projectId: id, email })

export const categorySchema = z.object({
  name: trimmed(80).min(2, 'Назва занадто коротка'),
  type: operationTypeSchema,
})

export const idSchema = id
export const roleSchema = z.enum(['USER', 'ANALYST', 'ADMIN'])

export function formToObject(fd: FormData): Record<string, string> {
  const o: Record<string, string> = {}
  for (const [k, v] of fd.entries()) if (typeof v === 'string' && !k.startsWith('$ACTION')) o[k] = v
  return o
}
