/**
 * หน้าส่งตรวจเอกสารรายบทและติดตามผล (UC-09 / UC-12) — RBAC เฉพาะ STUDENT และ ADVISOR
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { ShieldAlert } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import ChapterReviewsDashboard from '@/components/reviews/ChapterReviewsDashboard';

export default function ReviewsPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <div className="space-y-4">
            <div className="h-8 w-96 animate-pulse rounded-lg bg-slate-200" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          </div>
        </main>
      }
    >
      <ReviewsContent />
    </Suspense>
  );
}

async function ReviewsContent() {
  await connection();

  const { user, expired } = await getSessionStatus();

  if (!user) {
    redirect(expired ? '/login?expired=1&next=/reviews' : '/login?next=/reviews');
  }

  if (user.role !== 'STUDENT' && user.role !== 'ADVISOR') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm space-y-3">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">
            403 — หน้านี้สำหรับนักศึกษาหรืออาจารย์ที่ปรึกษาเท่านั้น
          </h1>
          <Link
            href="/"
            className="inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            กลับหน้าหลัก
          </Link>
        </div>
      </main>
    );
  }

  // Student เห็นเฉพาะโครงงานของตน / Advisor เห็นเฉพาะโครงงานในที่ปรึกษา
  const whereProject =
    user.role === 'ADVISOR'
      ? { advisor_id: user.user_id }
      : {
          OR: [
            { created_by: user.user_id },
            { members: { some: { user_id: user.user_id } } },
          ],
        };

  const [projects, advisors, categories, academicYears, programs, students] =
    await Promise.all([
      prisma.project.findMany({
        where: whereProject,
        include: {
          advisor: { select: { full_name: true } },
          category: { select: { category_name: true } },
          academicYear: { select: { year_label: true } },
          program: { select: { program_name: true } },
          members: {
            select: { member_name: true, student_code: true },
            orderBy: { member_id: 'asc' },
          },
          chapterSubmissions: {
            include: {
              submitter: { select: { full_name: true } },
              reviewer: { select: { full_name: true } },
              _count: { select: { annotations: true } },
            },
            orderBy: [{ submitted_at: 'desc' }],
          },
        },
        orderBy: { project_id: 'desc' },
      }),
      prisma.user.findMany({
        where: { role: 'ADVISOR', status: 'ACTIVE' },
        select: { user_id: true, full_name: true },
        orderBy: { full_name: 'asc' },
      }),
      prisma.category.findMany({
        where: { is_active: true },
        select: { category_id: true, category_name: true },
        orderBy: { category_name: 'asc' },
      }),
      prisma.academicYear.findMany({
        select: { year_id: true, year_label: true },
        orderBy: { year_label: 'desc' },
      }),
      prisma.program.findMany({
        where: { is_active: true },
        select: { program_id: true, program_name: true },
        orderBy: { program_name: 'asc' },
      }),
      prisma.user.findMany({
        where: { role: 'STUDENT', status: 'ACTIVE' },
        select: { user_id: true, full_name: true, student_code: true },
        orderBy: { student_code: 'asc' },
      }),
    ]);

  const formattedProjects = projects.map((p) => ({
    project_id: p.project_id,
    title_th: p.title_th,
    title_en: p.title_en,
    status: p.status,
    advisor_name: p.advisor.full_name,
    year_label: p.academicYear.year_label,
    category_name: p.category.category_name,
    program_name: p.program.program_name,
    members: p.members.map((m) => ({
      member_name: m.member_name,
      student_code: m.student_code,
    })),
    submissions: p.chapterSubmissions.map((s) => ({
      submission_id: s.submission_id,
      project_id: s.project_id,
      chapter_title: s.chapter_title,
      version_number: s.version_number,
      file_name: s.file_name,
      file_size: s.file_size,
      student_note: s.student_note,
      status: s.status,
      advisor_comment: s.advisor_comment,
      submitter_name: s.submitter.full_name,
      reviewer_name: s.reviewer?.full_name ?? null,
      submitted_at: s.submitted_at.toISOString(),
      reviewed_at: s.reviewed_at?.toISOString() ?? null,
      annotated_page_count: s._count.annotations,
    })),
  }));

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <ChapterReviewsDashboard
        currentUser={{
          user_id: user.user_id,
          full_name: user.full_name,
          student_code: user.student_code,
          role: user.role,
        }}
        projects={formattedProjects}
        advisors={advisors.map((a) => ({ id: a.user_id, label: a.full_name }))}
        categories={categories.map((c) => ({
          id: c.category_id,
          label: c.category_name,
        }))}
        academicYears={academicYears.map((y) => ({
          id: y.year_id,
          label: y.year_label,
        }))}
        programs={programs.map((p) => ({
          id: p.program_id,
          label: p.program_name,
        }))}
        students={students.map((s) => ({
          user_id: s.user_id,
          full_name: s.full_name,
          student_code: s.student_code,
        }))}
      />
    </main>
  );
}
