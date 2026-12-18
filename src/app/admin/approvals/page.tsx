/**
 * หน้าตรวจสอบและอนุมัติโครงงานและเล่มรายงานฉบับแก้ไขขึ้นคลัง (UC-08)
 */
import { Suspense } from 'react';
import { connection } from 'next/server';
import { prisma } from '@/lib/prisma';
import { evaluateAdvisorApproval } from '@/lib/review-check';
import AdminApprovalsClient from '@/components/admin/AdminApprovalsClient';

export default function AdminApprovalsPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </main>
      }
    >
      <AdminApprovalsContent />
    </Suspense>
  );
}

async function AdminApprovalsContent() {
  await connection();

  const [pendingProjects, pendingRevisions] = await Promise.all([
    prisma.project.findMany({
      where: { status: 'PENDING' },
      include: {
        advisor: { select: { user_id: true, full_name: true } },
        category: { select: { category_name: true } },
        academicYear: { select: { year_label: true } },
        program: { select: { program_name: true } },
        members: true,
        keywords: { include: { keyword: true } },
        files: { orderBy: { uploaded_at: 'desc' } },
        chapterSubmissions: {
          select: {
            submission_id: true,
            chapter_title: true,
            version_number: true,
            status: true,
          },
        },
      },
      orderBy: { project_id: 'desc' },
    }),
    prisma.projectFile.findMany({
      where: {
        file_type: 'REPORT',
        approval_status: 'PENDING',
        project: { status: 'PUBLISHED' },
      },
      include: {
        uploader: { select: { full_name: true } },
        project: {
          include: {
            advisor: { select: { full_name: true } },
            academicYear: { select: { year_label: true } },
            files: {
              where: { file_type: 'REPORT', is_latest: true, approval_status: 'APPROVED' },
              take: 1,
            },
          },
        },
      },
      orderBy: { uploaded_at: 'asc' },
    }),
  ]);

  const formattedProjects = pendingProjects.map((p) => ({
    project_id: p.project_id,
    title_th: p.title_th,
    title_en: p.title_en,
    abstract: p.abstract,
    advisor_name: p.advisor.full_name,
    category_name: p.category.category_name,
    year_label: p.academicYear.year_label,
    program_name: p.program.program_name,
    members: p.members.map((m) => ({
      member_id: m.member_id,
      member_name: m.member_name,
      student_code: m.student_code,
    })),
    keywords: p.keywords.map((k) => k.keyword.keyword_name),
    files: p.files.map((f) => ({
      file_id: f.file_id,
      file_type: f.file_type,
      file_name: f.file_name,
      file_size: f.file_size,
      version_number: f.version_number,
      uploaded_at: f.uploaded_at.toISOString(),
    })),
    advisorCheck: evaluateAdvisorApproval(p.chapterSubmissions),
  }));

  const formattedRevisions = pendingRevisions.map((r) => ({
    file_id: r.file_id,
    project_id: r.project_id,
    project_title_th: r.project.title_th,
    advisor_name: r.project.advisor.full_name,
    year_label: r.project.academicYear.year_label,
    file_name: r.file_name,
    file_size: r.file_size,
    version_number: r.version_number,
    change_note: r.change_note ?? '',
    uploader_name: r.uploader.full_name,
    uploaded_at: r.uploaded_at.toISOString(),
    currentLiveFile: r.project.files[0]
      ? {
          file_id: r.project.files[0].file_id,
          file_name: r.project.files[0].file_name,
          version_number: r.project.files[0].version_number,
        }
      : null,
  }));

  return (
    <AdminApprovalsClient
      initialProjects={formattedProjects}
      initialRevisions={formattedRevisions}
    />
  );
}
