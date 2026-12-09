import 'server-only'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.ts'

const globalForPrisma = globalThis as unknown as { __prisma?: PrismaClient; __prismaClass?: typeof PrismaClient }

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
  return new PrismaClient({ adapter })
}

// one instance per process (survives HMR in development); if the client
// was regenerated (prisma generate after a migration), create a new one
if (globalForPrisma.__prismaClass !== PrismaClient) {
  void globalForPrisma.__prisma?.$disconnect()
  globalForPrisma.__prisma = createClient()
  globalForPrisma.__prismaClass = PrismaClient
}
export const db = globalForPrisma.__prisma!
