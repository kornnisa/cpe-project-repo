/**
 * หน้าทดสอบ PoC (ขั้นตอนที่ 2): ตัวอ่านและขีดเขียน PDF.js + Private Storage + MySQL JSON
 * เข้าทดสอบที่: http://localhost:3000/poc/pdf-review
 */
import fs from 'fs/promises';
import { prisma } from '@/lib/prisma';
import { resolveSafeStoragePath } from '@/lib/storage';
import PdfAnnotationWorkspace from '@/components/PdfAnnotationWorkspace';

export default async function PocPdfReviewPage() {
  const submission = await prisma.chapterSubmission.findUnique({
    where: { submission_id: 'SUB001' },
    include: {
      project: {
        select: {
          title_th: true,
        },
      },
    },
  });

  if (!submission) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-rose-700">ไม่พบข้อมูลทดสอบ SUB001</h1>
          <p className="mt-2 text-sm text-slate-600">
            กรุณารันคำสั่ง <code className="rounded bg-slate-100 px-1.5 py-0.5">npx prisma db seed</code> ใน Terminal ก่อนครับ
          </p>
        </div>
      </main>
    );
  }

  // ตรวจสอบว่ามีไฟล์ PDF จริงอยู่ในโฟลเดอร์ Private Storage แล้วหรือยัง
  let initialFileExists = false;
  try {
    const fullPath = resolveSafeStoragePath(submission.file_path);
    await fs.access(fullPath);
    initialFileExists = true;
  } catch {
    initialFileExists = false;
  }

  return (
    <PdfAnnotationWorkspace
      submissionId={submission.submission_id}
      projectTitle={submission.project.title_th}
      chapterTitle={`${submission.chapter_title} (v${submission.version_number})`}
      initialFileName={submission.file_name}
      initialFileExists={initialFileExists}
    />
  );
}
