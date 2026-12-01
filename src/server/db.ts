import 'server-only'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.ts'

const globalForPrisma = globalThis as unknown as { __prisma?: PrismaClient }

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
  return new PrismaClient({ adapter })
}

// один екземпляр на процес (також переживає HMR у режимі розробки)
export const db = (globalForPrisma.__prisma ??= createClient())
