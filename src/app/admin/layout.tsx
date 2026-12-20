/**
 * Admin Layout + Server-Side RBAC Guard (โฉมสะอาดตาพร้อม Segmented Tab Navigation)
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import AdminSubNav from '@/components/admin/AdminSubNav';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, expired } = await getSessionStatus();

  if (!user) {
    redirect(
      expired ? '/login?expired=1&next=/admin/approvals' : '/login?next=/admin/approvals'
    );
  }

  if (user.role !== 'ADMIN') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="ui-card p-8 space-y-3">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">
            403 — ไม่มีสิทธิ์เข้าถึงส่วนผู้ดูแลระบบ
          </h1>
          <p className="text-sm text-slate-600">
            หน้านี้จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น
          </p>
          <Link href="/" className="ui-btn-primary mt-2">
            กลับหน้าหลัก
          </Link>
        </div>
      </main>
    );
  }

  const [pendingProjectCount, pendingRevisionCount] = await Promise.all([
    prisma.project.count({ where: { status: 'PENDING' } }),
    prisma.projectFile.count({
      where: {
        file_type: 'REPORT',
        approval_status: 'PENDING',
        project: { status: 'PUBLISHED' },
      },
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6">
      <AdminSubNav totalPending={pendingProjectCount + pendingRevisionCount} />
      {children}
    </div>
  );
}
