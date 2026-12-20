/**
 * หน้ารายละเอียดโครงงาน (UC-02 & UC-03) — สไตล์แถบหัว Tint + ฝัง PDF.js ด้านซ้าย
 */
import Link from 'next/link';
import { ArrowLeft, Download, Lock } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { buildThaiCitation, formatCpeProjectCode } from '@/lib/project-code';
import CiteProjectButton from '@/components/projects/CiteProjectButton';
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
        <div className="ui-card p-8 space-y-4">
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

  const cpeCode = formatCpeProjectCode({
    yearLabel: project.academicYear.year_label,
    programName: project.program.program_name,
    programId: project.program.program_id,
  });

  const citationText = buildThaiCitation({
    members: project.members.map((m) => m.member_name),
    yearLabel: project.academicYear.year_label,
    titleTh: project.title_th,
    programName: project.program.program_name,
    cpeCode,
  });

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
      change_note: f.change_note,
      approval_status: f.approval_status,
      is_latest: f.is_latest,
      uploaded_at: f.uploaded_at.toISOString(),
    }));

  const latestReport =
    visibleFiles.find((f) => f.file_type === 'REPORT' && f.is_latest) ??
    visibleFiles.find((f) => f.file_type === 'REPORT') ??
    null;

  return (
    <div>
      {/* แถบหัวสีคราม-ลาเวนเดอร์อ่อน (สไตล์ image_af8deb.png) */}
      <section className="ui-hero-band">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <Link
            href="/"
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1e3a8a]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>คลังโครงงานทั้งหมด</span>
          </Link>

          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-bold text-[#1e3a8a]">{cpeCode}</span>
                <span className="text-slate-300">•</span>
                <span className="rounded-md bg-white/80 px-2 py-0.5 font-semibold text-indigo-700">
                  {project.category.category_name}
                </span>
                {project.status !== 'PUBLISHED' && (
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
                    {project.status}
                  </span>
                )}
              </div>

              <h1 className="text-xl font-bold leading-snug text-slate-900 sm:text-2xl">
                {project.title_th}
              </h1>
              <p className="text-sm text-slate-500">{project.title_en}</p>
            </div>

            {/* ปุ่มหลักฝั่งขวา */}
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {latestReport &&
                (user ? (
                  <a
                    href={`/api/projects/files/${latestReport.file_id}?mode=download`}
                    className="ui-btn-primary"
                  >
                    <Download className="h-4 w-4" />
                    <span>ดาวน์โหลดเล่ม PDF</span>
                  </a>
                ) : (
                  <Link
                    href={`/login?next=/projects/${project.project_id}`}
                    className="ui-btn-primary"
                  >
                    <Lock className="h-4 w-4" />
                    <span>เข้าสู่ระบบเพื่อดาวน์โหลด</span>
                  </Link>
                ))}

              <CiteProjectButton citationText={citationText} cpeCode={cpeCode} />
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
        <ProjectDetailWorkspace
          projectId={project.project_id}
          yearLabel={project.academicYear.year_label}
          programName={project.program.program_name}
          categoryName={project.category.category_name}
          advisorName={project.advisor.full_name}
          members={project.members}
          keywords={project.keywords.map((k) => k.keyword.keyword_name)}
          abstractText={project.abstract}
          isLoggedIn={Boolean(user)}
          files={visibleFiles}
        />
      </main>
    </div>
  );
}
