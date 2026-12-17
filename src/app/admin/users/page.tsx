/**
 * หน้าจัดการบัญชีผู้ใช้งาน (UC-13)
 */
import { connection } from 'next/server';
import { Suspense } from 'react';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import AdminUsersClient from '@/components/admin/AdminUsersClient';

async function AdminUsersContent() {
  await connection();

  const [currentUser, users] = await Promise.all([
    getCurrentUser(),
    prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { created_at: 'desc' }],
      select: {
        user_id: true,
        email: true,
        full_name: true,
        student_code: true,
        role: true,
        status: true,
        created_at: true,
      },
    }),
  ]);

  const serialized = users.map((u) => ({
    ...u,
    created_at: u.created_at.toISOString(),
  }));

  return (
    <AdminUsersClient
      currentAdminId={currentUser?.user_id ?? ''}
      initialUsers={serialized}
    />
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      }
    >
      <AdminUsersContent />
    </Suspense>
  );
}
