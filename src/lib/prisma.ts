/**
 * Singleton PrismaClient สำหรับ Next.js App Router
 * ป้องกันการสร้าง Connection ซ้ำซ้อนกับ MySQL ระหว่างพัฒนา (Hot Reload)
 */
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
