/**
 * API ระบบส่งตรวจเอกสารรายบท (UC-09 & UC-12):
 * - GET : ดึงรายการส่งตรวจรายบทตามสิทธิ์ (Student เห็นเฉพาะโครงงานตน / Advisor เห็นเฉพาะโครงงานในที่ปรึกษา)
 * - POST: นักศึกษาส่งเอกสารรายบท (.pdf <= 50 MB) รองรับส่งหลายบทควบคู่กันไม่บล็อกกัน + นับเวอร์ชันอัตโนมัติ
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';
import { deletePrivateFile, FILE_LIMITS, savePrivateFile } from '@/lib/storage';

export async function GET() {
  const auth = await checkApiRole(['STUDENT', 'ADVISOR']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const whereProject =
    auth.user.role === 'ADVISOR'
      ? { advisor_id: auth.user.user_id }
      : {
          OR: [
            { created_by: auth.user.user_id },
            { members: { some: { user_id: auth.user.user_id } } },
          ],
        };

  const submissions = await prisma.chapterSubmission.findMany({
    where: { project: whereProject },
    include: {
      project: {
        select: {
          project_id: true,
          title_th: true,
          status: true,
          advisor: { select: { full_name: true } },
          members: { select: { member_name: true, student_code: true } },
        },
      },
      submitter: { select: { full_name: true } },
      reviewer: { select: { full_name: true } },
      _count: { select: { annotations: true } },
    },
    orderBy: [{ submitted_at: 'desc' }],
  });

  return NextResponse.json({ submissions });
}

export async function POST(request: NextRequest) {
  const auth = await checkApiRole(['STUDENT']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let savedRelativePath: string | null = null;

  try {
    const formData = await request.formData();
    const projectId = String(formData.get('project_id') ?? '').trim();
    const chapterTitle = String(formData.get('chapter_title') ?? '').trim();
    const studentNoteRaw = String(formData.get('student_note') ?? '').trim();
    const file = formData.get('file');

    // UC-09 Exceptional Flow 1: ตรวจสอบข้อมูลโครงงานและชื่อหัวข้อบท
    if (!projectId) {
      return NextResponse.json(
        { error: 'กรุณาเลือกโครงงานที่ต้องการส่งตรวจ' },
        { status: 400 }
      );
    }

    if (chapterTitle.length < 2 || chapterTitle.length > 150) {
      return NextResponse.json(
        { error: 'กรุณาเลือกหรือพิมพ์ชื่อหัวข้อบทให้ครบถ้วน (2–150 ตัวอักษร)' },
        { status: 400 }
      );
    }

    if (studentNoteRaw.length > 500) {
      return NextResponse.json(
        { error: 'ข้อความถึงอาจารย์ที่ปรึกษาต้องไม่เกิน 500 ตัวอักษร' },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'กรุณาแนบไฟล์เอกสาร PDF ก่อนส่งตรวจ' },
        { status: 400 }
      );
    }

    // ตรวจสอบสิทธิ์ความเป็นสมาชิกโครงงาน
    const project = await prisma.project.findUnique({
      where: { project_id: projectId },
      include: {
        members: { select: { user_id: true } },
      },
    });

    if (!project) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโครงงานในระบบ' }, { status: 404 });
    }

    const isMember =
      project.created_by === auth.user.user_id ||
      project.members.some((m) => m.user_id === auth.user.user_id);

    if (!isMember) {
      return NextResponse.json(
        { error: 'ท่านไม่มีสิทธิ์ส่งเอกสารรายบทในโครงงานนี้' },
        { status: 403 }
      );
    }

    // UC-09 Exceptional Flow 2: ตรวจสอบไฟล์ .pdf <= 50 MB + Magic Bytes (%PDF) + บันทึกลง Private Storage (reviews/)
    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await savePrivateFile({
      category: 'reviews',
      buffer,
      allowedMimes: ['application/pdf'],
      maxSizeBytes: FILE_LIMITS.CHAPTER,
    }).catch((err) => {
      throw new Error(
        `รองรับเฉพาะไฟล์ PDF ขนาดไม่เกิน 50 MB เท่านั้น (${err instanceof Error ? err.message : 'ไฟล์ไม่ถูกต้อง'})`
      );
    });
    savedRelativePath = saved.relativePath;

    // คำนวณเลขเวอร์ชันถัดไปของหัวข้อบทนี้โดยอัตโนมัติ (ไม่เขียนทับเวอร์ชันเดิม และไม่บล็อกการส่งบทอื่น)
    const latestSameChapter = await prisma.chapterSubmission.findFirst({
      where: {
        project_id: projectId,
        chapter_title: chapterTitle,
      },
      orderBy: { version_number: 'desc' },
      select: { version_number: true },
    });

    const nextVersion = (latestSameChapter?.version_number ?? 0) + 1;

    const created = await prisma.$transaction(async (tx) => {
      const submission = await tx.chapterSubmission.create({
        data: {
          project_id: projectId,
          chapter_title: chapterTitle,
          version_number: nextVersion,
          file_name: file.name,
          file_path: saved.relativePath,
          file_size: saved.fileSize,
          student_note: studentNoteRaw || null,
          status: 'PENDING',
          submitted_by: auth.user.user_id,
        },
      });

      // ส่งการแจ้งเตือน (CHAPTER_SUBMITTED) ไปยังอาจารย์ที่ปรึกษาหลักทันที
      await tx.notification.create({
        data: {
          user_id: project.advisor_id,
          project_id: projectId,
          title: `มีเอกสารรายบทส่งตรวจใหม่: ${chapterTitle} (v${nextVersion})`,
          message: `${auth.user.full_name} ส่งเอกสาร "${chapterTitle}" เวอร์ชัน v${nextVersion} ของโครงงาน "${project.title_th}"`,
          noti_type: 'CHAPTER_SUBMITTED',
        },
      });

      return submission;
    });

    return NextResponse.json(
      {
        message: `ส่งเอกสารรายบท "${created.chapter_title}" เรียบร้อยแล้ว (เวอร์ชัน v${created.version_number}) สถานะ: รออาจารย์ที่ปรึกษาตรวจ`,
        submission: created,
      },
      { status: 201 }
    );
  } catch (error) {
    // UC-09 Exceptional Flow 3: Rollback ลบไฟล์ออกจาก Private Storage หากบันทึก DB ไม่สำเร็จ
    if (savedRelativePath) {
      await deletePrivateFile(savedRelativePath);
    }
    const message =
      error instanceof Error ? error.message : 'เกิดข้อผิดพลาดขณะส่งเอกสารรายบท';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
