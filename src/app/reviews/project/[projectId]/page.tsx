/**
 * ระดับที่ 2 (/reviews/project/[projectId]): แสดงรายการบททั้งหมดของโครงงานที่คลิกเลือกเข้ามา
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import ProjectChaptersClient from '@/components/reviews/ProjectChaptersClient';

export const instant = false;

export default async function ReviewProjectChaptersPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const { user, expired } = await getSessionStatus();

  if (!user) {
    redirect(
      expired
        ? `/login?expired=1&next=/reviews/project/${projectId}`
        : `/login?next=/reviews/project/${projectId}`
    );
  }

  if (user.role !== 'STUDENT' && user.role !== 'ADVISOR') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="ui-card p-8 space-y-4">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">
            403 — หน้านี้สำหรับนักศึกษาและอาจารย์ที่ปรึกษาเท่านั้น
          </h1>
          <Link href="/" className="ui-btn-primary">
            กลับหน้าคลังโครงงาน
          </Link>
        </div>
      </main>
    );
  }

  const project = await prisma.project.findUnique({
    where: { project_id: projectId },
    include: {
      advisor: { select: { user_id: true, full_name: true } },
      category: { select: { category_name: true } },
      academicYear: { select: { year_label: true } },
      program: { select: { program_name: true } },
      members: { select: { user_id: true, member_name: true } },
      chapterSubmissions: {
        include: { _count: { select: { annotations: true } } },
        orderBy: [{ submitted_at: 'desc' }],
      },
    },
  });

  if (!project) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="ui-card p-8 space-y-4">
          <h1 className="text-lg font-bold text-slate-900">ไม่พบข้อมูลโครงงานนี้ในระบบ</h1>
          <Link href="/reviews" className="ui-btn-primary">
            กลับหน้ารายการตรวจรายบท
          </Link>
        </div>
      </main>
    );
  }

  const isAllowed =
    (user.role === 'ADVISOR' && project.advisor_id === user.user_id) ||
    (user.role === 'STUDENT' &&
      (project.created_by === user.user_id ||
        project.members.some((m) => m.user_id === user.user_id)));

  if (!isAllowed) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="ui-card p-8 space-y-4">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">
            403 — ท่านไม่มีสิทธิ์เข้าถึงรายการตรวจรายบทของโครงงานนี้
          </h1>
          <Link href="/reviews" className="ui-btn-primary">
            กลับหน้ารายการตรวจรายบท
          </Link>
        </div>
      </main>
    );
  }

  const uniqueMembers = Array.from(
    new Set(project.members.map((m) => m.member_name.trim()).filter(Boolean))
  );

  return (
    <ProjectChaptersClient
      role={user.role}
      project={{
        project_id: project.project_id,
        title_th: project.title_th,
        status: project.status,
        advisor_name: project.advisor.full_name,
        year_label: project.academicYear.year_label,
        category_name: project.category.category_name,
        program_name: project.program.program_name,
        members: uniqueMembers,
      }}
      submissions={project.chapterSubmissions.map((s) => ({
        submission_id: s.submission_id,
        chapter_title: s.chapter_title,
        version_number: s.version_number,
        file_name: s.file_name,
        student_note: s.student_note,
        status: s.status,
        advisor_comment: s.advisor_comment,
        submitted_at: s.submitted_at.toISOString(),
        annotated_page_count: s._count.annotations,
      }))}
    />
  );
}
