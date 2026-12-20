/**
 * API สตรีมไฟล์ PDF รายบทจาก Private Local Directory
 * - หากโครงงานอยู่ในสถานะ PUBLISHED: อนุญาตเปิดดูตัวอย่าง (Inline Preview) ในแท็บประวัติการแก้ไขได้
 * - หากโครงงานยังไม่เผยแพร่ (DRAFT / PENDING / REVISION_REQUIRED):
 *   จำกัดสิทธิ์เข้มงวดเฉพาะอาจารย์ที่ปรึกษาหลักและนักศึกษาเจ้าของโครงงานเท่านั้น
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import { readPrivateFile } from '@/lib/storage';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  try {
    const { submissionId } = await context.params;

    const submission = await prisma.chapterSubmission.findUnique({
      where: { submission_id: submissionId },
      include: {
        project: {
          select: {
            status: true,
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

    const isPublishedProject = submission.project.status === 'PUBLISHED';

    if (!isPublishedProject) {
      const { user, expired } = await getSessionStatus();
      if (!user) {
        return NextResponse.json(
          {
            error: expired
              ? 'เซสชันการใช้งานของท่านหมดอายุแล้ว (ครบ 24 ชั่วโมง)'
              : 'กรุณาเข้าสู่ระบบก่อนเข้าถึงเอกสารร่าง',
          },
          { status: 401 }
        );
      }

      const isAssignedAdvisor =
        user.role === 'ADVISOR' &&
        submission.project.advisor_id === user.user_id;

      const isProjectStudent =
        user.role === 'STUDENT' &&
        (submission.project.created_by === user.user_id ||
          submission.project.members.some((m) => m.user_id === user.user_id));

      if (!isAssignedAdvisor && !isProjectStudent) {
        return NextResponse.json(
          { error: 'ท่านไม่มีสิทธิ์เข้าถึงไฟล์เอกสารส่งตรวจรายบทของโครงงานนี้' },
          { status: 403 }
        );
      }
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
