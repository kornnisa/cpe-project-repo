/**
 * PoC API: อัปโหลดไฟล์ PDF เข้าสู่ Private Local Directory
 * ทดสอบกลไก: ตรวจขนาด (<= 50 MB) + ตรวจ Magic Bytes (%PDF) + ตั้งชื่อ UUID + อัปเดต MySQL
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { FILE_LIMITS, savePrivateFile } from '@/lib/storage';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  try {
    const { submissionId } = await context.params;

    const submission = await prisma.chapterSubmission.findUnique({
      where: { submission_id: submissionId },
    });

    if (!submission) {
      return NextResponse.json(
        { error: `ไม่พบรายการส่งตรวจรหัส ${submissionId} ในฐานข้อมูล` },
        { status: 404 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'กรุณาแนบไฟล์เอกสาร PDF ก่อนอัปโหลด' },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // ตรวจสอบขนาดไม่เกิน 50 MB + ตรวจ Magic Bytes (%PDF) + บันทึกชื่อแบบ UUID
    const saved = await savePrivateFile({
      category: 'reviews',
      buffer,
      allowedMimes: ['application/pdf'],
      maxSizeBytes: FILE_LIMITS.CHAPTER,
    });

    // อัปเดต Metadata ลงตาราง chapter_submissions (เก็บเฉพาะ relativePath)
    const updated = await prisma.chapterSubmission.update({
      where: { submission_id: submissionId },
      data: {
        file_name: file.name,
        file_path: saved.relativePath,
        file_size: saved.fileSize,
      },
    });

    return NextResponse.json({
      message: 'อัปโหลดไฟล์ PDF เข้า Private Storage สำเร็จ',
      submission: {
        submission_id: updated.submission_id,
        file_name: updated.file_name,
        file_path: updated.file_path,
        file_size: updated.file_size,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'เกิดข้อผิดพลาดขณะอัปโหลดไฟล์';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}