/**
 * API (UC-06): ดึงรายการโครงงานที่อยู่ในสถานะ DRAFT ของนักศึกษา (สร้างไว้ในระบบตรวจรายบทส่วนที่ 2)
 * เพื่อดึงข้อมูลเมตา สมาชิก และคำสำคัญมาเติมในแบบฟอร์มส่งขึ้นคลัง (UC-04) อัตโนมัติ
 */
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

export async function GET() {
  const auth = await checkApiRole(['STUDENT']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const drafts = await prisma.project.findMany({
    where: {
      status: 'DRAFT',
      OR: [
        { created_by: auth.user.user_id },
        { members: { some: { user_id: auth.user.user_id } } },
      ],
    },
    include: {
      members: true,
      keywords: { include: { keyword: true } },
      chapterSubmissions: {
        select: {
          submission_id: true,
          chapter_title: true,
          version_number: true,
          status: true,
        },
        orderBy: [{ chapter_title: 'asc' }, { version_number: 'desc' }],
      },
    },
    orderBy: { project_id: 'desc' },
  });

  const formatted = drafts.map((p) => {
    const latestByChapter = new Map<string, string>();
    for (const sub of p.chapterSubmissions) {
      if (!latestByChapter.has(sub.chapter_title)) {
        latestByChapter.set(sub.chapter_title, sub.status);
      }
    }
    const chapterStatuses = Array.from(latestByChapter.values());
    const approvedChapters = chapterStatuses.filter((s) => s === 'APPROVED').length;
    const revisionChapters = chapterStatuses.filter((s) => s === 'REVISION_REQUIRED').length;
    const pendingChapters = chapterStatuses.filter((s) => s === 'PENDING').length;

    return {
      project_id: p.project_id,
      title_th: p.title_th,
      title_en: p.title_en,
      abstract: p.abstract,
      advisor_id: p.advisor_id,
      category_id: p.category_id,
      year_id: p.year_id,
      program_id: p.program_id,
      members: p.members.map((m) => ({
        user_id: m.user_id,
        member_name: m.member_name,
        student_code: m.student_code ?? '',
      })),
      keywords: p.keywords.map((k) => k.keyword.keyword_name),
      reviewSummary: {
        totalChapters: chapterStatuses.length,
        approvedChapters,
        revisionChapters,
        pendingChapters,
      },
    };
  });

  return NextResponse.json({ drafts: formatted });
}
