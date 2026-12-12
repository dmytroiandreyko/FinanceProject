import { z } from 'zod'
import { normalizeAmount } from './amount.ts'

/**
 * All browser data is untrusted and goes through these schemas on the server.
 * Messages are dictionary keys (src/i18n), translated into the request locale.
 */

const trimmed = (max: number) => z.string().trim().max(max, 'v.tooLong')
const email = z.string().trim().toLowerCase().email('v.email').max(254, 'v.tooLong')
const password = z
  .string()
  .min(8, 'v.passwordMin')
  .max(128, 'v.tooLong')
  .regex(/[A-Za-zА-Яа-яІіЇїЄєҐґ]/, 'v.passwordLetter')
  .regex(/\d/, 'v.passwordDigit')
const id = z.string().min(1, 'v.id').max(64, 'v.id').regex(/^[\w-]+$/, 'v.id')
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'v.date')
  .transform((s) => new Date(s + 'T00:00:00Z'))
  .refine((d) => !Number.isNaN(d.getTime()) && d.getUTCFullYear() >= 1990 && d.getUTCFullYear() <= 2100, 'v.date')

export const currencySchema = z.enum(['UAH', 'USD', 'EUR'])
export const periodicitySchema = z.enum(['MONTH', 'QUARTER', 'YEAR'])
export const operationTypeSchema = z.enum(['INCOME', 'EXPENSE', 'INVESTMENT'])

export const registerSchema = z
  .object({
    name: trimmed(100).min(2, 'v.name'),
    email,
    password,
    confirm: z.string(),
    invite: z.string().max(100).optional(),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'v.passwordsMismatch' })

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'v.passwordRequired').max(128, 'v.tooLong'),
  // local paths only: open-redirect protection
  next: z
    .string()
    .max(300)
    .optional()
    .transform((v) => (v && /^\/(?!\/)[\w\-/?=&%.]*$/.test(v) ? v : undefined)),
})
export const forgotSchema = z.object({ email })
export const resetSchema = z
  .object({ token: z.string().min(10).max(100), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'v.passwordsMismatch' })

export const projectSchema = z.object({
  name: trimmed(120).min(2, 'v.nameShort'),
  description: trimmed(2000).default(''),
  currency: currencySchema,
  discountRate: z.coerce.number({ message: 'v.number' }).min(0, 'v.rateNegative').max(200, 'v.rateTooBig'),
  periodicity: periodicitySchema.optional(),
  startDate: isoDate,
  taxRegime: z.enum(['NONE', 'FOP1', 'FOP2', 'FOP3', 'FOP3_VAT', 'FOP_GENERAL', 'COMPANY']).optional(),
  // empty field: inflation is not taken into account
  inflationRate: z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? null : typeof v === 'string' ? v.replace(',', '.') : v),
    z.coerce.number({ message: 'v.number' }).min(0, 'v.rateNegative').max(200, 'v.rateTooBig').nullable(),
  ),
  indexOps: z.preprocess((v) => v === 'on' || v === true, z.boolean()),
  // only on creation; later the stage changes through launch / back to planning
  stage: z.enum(['PLANNING', 'ACTIVE']).optional(),
})

/** Money fields arrive grouped with spaces ("1 000 000,50") from AmountInput */
const moneyText = (v: unknown) => (typeof v === 'string' ? normalizeAmount(v) : v)

const money = z.preprocess(
  moneyText,
  z.coerce
    .number({ message: 'v.amountRequired' })
    .positive('v.amountPositive')
    .max(1e13, 'v.amountTooBig')
    .transform((n) => Math.round(n * 100) / 100),
)

export const operationSchema = z.object({
  projectId: id,
  type: operationTypeSchema,
  categoryId: id,
  amount: money,
  currency: currencySchema,
  date: isoDate,
  description: trimmed(500).default(''),
  /** Recurrence: one action creates a series of operations up to repeatUntil inclusive */
  /** New category name when "Custom category…" is selected */
  newCategory: trimmed(80).default(''),
  repeat: z.enum(['NONE', 'MONTH', 'QUARTER', 'YEAR']).default('NONE'),
  repeatUntil: z.preprocess((v) => (v === '' ? undefined : v), isoDate.optional()),
})

