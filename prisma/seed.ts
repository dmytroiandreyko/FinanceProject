import 'dotenv/config'
import { randomBytes, scryptSync } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, type OperationType } from '../src/generated/prisma/client.ts'

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })

function hash(password: string) {
  const salt = randomBytes(16)
  return `scrypt$${salt.toString('base64')}$${scryptSync(password, salt, 64).toString('base64')}`
}

const CATEGORIES: [string, string, OperationType][] = [
  ['Виручка від продажу', 'Sales revenue', 'INCOME'],
  ['Послуги', 'Services', 'INCOME'],
  ['Підписки', 'Subscriptions', 'INCOME'],
  ['Інші доходи', 'Other income', 'INCOME'],
  ['Заробітна плата', 'Salaries', 'EXPENSE'],
  ['Оренда', 'Rent', 'EXPENSE'],
  ['Маркетинг', 'Marketing', 'EXPENSE'],
  ['Сировина та матеріали', 'Raw materials & supplies', 'EXPENSE'],
  ['Комунальні послуги', 'Utilities', 'EXPENSE'],
  ['Податки', 'Taxes', 'EXPENSE'],
  ['Інші витрати', 'Other expenses', 'EXPENSE'],
  ['Обладнання', 'Equipment', 'INVESTMENT'],
  ['Ремонт приміщення', 'Premises renovation', 'INVESTMENT'],
  ['Програмне забезпечення', 'Software', 'INVESTMENT'],
]

async function main() {
  for (const [name, nameEn, type] of CATEGORIES) {
    const found = await db.category.findFirst({ where: { name, type, ownerId: null } })
    if (found) await db.category.update({ where: { id: found.id }, data: { nameEn } })
    else await db.category.create({ data: { name, nameEn, type } })
  }
  const cat = Object.fromEntries((await db.category.findMany({ where: { ownerId: null } })).map((c) => [c.name, c.id]))

  const mkUser = (email: string, name: string, password: string, role: 'USER' | 'ANALYST' | 'ADMIN') =>
    db.user.upsert({
      where: { email },
      create: { email, name, role, passwordHash: hash(password), emailVerified: new Date() },
      update: {},
    })

  await mkUser('admin@finproject.local', 'Адміністратор', 'Admin12345', 'ADMIN')
  const demo = await mkUser('demo@finproject.local', 'Олена Коваль', 'Demo12345', 'USER')
  const analyst = await mkUser('analyst@finproject.local', 'Ігор Мельник', 'Analyst12345', 'ANALYST')

  if ((await db.project.count({ where: { ownerId: demo.id } })) > 0) {
    console.log('Демо-дані вже існують — пропускаю.')
    return
  }

  const op = (projectId: string, type: OperationType, category: string, amount: number, date: string, description = '') => ({
    projectId,
    type,
    categoryId: cat[category],
    amount,
    currency: 'UAH' as const,
    exchangeRate: 1,
    amountBase: amount,
    date: new Date(date + 'T00:00:00Z'),
    description,
    createdById: demo.id,
  })

  // Project 1: coffee shop, monthly analysis over 2 years
  const cafe = await db.project.create({
    data: {
      ownerId: demo.id,
      name: 'Кав’ярня «Зерно»',
      description: 'Відкриття кав’ярні в центрі міста: ремонт, обладнання та перші два роки роботи.',
      currency: 'UAH',
      discountRate: 15.5,
      periodicity: 'MONTH',
      startDate: new Date('2025-01-01T00:00:00Z'),
    },
  })
  const ops = [
    op(cafe.id, 'INVESTMENT', 'Ремонт приміщення', 420000, '2025-01-10', 'Ремонт та дизайн інтер’єру'),
    op(cafe.id, 'INVESTMENT', 'Обладнання', 380000, '2025-01-25', 'Кавомашина, кофемолки, холодильники'),
    op(cafe.id, 'INVESTMENT', 'Програмне забезпечення', 45000, '2025-02-01', 'POS-система'),
  ]
  for (let m = 1; m < 24; m++) {
    const d = (day: number) => `${2025 + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    const ramp = Math.min(1, 0.45 + m * 0.07)
    const season = 1 + 0.12 * Math.sin((m / 12) * 2 * Math.PI)
    ops.push(op(cafe.id, 'INCOME', 'Виручка від продажу', Math.round(340000 * ramp * season), d(28)))
    if (m % 3 === 0) ops.push(op(cafe.id, 'INCOME', 'Послуги', 18000 + m * 500, d(20), 'Кейтеринг'))
    ops.push(op(cafe.id, 'EXPENSE', 'Заробітна плата', 85000, d(5)))
    ops.push(op(cafe.id, 'EXPENSE', 'Оренда', 40000, d(1)))
    ops.push(op(cafe.id, 'EXPENSE', 'Сировина та матеріали', Math.round(70000 * ramp * season), d(15)))
    ops.push(op(cafe.id, 'EXPENSE', 'Комунальні послуги', 9000, d(10)))
    ops.push(op(cafe.id, 'EXPENSE', 'Податки', Math.round(340000 * ramp * season * 0.05), d(25)))
    if (m < 6) ops.push(op(cafe.id, 'EXPENSE', 'Маркетинг', 25000, d(3)))
  }
  await db.operation.createMany({ data: ops })
  await db.projectAccess.create({ data: { projectId: cafe.id, userId: analyst.id } })

  // Project 2: SaaS, quarterly analysis
  const saas = await db.project.create({
    data: {
      ownerId: demo.id,
      name: 'SaaS для обліку складу',
      description: 'Хмарний сервіс за підпискою для малого бізнесу.',
      currency: 'UAH',
      discountRate: 20,
      periodicity: 'QUARTER',
      startDate: new Date('2025-01-01T00:00:00Z'),
    },
  })
  const sOps = [op(saas.id, 'INVESTMENT', 'Програмне забезпечення', 1200000, '2025-01-15', 'Розробка MVP')]
  for (let q = 1; q < 8; q++) {
    const date = `${2025 + Math.floor(q / 4)}-${String((q % 4) * 3 + 2).padStart(2, '0')}-15`
    sOps.push(op(saas.id, 'INCOME', 'Підписки', 120000 * q * 1.4, date))
    sOps.push(op(saas.id, 'EXPENSE', 'Заробітна плата', 260000, date))
    sOps.push(op(saas.id, 'EXPENSE', 'Маркетинг', 90000, date))
  }
  await db.operation.createMany({ data: sOps })

  console.log('Seed виконано.')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
