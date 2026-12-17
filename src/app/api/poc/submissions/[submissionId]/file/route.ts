/**
 * PoC API: สตรีมไฟล์ PDF จาก Private Local Directory ไปแสดงผลบน PDF.js
 * หมายเหตุ: ใน Sprint 1 (Auth & RBAC) จะเพิ่มการตรวจสอบ JWT Session + สิทธิ์เจ้าของ/อาจารย์ที่ปรึกษาที่นี่
 */
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { readPrivateFile } from '@/lib/storage';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  try {
    const { submissionId } = await context.params;

    const submission = await prisma.chapterSubmission.findUnique({
      where: { submission_id: submissionId },
      select: {
        file_name: true,
        file_path: true,
      },
    });

    if (!submission) {
      return NextResponse.json(
        { error: 'ไม่พบข้อมูลเอกสารส่งตรวจในระบบ' },
        { status: 404 }
      );
    }

    const fileBuffer = await readPrivateFile(submission.file_path);

    // แปลง Buffer เป็น Uint8Array เพื่อความเข้ากันได้สูงสุดกับ NextResponse ใน TypeScript
    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${encodeURIComponent(submission.file_name)}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'ไม่สามารถอ่านไฟล์เอกสารได้';
    return NextResponse.json({ error: message }, { status: 404 });
  }
}