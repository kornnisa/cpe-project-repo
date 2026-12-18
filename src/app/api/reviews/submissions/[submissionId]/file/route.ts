/**
 * API สตรีมไฟล์ PDF รายบทจาก Private Local Directory (UC-10 & UC-12)
 * ควบคุมสิทธิ์เข้มงวดฝั่งเซิร์ฟเวอร์ (NFR-03):
 * - อนุญาตเฉพาะอาจารย์ที่ปรึกษาหลักของโครงงานนั้น หรือนักศึกษาสมาชิก/ผู้สร้างโครงงานเท่านั้น
 * - บุคคลอื่น (Guest, Admin, อาจารย์ท่านอื่น, นักศึกษากลุ่มอื่น) ถูกปฏิเสธ HTTP 401/403 ทันที
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';
import { readPrivateFile } from '@/lib/storage';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  const auth = await checkApiRole(['STUDENT', 'ADVISOR']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { submissionId } = await context.params;

    const submission = await prisma.chapterSubmission.findUnique({
      where: { submission_id: submissionId },
      include: {
        project: {
          select: {
            advisor_id: true,
            created_by: true,
            members: { select: { user_id: true } },
          },
        },
      },
    });

    if (!submission) {
      return NextResponse.json(
        { error: 'ไม่พบข้อมูลรายการส่งตรวจรายบทนี้ในระบบ' },
        { status: 404 }
      );
    }

    const isAssignedAdvisor =
      auth.user.role === 'ADVISOR' &&
      submission.project.advisor_id === auth.user.user_id;

    const isProjectStudent =
      auth.user.role === 'STUDENT' &&
      (submission.project.created_by === auth.user.user_id ||
        submission.project.members.some((m) => m.user_id === auth.user.user_id));

    if (!isAssignedAdvisor && !isProjectStudent) {
      return NextResponse.json(
        { error: 'ท่านไม่มีสิทธิ์เข้าถึงไฟล์เอกสารส่งตรวจรายบทของโครงงานนี้' },
        { status: 403 }
      );
    }

    const fileBuffer = await readPrivateFile(submission.file_path);

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(submission.file_name)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'ไม่พบไฟล์ PDF ในพื้นที่จัดเก็บ Private Storage' },
      { status: 404 }
    );
  }
}
