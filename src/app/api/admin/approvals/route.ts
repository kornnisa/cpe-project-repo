/**
 * Admin API (UC-08): ตรวจสอบและอนุมัติเผยแพร่โครงงาน (UC-04) และเล่มรายงานฉบับแก้ไข (UC-07)
 * สิทธิ์: ADMIN เท่านั้น (BR-06, UC-08 Exceptional Flow 4)
 * กลไกสำคัญ:
 * - ตรวจสอบการผ่านอาจารย์ที่ปรึกษาอัตโนมัติฝั่งเซิร์ฟเวอร์ก่อนอนุมัติโครงงานใหม่
 * - บังคับระบุเหตุผล (reject_reason) เมื่อกดส่งกลับแก้ไข
 * - ส่ง Notification ไปยังนักศึกษาเจ้าของโครงงานทุกคน
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';
import { evaluateAdvisorApproval } from '@/lib/review-check';

const approvalActionSchema = z.object({
  targetType: z.enum(['PROJECT', 'REPORT_REVISION']),
  targetId: z.string().trim().min(1),
  decision: z.enum(['APPROVE', 'REJECT']),
  rejectReason: z.string().trim().max(500).optional().default(''),
});

/** รวบรวม user_id ของนักศึกษาเจ้าของโครงงานทั้งหมด (ไม่ซ้ำ) สำหรับส่ง Notification */
function collectStudentRecipients(project: {
  created_by: string;
  creator: { role: string };
  members: Array<{ user_id: string | null }>;
}): string[] {
  const ids = new Set<string>();
  if (project.creator.role === 'STUDENT') {
    ids.add(project.created_by);
  }
  for (const m of project.members) {
    if (m.user_id) ids.add(m.user_id);
  }
  return Array.from(ids);
}

export async function GET() {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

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
        uploader: { select: { full_name: true, email: true } },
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

  return NextResponse.json({
    pendingProjects: formattedProjects,
    pendingRevisions: formattedRevisions,
  });
}

