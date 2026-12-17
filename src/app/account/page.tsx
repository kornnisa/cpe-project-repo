/**
 * หน้าข้อมูลบัญชีผู้ใช้และเปลี่ยนรหัสผ่าน (UC-01)
 */
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Shield, User } from 'lucide-react';
import { getSessionStatus, ROLE_LABELS } from '@/lib/auth';
import ChangePasswordForm from '@/components/ChangePasswordForm';

async function AccountContent() {
  await connection();
  const { user, expired } = await getSessionStatus();

  if (!user) {
    redirect(expired ? '/login?expired=1&next=/account' : '/login?next=/account');
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">ตั้งค่าบัญชีผู้ใช้งาน</h1>
        <p className="mt-1 text-sm text-slate-500">
          ตรวจสอบข้อมูลสิทธิ์การใช้งานและเปลี่ยนรหัสผ่านของคุณ
        </p>
      </div>

      {/* การ์ดข้อมูลบัญชี */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <User className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-900">ข้อมูลส่วนตัวและสิทธิ์ในระบบ</h2>
        </div>

        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">ชื่อ-นามสกุล</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">{user.full_name}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">อีเมลเข้าสู่ระบบ</dt>
            <dd className="mt-0.5 font-mono text-slate-900">{user.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">บทบาทสิทธิ์ (RBAC)</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {ROLE_LABELS[user.role]} ({user.role})
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">รหัสนักศึกษา</dt>
            <dd className="mt-0.5 font-mono text-slate-900">
              {user.student_code ?? '—'}
            </dd>
          </div>
        </dl>
      </section>

      {/* การ์ดเปลี่ยนรหัสผ่าน */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
          <Shield className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-900">เปลี่ยนรหัสผ่าน</h2>
        </div>

        <ChangePasswordForm />
      </section>
    </main>
  );
}

export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </main>
      }
    >
      <AccountContent />
    </Suspense>
  );
}
