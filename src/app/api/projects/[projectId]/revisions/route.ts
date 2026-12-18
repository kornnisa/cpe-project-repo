/**
 * API (UC-07): นักศึกษาอัปโหลดไฟล์เล่มรายงานฉบับแก้ไข (New Version) พร้อมหมายเหตุการแก้ไข
 * - ตรวจสิทธิ์ความเป็นเจ้าของโครงงาน (HTTP 403 หากไม่ใช่สมาชิก)
 * - ตรวจไฟล์ .pdf <= 100 MB + Magic Bytes + บังคับระบุ change_note
 * - บันทึกเวอร์ชันถัดไป (v2, v3...) สถานะ PENDING และคงเวอร์ชันเดิมไว้บนหน้าคลังสาธารณะ
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';
import { deletePrivateFile, FILE_LIMITS, savePrivateFile } from '@/lib/storage';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const auth = await checkApiRole(['STUDENT']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let savedRelativePath: string | null = null;

  try {
    const { projectId } = await context.params;

    const project = await prisma.project.findUnique({
      where: { project_id: projectId },
      include: {
        members: { select: { user_id: true } },
        files: {
          where: { file_type: 'REPORT' },
          select: { version_number: true, approval_status: true },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโครงงานในระบบ' }, { status: 404 });
    }

    // UC-07 Exceptional Flow 3: ตรวจสอบสิทธิ์ความเป็นเจ้าของโครงงาน
    const isOwner =
      project.created_by === auth.user.user_id ||
      project.members.some((m) => m.user_id === auth.user.user_id);

    if (!isOwner) {
      return NextResponse.json(
        { error: 'ท่านไม่มีสิทธิ์อัปเดตเล่มรายงานของโครงงานนี้' },
        { status: 403 }
      );
    }

    if (project.status !== 'PUBLISHED') {
      return NextResponse.json(
        {
          error:
            'สามารถอัปโหลดเล่มรายงานฉบับแก้ไขได้เฉพาะโครงงานที่เผยแพร่แล้วเท่านั้น (หากโครงงานถูกส่งกลับแก้ไข กรุณาใช้ปุ่มแก้ไขและส่งตรวจสอบใหม่)',
        },
        { status: 400 }
      );
    }

    const hasPendingRevision = project.files.some(
      (f) => f.approval_status === 'PENDING'
    );
    if (hasPendingRevision) {
      return NextResponse.json(
        {
          error:
            'ขณะนี้มีเล่มรายงานฉบับแก้ไขที่อยู่ระหว่างรอผู้ดูแลระบบตรวจสอบอยู่แล้ว กรุณารอผลการพิจารณาก่อนส่งฉบับใหม่',
        },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const reportFile = formData.get('report');
    const changeNoteRaw = formData.get('change_note');
    const changeNote = typeof changeNoteRaw === 'string' ? changeNoteRaw.trim() : '';

    // UC-07 Exceptional Flow 1: บังคับกรอกหมายเหตุการแก้ไข
    if (changeNote.length < 3 || changeNote.length > 500) {
      return NextResponse.json(
        { error: 'กรุณาระบุหมายเหตุการแก้ไขให้ชัดเจน (3–500 ตัวอักษร)' },
        { status: 400 }
      );
    }

    if (!(reportFile instanceof File)) {
      return NextResponse.json(
        { error: 'กรุณาแนบไฟล์เล่มรายงานฉบับแก้ไข (.pdf)' },
        { status: 400 }
      );
    }

    // ตรวจสอบขนาด <= 100 MB + ตรวจ Magic Bytes (%PDF) + บันทึกลง Private Storage
    const buffer = Buffer.from(await reportFile.arrayBuffer());
    const saved = await savePrivateFile({
      category: 'projects',
      buffer,
      allowedMimes: ['application/pdf'],
      maxSizeBytes: FILE_LIMITS.REPORT,
    });
    savedRelativePath = saved.relativePath;

    const maxVersion = project.files.reduce(
      (max, f) => (f.version_number > max ? f.version_number : max),
      0
    );
    const nextVersion = maxVersion + 1;

    const createdFile = await prisma.$transaction(async (tx) => {
      const fileRecord = await tx.projectFile.create({
        data: {
          project_id: projectId,
          file_type: 'REPORT',
          file_name: reportFile.name,
          file_path: saved.relativePath,
          file_size: saved.fileSize,
          version_number: nextVersion,
          change_note: changeNote,
          approval_status: 'PENDING',
          is_latest: false, // คงเวอร์ชันเดิมที่เผยแพร่อยู่ไว้จนกว่า Admin จะอนุมัติใน UC-08
          uploaded_by: auth.user.user_id,
        },
      });

      // แจ้งเตือนผู้ดูแลระบบ (Admin) ทุกคนที่ ACTIVE
      const admins = await tx.user.findMany({
        where: { role: 'ADMIN', status: 'ACTIVE' },
        select: { user_id: true },
      });

      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((adm) => ({
            user_id: adm.user_id,
            project_id: projectId,
            title: `มีคำขออัปเดตเล่มรายงานฉบับแก้ไข (v${nextVersion})`,
            message: `${auth.user.full_name} ส่งเล่มรายงานแก้ไข v${nextVersion} ของโครงงาน "${project.title_th}" (${changeNote})`,
            noti_type: 'PROJECT_SUBMITTED',
          })),
        });
      }

      return fileRecord;
    });

    return NextResponse.json(
      {
        message: `ส่งเล่มรายงานฉบับแก้ไข (v${createdFile.version_number}) เรียบร้อยแล้ว กรุณารอผู้ดูแลระบบตรวจสอบและอนุมัติเผยแพร่`,
        file: createdFile,
      },
      { status: 201 }
    );
  } catch (error) {
    // UC-07 Exceptional Flow 2: Rollback ลบไฟล์ทิ้งหากบันทึกฐานข้อมูลไม่สำเร็จ
    if (savedRelativePath) {
      await deletePrivateFile(savedRelativePath);
    }
    const message =
      error instanceof Error ? error.message : 'เกิดข้อผิดพลาดขณะอัปโหลดเล่มรายงานฉบับแก้ไข';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
