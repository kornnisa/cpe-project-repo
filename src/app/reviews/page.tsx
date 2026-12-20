/**
 * ระดับที่ 1 (/reviews): แสดงเฉพาะรายชื่อโครงงานที่เกี่ยวข้อง (คลิกเข้าไปเพื่อดูรายบท)
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import ChapterReviewsListClient from '@/components/reviews/ChapterReviewsListClient';

export const instant = false;

export default async function ChapterReviewsIndexPage() {
  const { user, expired } = await getSessionStatus();

  if (!user) {
    redirect(expired ? '/login?expired=1&next=/reviews' : '/login?next=/reviews');
  }

  if (user.role !== 'STUDENT' && user.role !== 'ADVISOR') {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="ui-card p-8 space-y-4">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">
            403 — ระบบตรวจรายบทสำหรับนักศึกษาและอาจารย์ที่ปรึกษาเท่านั้น
          </h1>
          <Link href="/" className="ui-btn-primary">
            กลับหน้าคลังโครงงาน
          </Link>
        </div>
      </main>
    );
  }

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
          members: { select: { member_name: true } },
          chapterSubmissions: {
            select: {
              chapter_title: true,
              version_number: true,
              status: true,
              submitted_at: true,
            },
            orderBy: { submitted_at: 'desc' },
          },
        },
        orderBy: { project_id: 'desc' },
      }),
      prisma.user.findMany({
        where: { role: 'ADVISOR', status: 'ACTIVE' },
        orderBy: { full_name: 'asc' },
        select: { user_id: true, full_name: true },
      }),
      prisma.category.findMany({
        where: { is_active: true },
        orderBy: { category_name: 'asc' },
      }),
      prisma.academicYear.findMany({ orderBy: { year_label: 'desc' } }),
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
    ]);

  const summaries = projects.map((p) => {
    const latestByChapter = new Map<string, { status: string; version: number }>();
    for (const s of p.chapterSubmissions) {
      const cur = latestByChapter.get(s.chapter_title);
      if (!cur || s.version_number > cur.version) {
        latestByChapter.set(s.chapter_title, {
          status: s.status,
          version: s.version_number,
        });
      }
    }
    const statuses = Array.from(latestByChapter.values()).map((v) => v.status);
    const uniqueMembers = Array.from(
      new Set(p.members.map((m) => m.member_name.trim()).filter(Boolean))
    );

    return {
      project_id: p.project_id,
      title_th: p.title_th,
      title_en: p.title_en,
      status: p.status,
      advisor_name: p.advisor.full_name,
      year_label: p.academicYear.year_label,
      category_name: p.category.category_name,
      program_name: p.program.program_name,
      members: uniqueMembers,
      total_chapters: statuses.length,
      pending_count: statuses.filter((s) => s === 'PENDING').length,
      revision_count: statuses.filter((s) => s === 'REVISION_REQUIRED').length,
      approved_count: statuses.filter((s) => s === 'APPROVED').length,
      last_submitted_at: p.chapterSubmissions[0]
        ? p.chapterSubmissions[0].submitted_at.toISOString()
        : null,
    };
  });

  return (
    <ChapterReviewsListClient
      currentUser={{
        user_id: user.user_id,
        full_name: user.full_name,
        student_code: user.student_code,
        role: user.role,
      }}
      projects={summaries}
      advisors={advisors.map((a) => ({ id: a.user_id, label: a.full_name }))}
      categories={categories.map((c) => ({ id: c.category_id, label: c.category_name }))}
      academicYears={academicYears.map((y) => ({ id: y.year_id, label: y.year_label }))}
      programs={programs.map((p) => ({ id: p.program_id, label: p.program_name }))}
      students={students}
    />
  );
}
