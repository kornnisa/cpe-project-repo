/**
 * หน้าส่งและนำเข้าโครงงานฉบับสมบูรณ์ขึ้นคลัง (UC-04, UC-05, UC-06)
 * ใช้เมนูร่วมกันระหว่าง STUDENT และ ADMIN
 */
import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import ProjectSubmitForm from '@/components/projects/ProjectSubmitForm';

export default function SubmitProjectPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-8 text-sm text-slate-500 sm:px-6">
          กำลังโหลดแบบฟอร์มส่งโครงงาน...
        </div>
      }
    >
      <SubmitProjectContent />
    </Suspense>
  );
}

async function SubmitProjectContent() {
  await connection();

  const { user, expired } = await getSessionStatus();

  if (!user) {
    redirect(
      expired ? '/login?expired=1&next=/projects/submit' : '/login?next=/projects/submit'
    );
  }

  if (user.role !== 'STUDENT' && user.role !== 'ADMIN') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm space-y-3">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">
            403 — หน้านี้สำหรับนักศึกษาและผู้ดูแลระบบเท่านั้น
          </h1>
          <Link
            href="/projects"
            className="inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            ไปหน้าคลังโครงงาน
          </Link>
        </div>
      </main>
    );
  }

  const [advisors, categories, academicYears, programs, students, keywords] =
    await Promise.all([
      prisma.user.findMany({
        where: { role: 'ADVISOR', status: 'ACTIVE' },
        orderBy: { full_name: 'asc' },
        select: { user_id: true, full_name: true },
      }),
      prisma.category.findMany({
        where: { is_active: true },
        orderBy: { category_name: 'asc' },
      }),
      prisma.academicYear.findMany({
        orderBy: { year_label: 'desc' },
      }),
      prisma.program.findMany({
        where: {
          is_active: true,
          program_name: {
            notIn: [
              'ปริญญาตรี 4 ปี (ภาคสมบท)',
              'ปริญญาตรี 4 ปี (ภาคสมทบ)',
            ],
          },
        },
        orderBy: { program_id: 'asc' },
      }),
      prisma.user.findMany({
        where: { role: 'STUDENT', status: 'ACTIVE' },
        orderBy: { student_code: 'asc' },
        select: { user_id: true, full_name: true, student_code: true },
      }),
      prisma.keyword.findMany({
        orderBy: { keyword_name: 'asc' },
        select: { keyword_name: true },
      }),
    ]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <ProjectSubmitForm
        currentUser={{
          user_id: user.user_id,
          full_name: user.full_name,
          student_code: user.student_code,
          role: user.role,
        }}
        advisors={advisors.map((a) => ({ id: a.user_id, label: a.full_name }))}
        categories={categories.map((c) => ({ id: c.category_id, label: c.category_name }))}
        academicYears={academicYears.map((y) => ({ id: y.year_id, label: y.year_label }))}
        programs={programs.map((p) => ({ id: p.program_id, label: p.program_name }))}
        students={students}
        suggestedKeywords={keywords.map((k) => k.keyword_name)}
      />
    </main>
  );
}
