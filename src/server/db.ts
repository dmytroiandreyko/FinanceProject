import 'server-only'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.ts'

const globalForPrisma = globalThis as unknown as { __prisma?: PrismaClient; __prismaClass?: typeof PrismaClient }

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
  return new PrismaClient({ adapter })
}

// один екземпляр на процес (переживає HMR у режимі розробки); якщо клієнт
// перегенеровано (prisma generate після міграції) — створюємо новий
if (globalForPrisma.__prismaClass !== PrismaClient) {
  void globalForPrisma.__prisma?.$disconnect()
  globalForPrisma.__prisma = createClient()
  globalForPrisma.__prismaClass = PrismaClient
}
export const db = globalForPrisma.__prisma!
