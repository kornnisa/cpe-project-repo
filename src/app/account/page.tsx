/**
 * หน้าโปรไฟล์ / ตั้งค่าบัญชี (UC-01 — เปลี่ยนรหัสผ่านด้วยตนเอง)
 */
import { redirect } from 'next/navigation';
import { KeyRound, Mail, Shield, UserCircle2 } from 'lucide-react';
import { getCurrentUser } from '@/lib/auth';
import PageHeader from '@/components/PageHeader';
import ChangePasswordForm from '@/components/ChangePasswordForm';

export const instant = false;

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'ผู้ดูแลระบบ (Admin)',
  ADVISOR: 'อาจารย์ที่ปรึกษา (Advisor)',
  STUDENT: 'นักศึกษา (Student)',
};

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/account');

  return (
    <div>
      <PageHeader
        eyebrow="ACCOUNT"
        title="บัญชีผู้ใช้ของฉัน"
        description="ดูข้อมูลบัญชีและเปลี่ยนรหัสผ่านของคุณ"
      />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="ui-card p-6 space-y-5 lg:col-span-5">
            <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <UserCircle2 className="h-7 w-7" />
              </div>
              <div>
                <p className="text-base font-bold text-slate-900">{user.full_name}</p>
                <p className="text-xs text-slate-500">{ROLE_LABEL[user.role]}</p>
              </div>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold text-slate-500">อีเมล</dt>
                  <dd className="font-medium text-slate-900">{user.email}</dd>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Shield className="h-4 w-4 text-slate-400" />
                <div>
                  <dt className="text-[11px] font-semibold text-slate-500">บทบาท</dt>
                  <dd className="font-medium text-slate-900">{ROLE_LABEL[user.role]}</dd>
                </div>
              </div>
            </dl>

            <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-[11px] leading-relaxed text-slate-500">
              หากต้องการแก้ไขชื่อหรืออีเมล กรุณาติดต่อผู้ดูแลระบบสาขา
            </p>
          </section>

          <section className="ui-card p-6 space-y-5 lg:col-span-7">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
              <KeyRound className="h-4 w-4 text-blue-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">เปลี่ยนรหัสผ่าน</h2>
                <p className="text-xs text-slate-500">รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร</p>
              </div>
            </div>
            <ChangePasswordForm />
          </section>
        </div>
      </main>
    </div>
  );
}
