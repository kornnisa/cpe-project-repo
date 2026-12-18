/**
 * API (UC-10): อาจารย์ที่ปรึกษาบันทึกผลการตรวจประเมินเอกสารรายบท
 * - เลือกสถานะ: APPROVED (อนุมัติผ่าน) หรือ REVISION_REQUIRED (ให้แก้ไขส่งใหม่)
 * - UC-10 Exceptional Flow 1: หากเลือก REVISION_REQUIRED ต้องมีข้อเสนอแนะหรือรอยขีดเขียนอย่างน้อย 1 อย่าง
 * - สร้างการแจ้งเตือน (CHAPTER_REVIEWED หรือ REVISION_REQUIRED) ส่งถึงนักศึกษาในโครงงานทุกคนทันที
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

const evaluateSchema = z.object({
  status: z.enum(['APPROVED', 'REVISION_REQUIRED']),
  advisor_comment: z.string().trim().max(2000).optional().default(''),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  const auth = await checkApiRole(['ADVISOR']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { submissionId } = await context.params;
    const body = await request.json();
    const parsed = evaluateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'กรุณาเลือกผลการตรวจประเมิน (อนุมัติผ่าน หรือ ให้แก้ไขส่งใหม่)' },
        { status: 400 }
      );
    }

    const submission = await prisma.chapterSubmission.findUnique({
      where: { submission_id: submissionId },
      include: {
        project: {
          include: {
            creator: { select: { role: true } },
            members: { select: { user_id: true } },
          },
        },
        _count: { select: { annotations: true } },
      },
    });

    if (!submission) {
      return NextResponse.json(
        { error: 'ไม่พบรายการส่งตรวจรายบทนี้ในระบบ' },
        { status: 404 }
      );
    }

    // UC-10 Exceptional Flow 3: เฉพาะอาจารย์ที่ปรึกษาหลักของโครงงานนี้เท่านั้น
    if (submission.project.advisor_id !== auth.user.user_id) {
      return NextResponse.json(
        { error: 'ท่านไม่มีสิทธิ์ประเมินเอกสารของโครงงานที่ไม่ได้อยู่ในที่ปรึกษา' },
        { status: 403 }
      );
    }

    const { status, advisor_comment } = parsed.data;
    const hasComment = advisor_comment.length > 0;
    const hasAnnotations = submission._count.annotations > 0;

    // UC-10 Exceptional Flow 1: สั่งแก้ไขแต่ไม่มีทั้งคอมเมนต์และไม่มีรอยขีดเขียน -> ปฏิเสธ
    if (status === 'REVISION_REQUIRED' && !hasComment && !hasAnnotations) {
      return NextResponse.json(
        {
          error:
            'กรุณาระบุข้อเสนอแนะหรือขีดเขียนจุดที่ต้องแก้ไขให้นักศึกษาทราบก่อนส่งกลับ',
        },
        { status: 400 }
      );
    }

    // รวบรวมรายชื่อนักศึกษาทุกคนในโครงงานเพื่อส่ง Notification
    const studentIds = new Set<string>();
    if (submission.project.creator.role === 'STUDENT') {
      studentIds.add(submission.project.created_by);
    }
    for (const m of submission.project.members) {
      if (m.user_id) studentIds.add(m.user_id);
    }
    const recipients = Array.from(studentIds);

    const updated = await prisma.$transaction(async (tx) => {
      const savedSub = await tx.chapterSubmission.update({
        where: { submission_id: submissionId },
        data: {
          status,
          advisor_comment: advisor_comment || null,
          reviewed_by: auth.user.user_id,
          reviewed_at: new Date(),
        },
      });

      if (recipients.length > 0) {
        const isApproved = status === 'APPROVED';
        const notiTitle = isApproved
          ? `บทที่ผ่านอนุมัติแล้ว: ${submission.chapter_title} (v${submission.version_number})`
          : `คุณมีรายงานที่ต้องแก้ไข: ${submission.chapter_title} (v${submission.version_number})`;

        const notiMessage = isApproved
          ? `${auth.user.full_name} อนุมัติผ่าน "${submission.chapter_title}" (v${submission.version_number}) ของโครงงาน "${submission.project.title_th}" แล้ว`
          : `${auth.user.full_name} ส่งกลับแก้ไข "${submission.chapter_title}" (v${submission.version_number})${
              advisor_comment
                ? ` — ข้อเสนอแนะ: ${advisor_comment.slice(0, 200)}`
                : ' — กรุณาเปิดดูรอยขีดเขียนบนไฟล์ PDF'
            }`;

        await tx.notification.createMany({
          data: recipients.map((uid) => ({
            user_id: uid,
            project_id: submission.project_id,
            title: notiTitle.slice(0, 150),
            message: notiMessage.slice(0, 500),
            noti_type: isApproved ? 'CHAPTER_REVIEWED' : 'REVISION_REQUIRED',
          })),
        });
      }

      return savedSub;
    });

    return NextResponse.json({
      message:
        status === 'APPROVED'
          ? 'บันทึกผลการตรวจเรียบร้อยแล้ว (อนุมัติผ่านรายบท และแจ้งเตือนนักศึกษาแล้ว)'
          : 'บันทึกผลการตรวจเรียบร้อยแล้ว (ส่งกลับให้นักศึกษาแก้ไข และแจ้งเตือนแล้ว)',
      submission: {
        submission_id: updated.submission_id,
        status: updated.status,
        advisor_comment: updated.advisor_comment,
        reviewed_at: updated.reviewed_at?.toISOString() ?? null,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'เกิดข้อผิดพลาดขณะบันทึกผลการตรวจ';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
