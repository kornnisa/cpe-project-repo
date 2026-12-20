/**
 * หน้ารายละเอียดโครงงาน (UC-02 & UC-03) — คลังโครงงาน + ประวัติการแก้ไขรายบท
 */
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import ProjectDetailWorkspace from '@/components/projects/ProjectDetailWorkspace';

export const instant = false;

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const [user, project] = await Promise.all([
    getCurrentUser(),
    prisma.project.findUnique({
      where: { project_id: projectId },
      include: {
        advisor: { select: { user_id: true, full_name: true } },
        category: { select: { category_name: true } },
        academicYear: { select: { year_label: true } },
        program: { select: { program_id: true, program_name: true } },
        members: {
          select: {
            user_id: true,
            member_id: true,
            member_name: true,
            student_code: true,
          },
        },
        keywords: { include: { keyword: true } },
        files: {
          orderBy: [{ version_number: 'desc' }, { uploaded_at: 'desc' }],
        },
        chapterSubmissions: {
          orderBy: [{ chapter_title: 'asc' }, { version_number: 'desc' }],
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
        <div className="ui-card space-y-4 p-8">
          <h1 className="text-lg font-bold text-slate-900">
            ไม่พบข้อมูลโครงงานหรือโครงงานนี้ยังไม่เปิดเผยแพร่
          </h1>
          <Link href="/" className="ui-btn-primary">
            กลับหน้าคลังโครงงาน
          </Link>
        </div>
      </main>
    );
  }

  const visibleFiles = project.files
    .filter(
      (f) =>
        f.approval_status === 'APPROVED' ||
        (project.status !== 'PUBLISHED' && isRelatedUser)
    )
    .map((f) => ({
      file_id: f.file_id,
      file_type: f.file_type,
      file_name: f.file_name,
      file_size: f.file_size,
      version_number: f.version_number,
      approval_status: f.approval_status,
      is_latest: f.is_latest,
      uploaded_at: f.uploaded_at.toISOString(),
    }));

  const chapterHistory = project.chapterSubmissions.map((s) => ({
    submission_id: s.submission_id,
    chapter_title: s.chapter_title,
    version_number: s.version_number,
    file_name: s.file_name,
    status: s.status,
    submitted_at: s.submitted_at.toISOString(),
  }));

  return (
    <div>
      <section className="ui-hero-band">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <Link
            href="/"
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1e3a8a]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>คลังโครงงานทั้งหมด</span>
          </Link>

          <div className="min-w-0 space-y-2">
            <h1 className="text-xl font-bold leading-snug text-slate-900 sm:text-2xl">
              {project.title_th}
            </h1>
            <p className="text-sm text-slate-500">{project.title_en}</p>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
        <ProjectDetailWorkspace
          projectId={project.project_id}
          titleTh={project.title_th}
          yearLabel={project.academicYear.year_label}
          advisorName={project.advisor.full_name}
          approvedAt={project.approved_at ? project.approved_at.toISOString() : null}
          members={project.members}
          keywords={project.keywords.map((k) => k.keyword.keyword_name)}
          abstractText={project.abstract}
          isLoggedIn={Boolean(user)}
          files={visibleFiles}
          chapterSubmissions={chapterHistory}
        />
      </main>
    </div>
  );
}
