/**
 * หน้าตรวจและขีดเขียนเอกสาร PDF (Advisor: UC-10/11) และโหมดดูรอยขีดเขียนย้อนหลัง (Student: UC-12)
 * จำกัดสิทธิ์เฉพาะอาจารย์ที่ปรึกษาหลักและนักศึกษาสมาชิกของโครงงานนี้เท่านั้น (403 หากไม่มีสิทธิ์)
 */
import fs from 'fs/promises';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { ShieldAlert } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import { resolveSafeStoragePath } from '@/lib/storage';
import ChapterReviewWorkspace from '@/components/reviews/ChapterReviewWorkspace';

interface ChapterReviewDetailPageProps {
  params: Promise<{ submissionId: string }>;
}

export default function ChapterReviewDetailPage({
  params,
}: ChapterReviewDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-slate-100">
          <div className="h-64 w-full max-w-6xl animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      }
    >
      <ChapterReviewDetailContent params={params} />
    </Suspense>
  );
}

async function ChapterReviewDetailContent({ params }: ChapterReviewDetailPageProps) {
  await connection();

  const { submissionId } = await params;
  const { user, expired } = await getSessionStatus();

  if (!user) {
    const next = `/reviews/${submissionId}`;
    redirect(
      expired ? `/login?expired=1&next=${encodeURIComponent(next)}` : `/login?next=${encodeURIComponent(next)}`
    );
  }

  const submission = await prisma.chapterSubmission.findUnique({
    where: { submission_id: submissionId },
    include: {
      project: {
        select: {
          project_id: true,
          title_th: true,
          advisor_id: true,
          created_by: true,
          members: { select: { user_id: true } },
        },
      },
      submitter: { select: { full_name: true } },
      reviewer: { select: { full_name: true } },
    },
  });

  if (!submission) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-3">
          <h1 className="text-lg font-bold text-slate-900">
            ไม่พบรายการส่งตรวจเอกสารรายบทนี้ในระบบ
          </h1>
          <Link
            href="/reviews"
            className="inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            กลับหน้ารายการตรวจรายบท
          </Link>
        </div>
      </main>
    );
  }

  const isAssignedAdvisor =
    user.role === 'ADVISOR' && submission.project.advisor_id === user.user_id;

  const isProjectStudent =
    user.role === 'STUDENT' &&
    (submission.project.created_by === user.user_id ||
      submission.project.members.some((m) => m.user_id === user.user_id));

  // UC-10 Exceptional Flow 3 & UC-12 Exceptional Flow 2: ปฏิเสธผู้ไม่มีสิทธิ์
  if (!isAssignedAdvisor && !isProjectStudent) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-rose-200 bg-white p-8 shadow-sm space-y-3">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="text-lg font-bold text-slate-900">
            403 — ท่านไม่มีสิทธิ์เข้าถึงเอกสารร่างของโครงงานนี้
          </h1>
          <p className="text-sm text-slate-600">
            เอกสารส่งตรวจรายบทจำกัดสิทธิ์เฉพาะนักศึกษาเจ้าของโครงงานและอาจารย์ที่ปรึกษาหลักเท่านั้น
          </p>
          <Link
            href="/reviews"
            className="inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          >
            กลับหน้ารายการตรวจรายบท
          </Link>
        </div>
      </main>
    );
  }

  // ดึงเวอร์ชันทั้งหมดของหัวข้อบทเดียวกันเพื่อใช้ในตัวสลับเวอร์ชัน (Version Switcher)
  const siblings = await prisma.chapterSubmission.findMany({
    where: {
      project_id: submission.project_id,
      chapter_title: submission.chapter_title,
    },
    orderBy: { version_number: 'desc' },
    select: {
      submission_id: true,
      version_number: true,
      status: true,
      submitted_at: true,
    },
  });

  // ตรวจสอบว่ามีไฟล์จริงใน Private Storage หรือไม่
  let fileExists = false;
  try {
    await fs.access(resolveSafeStoragePath(submission.file_path));
    fileExists = true;
  } catch {
    fileExists = false;
  }

  return (
    <ChapterReviewWorkspace
      mode={isAssignedAdvisor ? 'advisor' : 'student'}
      submission={{
        submission_id: submission.submission_id,
        project_id: submission.project_id,
        project_title_th: submission.project.title_th,
        chapter_title: submission.chapter_title,
        version_number: submission.version_number,
        file_name: submission.file_name,
        file_exists: fileExists,
        student_note: submission.student_note,
        status: submission.status,
        advisor_comment: submission.advisor_comment,
        submitter_name: submission.submitter.full_name,
        reviewer_name: submission.reviewer?.full_name ?? null,
        submitted_at: submission.submitted_at.toISOString(),
        reviewed_at: submission.reviewed_at ? submission.reviewed_at.toISOString() : null,
      }}
      siblingVersions={siblings.map((s) => ({
        submission_id: s.submission_id,
        version_number: s.version_number,
        status: s.status,
        submitted_at: s.submitted_at.toISOString(),
      }))}
    />
  );
}