const optNum = (min: number, max: number) =>
  z.preprocess((v) => (v === '' || v === undefined ? undefined : moneyText(v)), z.coerce.number({ message: 'v.number' }).min(min, 'v.range').max(max, 'v.range').optional())

/** Financing tab entry; required fields depend on the type */
export const financingSchema = z
  .object({
    projectId: id,
    itemId: z.preprocess((v) => (v === '' ? undefined : v), id.optional()),
    kind: z.enum(['OWN_FUNDS', 'LOAN', 'GRANT', 'INVESTOR', 'LEASING', 'OTHER_SOURCE', 'EQUIPMENT', 'RENT', 'OTHER']),
    /** empty name: the type name is used */
    name: trimmed(100).default(''),
    amount: money,
    date: isoDate,
    rate: optNum(0, 200),
    months: optNum(1, 360).transform((v) => (v === undefined ? undefined : Math.round(v))),
    graceMonths: optNum(0, 359).transform((v) => Math.round(v ?? 0)),
    method: z.preprocess((v) => (v === '' ? undefined : v), z.enum(['ANNUITY', 'EQUAL_PRINCIPAL', 'BULLET']).optional()),
    upfront: optNum(0, 1e13),
    share: optNum(0, 100),
  })
  .superRefine((d, ctx) => {
    const need = (field: 'rate' | 'months', when: boolean) => {
      if (when && d[field] === undefined) ctx.addIssue({ code: 'custom', path: [field], message: 'v.required' })
    }
    need('rate', d.kind === 'LOAN' || d.kind === 'LEASING')
    need('months', d.kind === 'LOAN' || d.kind === 'LEASING' || d.kind === 'RENT')
    if (d.kind === 'LOAN' && d.months !== undefined && d.graceMonths >= d.months) {
      ctx.addIssue({ code: 'custom', path: ['graceMonths'], message: 'v.graceTooLong' })
    }
    if (d.kind === 'LEASING' && (d.upfront ?? 0) >= d.amount) {
      ctx.addIssue({ code: 'custom', path: ['upfront'], message: 'v.advanceTooBig' })
    }
  })

/** Admin's announcement for all users */
export const announcementSchema = z.object({
  title: trimmed(120).min(3, 'v.titleShort'),
  text: trimmed(500).min(3, 'v.textShort'),
  tone: z.enum(['INFO', 'WARNING']),
})

/** Analyst's conclusion on a shared project */
export const reviewSchema = z.object({
  projectId: id,
  verdict: z.enum(['RECOMMEND', 'CONDITIONAL', 'REJECT'], { message: 'v.verdict' }),
  text: trimmed(4000).min(20, 'v.reviewShort'),
})

/** Hired staff: a group of people in one role with the same gross salary */
export const employeeSchema = z
  .object({
    projectId: id,
    employeeId: z.preprocess((v) => (v === '' ? undefined : v), id.optional()),
    role: trimmed(80).min(1, 'v.required'),
    count: z.coerce.number({ message: 'v.number' }).int('v.number').min(1, 'v.range').max(10000, 'v.range'),
    salary: money,
    startDate: isoDate,
    endDate: z.preprocess((v) => (v === '' ? undefined : v), isoDate.optional()),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, { path: ['endDate'], message: 'v.dateOrder' })

export const shareSchema = z.object({ projectId: id, email })

export const categorySchema = z.object({
  name: trimmed(80).min(2, 'v.nameShort'),
  nameEn: trimmed(80).default(''),
  type: operationTypeSchema,
})

export const idSchema = id
export const roleSchema = z.enum(['USER', 'ANALYST', 'ADMIN'])

export function formToObject(fd: FormData): Record<string, string> {
  const o: Record<string, string> = {}
  for (const [k, v] of fd.entries()) if (typeof v === 'string' && !k.startsWith('$ACTION')) o[k] = v
  return o
}
