/**
 * Admin Layout + Server-Side RBAC Guard
 * ป้องกันไม่ให้ Guest, Student หรือ Advisor เข้าถึงทุกหน้าภายใต้ /admin/*
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Database, ShieldAlert, Users } from 'lucide-react';
import { getSessionStatus } from '@/lib/auth';

async function AdminGuard({ children }: { children: React.ReactNode }) {
  await connection();
  const { user, expired } = await getSessionStatus();

  if (!user) {
    redirect(expired ? '/login?expired=1&next=/admin/users' : '/login?next=/admin/users');
  }

  if (user.role !== 'ADMIN') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm space-y-3">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">
            403 — ไม่มีสิทธิ์เข้าถึงส่วนผู้ดูแลระบบ
          </h1>
          <p className="text-sm text-slate-600">
            หน้านี้จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น
          </p>
          <Link
            href="/"
            className="inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            กลับหน้าหลัก
          </Link>
        </div>
      </main>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      {/* แถบเมนูย่อยของ Admin */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-4">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Users className="h-4 w-4" />
          <span>จัดการบัญชีผู้ใช้งาน (UC-13)</span>
        </Link>

        <Link
          href="/admin/master-data"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          <Database className="h-4 w-4" />
          <span>จัดการข้อมูลพื้นฐานระบบ (UC-14)</span>
        </Link>
      </div>

      {children}
    </div>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </main>
      }
    >
      <AdminGuard>{children}</AdminGuard>
    </Suspense>
  );
}