export async function POST(request: NextRequest) {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = approvalActionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'ข้อมูลคำขออนุมัติไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    const { targetType, targetId, decision, rejectReason } = parsed.data;

    // UC-08 Exceptional Flow 3: บังคับระบุเหตุผลเมื่อกดส่งกลับแก้ไข
    if (decision === 'REJECT' && rejectReason.trim().length < 3) {
      return NextResponse.json(
        { error: 'กรุณาระบุเหตุผลหรือจุดที่ต้องแก้ไขให้นักศึกษาทราบ' },
        { status: 400 }
      );
    }

    const now = new Date();

    // =========================================================================
    // กรณีที่ 1: อนุมัติ / ส่งกลับโครงงานใหม่ (UC-04 -> UC-08)
    // =========================================================================
    if (targetType === 'PROJECT') {
      const project = await prisma.project.findUnique({
        where: { project_id: targetId },
        include: {
          creator: { select: { role: true } },
          members: { select: { user_id: true } },
          chapterSubmissions: {
            select: {
              submission_id: true,
              chapter_title: true,
              version_number: true,
              status: true,
            },
          },
        },
      });

      if (!project || project.status !== 'PENDING') {
        return NextResponse.json(
          { error: 'ไม่พบโครงงานสถานะรออนุมัติ หรือโครงงานนี้ได้รับการพิจารณาไปแล้ว' },
          { status: 404 }
        );
      }

      const recipients = collectStudentRecipients(project);

      if (decision === 'APPROVE') {
        // UC-08 Exceptional Flow 1: ตรวจสอบการผ่านอาจารย์ที่ปรึกษาฝั่งเซิร์ฟเวอร์
        const check = evaluateAdvisorApproval(project.chapterSubmissions);
        if (!check.canApprove) {
          return NextResponse.json(
            {
              error: `ไม่สามารถอนุมัติเผยแพร่ได้: ${check.summaryText} กรุณารออาจารย์ที่ปรึกษาอนุมัติรายบทให้ครบก่อน หรือกดส่งกลับแจ้งนักศึกษา`,
            },
            { status: 409 }
          );
        }

        await prisma.$transaction(async (tx) => {
          await tx.project.update({
            where: { project_id: targetId },
            data: {
              status: 'PUBLISHED',
              reject_reason: null,
              approved_at: now,
            },
          });

          await tx.projectFile.updateMany({
            where: { project_id: targetId, approval_status: 'PENDING' },
            data: {
              approval_status: 'APPROVED',
              is_latest: true,
              reject_reason: null,
              approved_by: auth.user.user_id,
              approved_at: now,
            },
          });

          if (recipients.length > 0) {
            await tx.notification.createMany({
              data: recipients.map((uid) => ({
                user_id: uid,
                project_id: targetId,
                title: 'โครงงานของท่านได้รับการอนุมัติเผยแพร่ขึ้นคลังแล้ว',
                message: `ผู้ดูแลระบบอนุมัติเผยแพร่โครงงาน "${project.title_th}" ขึ้นคลังโครงงานเรียบร้อยแล้ว`,
                noti_type: 'PROJECT_APPROVED',
              })),
            });
          }
        });

        return NextResponse.json({
          message: `อนุมัติเผยแพร่โครงงาน "${project.title_th}" ขึ้นคลังเรียบร้อยแล้ว`,
        });
      }

      // กรณีส่งกลับแก้ไข (REJECT -> REVISION_REQUIRED)
      await prisma.$transaction(async (tx) => {
        await tx.project.update({
          where: { project_id: targetId },
          data: {
            status: 'REVISION_REQUIRED',
            reject_reason: rejectReason,
          },
        });

        await tx.projectFile.updateMany({
          where: { project_id: targetId, approval_status: 'PENDING' },
          data: {
            approval_status: 'REVISION_REQUIRED',
            reject_reason: rejectReason,
          },
        });

        if (recipients.length > 0) {
          await tx.notification.createMany({
            data: recipients.map((uid) => ({
              user_id: uid,
              project_id: targetId,
              title: 'โครงงานถูกส่งกลับให้แก้ไขก่อนเผยแพร่',
              message: `โครงงาน "${project.title_th}" ถูกส่งกลับแก้ไข เหตุผล: ${rejectReason}`,
              noti_type: 'REVISION_REQUIRED',
            })),
          });
        }
      });

      return NextResponse.json({
        message: 'ส่งกลับโครงงานให้นักศึกษาแก้ไขเรียบร้อยแล้ว',
      });
    }

    // =========================================================================
    // กรณีที่ 2: อนุมัติ / ส่งกลับเล่มรายงานฉบับแก้ไข (UC-07 -> UC-08)
    // =========================================================================
    const revFile = await prisma.projectFile.findUnique({
      where: { file_id: targetId },
      include: {
        project: {
          include: {
            creator: { select: { role: true } },
            members: { select: { user_id: true } },
          },
        },
      },
    });

    if (
      !revFile ||
      revFile.file_type !== 'REPORT' ||
      revFile.approval_status !== 'PENDING'
    ) {
      return NextResponse.json(
        { error: 'ไม่พบคำขออัปเดตเล่มรายงานสถานะรออนุมัติ' },
        { status: 404 }
      );
    }

    const recipients = collectStudentRecipients(revFile.project);

    if (decision === 'APPROVE') {
      await prisma.$transaction(async (tx) => {
        // คงเล่มรายงานเวอร์ชันเดิมไว้ในประวัติการแก้ไข (is_latest = false)
        await tx.projectFile.updateMany({
          where: {
            project_id: revFile.project_id,
            file_type: 'REPORT',
            is_latest: true,
          },
          data: { is_latest: false },
        });

        // เลื่อนฉบับแก้ไขนี้เป็นเวอร์ชันล่าสุดบนคลังสาธารณะ
        await tx.projectFile.update({
          where: { file_id: revFile.file_id },
          data: {
            approval_status: 'APPROVED',
            is_latest: true,
            reject_reason: null,
            approved_by: auth.user.user_id,
            approved_at: now,
          },
        });

        if (recipients.length > 0) {
          await tx.notification.createMany({
            data: recipients.map((uid) => ({
              user_id: uid,
              project_id: revFile.project_id,
              title: `เล่มรายงานฉบับแก้ไข (v${revFile.version_number}) ได้รับการอนุมัติแล้ว`,
              message: `เล่มรายงาน v${revFile.version_number} ของโครงงาน "${revFile.project.title_th}" แสดงเป็นฉบับล่าสุดบนคลังแล้ว`,
              noti_type: 'PROJECT_APPROVED',
            })),
          });
        }
      });

      return NextResponse.json({
        message: `อนุมัติเล่มรายงานเวอร์ชัน v${revFile.version_number} เป็นฉบับล่าสุดเรียบร้อยแล้ว`,
      });
    }

    // ส่งกลับแก้ไขเล่มรายงานฉบับแก้ไข (เวอร์ชันเดิมที่เผยแพร่อยู่ยังใช้งานได้ตามปกติ)
    await prisma.$transaction(async (tx) => {
      await tx.projectFile.update({
        where: { file_id: revFile.file_id },
        data: {
          approval_status: 'REVISION_REQUIRED',
          reject_reason: rejectReason,
          is_latest: false,
        },
      });

      if (recipients.length > 0) {
        await tx.notification.createMany({
          data: recipients.map((uid) => ({
            user_id: uid,
            project_id: revFile.project_id,
            title: `เล่มรายงานฉบับแก้ไข (v${revFile.version_number}) ถูกส่งกลับให้แก้ไข`,
            message: `คำขออัปเดตเล่มรายงาน v${revFile.version_number} ของโครงงาน "${revFile.project.title_th}" ถูกส่งกลับ เหตุผล: ${rejectReason}`,
            noti_type: 'REVISION_REQUIRED',
          })),
        });
      }
    });

    return NextResponse.json({
      message: `ส่งกลับเล่มรายงาน v${revFile.version_number} ให้นักศึกษาแก้ไขเรียบร้อยแล้ว (เล่มเวอร์ชันเดิมยังคงเผยแพร่ตามปกติ)`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'เกิดข้อผิดพลาดขณะบันทึกผลการพิจารณา';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
