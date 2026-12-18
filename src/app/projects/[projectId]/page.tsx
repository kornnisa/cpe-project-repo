/**
 * หน้ารายละเอียดโครงงาน (UC-02 & UC-03)
 * แสดงข้อมูลเมตา สมาชิก คำสำคัญ บทคัดย่อ ไฟล์ทั้ง 3 ประเภท และประวัติเวอร์ชันเล่มรายงาน
 */
import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { ArrowLeft, Calendar, FolderKanban, GraduationCap, Tag, User, Users } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import ProjectDetailClient from '@/components/projects/ProjectDetailClient';

export default function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-slate-500 sm:px-6">
          กำลังโหลดรายละเอียดโครงงาน...
        </div>
      }
    >
      <ProjectDetailContent params={params} />
    </Suspense>
  );
}

async function ProjectDetailContent({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  await connection();

  const { projectId } = await params;
  const [user, project] = await Promise.all([
    getCurrentUser(),
    prisma.project.findUnique({
      where: { project_id: projectId },
      include: {
        advisor: { select: { user_id: true, full_name: true } },
        category: { select: { category_name: true } },
        academicYear: { select: { year_label: true } },
        program: { select: { program_name: true } },
        members: true,
        keywords: { include: { keyword: true } },
        files: {
          orderBy: [{ version_number: 'desc' }, { uploaded_at: 'desc' }],
        },
      },
    }),
  ]);

  const isRelatedUser = Boolean(
    user &&
      project &&
      (user.role === 'ADMIN' ||
        project.advisor_id === user.user_id ||
        project.created_by === user.user_id ||
        project.members.some((m) => m.user_id === user.user_id))
  );

  if (!project || (project.status !== 'PUBLISHED' && !isRelatedUser)) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-3">
          <h1 className="text-lg font-bold text-slate-900">
            ไม่พบข้อมูลโครงงานหรือโครงงานนี้ยังไม่เปิดเผยแพร่
          </h1>
          <Link
            href="/projects"
            className="inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            กลับไปหน้าคลังโครงงาน
          </Link>
        </div>
      </main>
    );
  }

  const visibleFiles = project.files
    .filter((f) => f.approval_status === 'APPROVED' || (project.status !== 'PUBLISHED' && isRelatedUser))
    .map((f) => ({
      file_id: f.file_id,
      file_type: f.file_type,
      file_name: f.file_name,
      file_size: f.file_size,
      version_number: f.version_number,
      change_note: f.change_note,
      approval_status: f.approval_status,
      is_latest: f.is_latest,
      uploaded_at: f.uploaded_at.toISOString(),
    }));

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <Link
        href="/projects"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>กลับไปหน้าคลังโครงงาน</span>
      </Link>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
            <Calendar className="h-3.5 w-3.5" />
            ปีการศึกษา {project.academicYear.year_label}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-indigo-700">
            <FolderKanban className="h-3.5 w-3.5" />
            {project.category.category_name}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
            <GraduationCap className="h-3.5 w-3.5" />
            {project.program.program_name}
          </span>
          {project.status !== 'PUBLISHED' && (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">
              สถานะปัจจุบัน: {project.status}
            </span>
          )}
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            {project.title_th}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{project.title_en}</p>
        </div>

        <div className="grid grid-cols-1 gap-4 border-y border-slate-100 py-4 text-sm sm:grid-cols-2">
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <Users className="h-3.5 w-3.5" />
              คณะผู้จัดทำ ({project.members.length} คน)
            </p>
            <ul className="space-y-0.5 text-slate-800">
              {project.members.map((m) => (
                <li key={m.member_id}>
                  {m.member_name}{' '}
                  {m.student_code && (
                    <span className="font-mono text-xs text-slate-500">
                      ({m.student_code})
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <User className="h-3.5 w-3.5" />
              อาจารย์ที่ปรึกษาหลัก
            </p>
            <p className="font-medium text-slate-800">{project.advisor.full_name}</p>

            {project.keywords.length > 0 && (
              <div className="mt-3">
                <p className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-500">
                  <Tag className="h-3.5 w-3.5" />
                  คำสำคัญ
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {project.keywords.map((k) => (
                    <Link
                      key={k.keyword_id}
                      href={`/projects?q=${encodeURIComponent(k.keyword.keyword_name)}`}
                      className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                    >
                      #{k.keyword.keyword_name}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div>
          <h2 className="mb-1.5 text-sm font-bold text-slate-900">บทคัดย่อ (Abstract)</h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
            {project.abstract}
          </p>
        </div>
      </section>

      <ProjectDetailClient
        projectId={project.project_id}
        isLoggedIn={Boolean(user)}
        files={visibleFiles}
      />
    </main>
  );
}
