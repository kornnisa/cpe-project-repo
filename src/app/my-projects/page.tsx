/**
 * หน้าโครงงานของฉัน (UC-07 — RBAC Guard เฉพาะ STUDENT)
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { ShieldAlert } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import MyProjectsClient from '@/components/projects/MyProjectsClient';

export default function MyProjectsPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </main>
      }
    >
      <MyProjectsContent />
    </Suspense>
  );
}

async function MyProjectsContent() {
  await connection();

  const { user, expired } = await getSessionStatus();

  if (!user) {
    redirect(
      expired ? '/login?expired=1&next=/my-projects' : '/login?next=/my-projects'
    );
  }

  if (user.role !== 'STUDENT') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm space-y-3">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">
            403 — หน้านี้สำหรับนักศึกษาเจ้าของโครงงานเท่านั้น
          </h1>
          <Link
            href="/projects"
            className="inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            ไปหน้าคลังโครงงาน
          </Link>
        </div>
      </main>
    );
  }

  const projects = await prisma.project.findMany({
    where: {
      OR: [
        { created_by: user.user_id },
        { members: { some: { user_id: user.user_id } } },
      ],
    },
    include: {
      advisor: { select: { full_name: true } },
      category: { select: { category_name: true } },
      academicYear: { select: { year_label: true } },
      program: { select: { program_name: true } },
      files: { orderBy: [{ version_number: 'desc' }, { uploaded_at: 'desc' }] },
    },
    orderBy: { project_id: 'desc' },
  });

  const serialized = projects.map((p) => ({
    project_id: p.project_id,
    title_th: p.title_th,
    title_en: p.title_en,
    abstract: p.abstract,
    status: p.status,
    reject_reason: p.reject_reason,
    advisor_name: p.advisor.full_name,
    category_name: p.category.category_name,
    year_label: p.academicYear.year_label,
    program_name: p.program.program_name,
    files: p.files.map((f) => ({
      file_id: f.file_id,
      file_type: f.file_type,
      file_name: f.file_name,
      file_size: f.file_size,
      version_number: f.version_number,
      change_note: f.change_note,
      approval_status: f.approval_status,
      reject_reason: f.reject_reason,
      is_latest: f.is_latest,
      uploaded_at: f.uploaded_at.toISOString(),
    })),
  }));

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <MyProjectsClient initialProjects={serialized} />
    </main>
  );
}
