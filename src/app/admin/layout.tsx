/**
 * Admin Layout + Server-Side RBAC Guard (โฉมสะอาดตาพร้อม Segmented Tab Navigation)
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import AdminSubNav from '@/components/admin/AdminSubNav';

export const instant = false;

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
    <div className="min-h-full">
      <section className="ui-hero-band">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <p className="font-mono text-[10px] font-semibold tracking-[0.16em] text-indigo-600">
            ADMIN CONSOLE
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            ส่วนจัดการระบบผู้ดูแล
          </h1>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-5 px-4 py-7 sm:px-6 md:grid-cols-12">
        <aside className="md:sticky md:top-20 md:col-span-3">
          <AdminSubNav totalPending={pendingProjectCount + pendingRevisionCount} />
        </aside>
        <main className="min-w-0 md:col-span-9">{children}</main>
      </div>
    </div>
  );
}
