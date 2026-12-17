/**
 * PoC API: โหลด (GET) และบันทึก (PUT) รอยขีดเขียนรูปแบบ JSON แยกตามเลขหน้า
 * จัดเก็บลงตาราง Weak Entity `pdf_annotations` (Composite PK: submission_id + page_number)
 */
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import {
  PageAnnotationData,
  saveAnnotationRequestSchema,
} from '@/lib/annotation-types';

// TODO (Sprint 1): เปลี่ยนไปอ่าน user_id จาก JWT Session ของอาจารย์ที่ปรึกษาที่ล็อกอินจริง
const POC_ADVISOR_ID = 'U002';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  try {
    const { submissionId } = await context.params;

    const rows = await prisma.pdfAnnotation.findMany({
      where: { submission_id: submissionId },
      orderBy: { page_number: 'asc' },
    });

    // จัดรูปเป็น Object แยกตามเลขหน้า เช่น { "1": { strokes: [...] }, "3": { strokes: [...] } }
    const pages: Record<number, PageAnnotationData> = {};
    for (const row of rows) {
      pages[row.page_number] = row.annotation_data as unknown as PageAnnotationData;
    }

    return NextResponse.json({
      submissionId,
      annotatedPageCount: rows.length,
      pages,
    });
  } catch {
    return NextResponse.json(
      { error: 'ไม่สามารถโหลดข้อมูลรอยขีดเขียนจากฐานข้อมูลได้' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  try {
    const { submissionId } = await context.params;
    const rawBody = await request.json();

    // ตรวจสอบโครงสร้าง JSON และพิกัด [0, 1] ด้วย Zod ฝั่งเซิร์ฟเวอร์
    const parsed = saveAnnotationRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'ข้อมูลพิกัดรอยขีดเขียนไม่ถูกต้องตามรูปแบบที่กำหนด',
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { pageNumber, annotationData } = parsed.data;

    // ตรวจสอบว่ารายการส่งตรวจต้นทางมีอยู่จริง (ป้องกัน FK Error)
    const submission = await prisma.chapterSubmission.findUnique({
      where: { submission_id: submissionId },
      select: { submission_id: true },
    });

    if (!submission) {
      return NextResponse.json(
        { error: 'ไม่พบรายการส่งตรวจรายบทที่อ้างอิง' },
        { status: 404 }
      );
    }

    // หากลบเส้นในหน้านี้ออกหมดแล้ว ให้ลบแถวของหน้านี้ออกจาก MySQL เพื่อประหยัดพื้นที่
    if (annotationData.strokes.length === 0) {
      await prisma.pdfAnnotation.deleteMany({
        where: {
          submission_id: submissionId,
          page_number: pageNumber,
        },
      });

      return NextResponse.json({
        message: `ล้างข้อมูลรอยขีดเขียนหน้า ${pageNumber} ออกจากฐานข้อมูลแล้ว`,
        pageNumber,
        strokeCount: 0,
      });
    }

    // บันทึกหรืออัปเดตข้อมูล JSON ลงตาราง pdf_annotations ด้วย Composite Key
    const saved = await prisma.pdfAnnotation.upsert({
      where: {
        submission_id_page_number: {
          submission_id: submissionId,
          page_number: pageNumber,
        },
      },
      update: {
        annotation_data: annotationData as unknown as Prisma.InputJsonValue,
        updated_by: POC_ADVISOR_ID,
      },
      create: {
        submission_id: submissionId,
        page_number: pageNumber,
        annotation_data: annotationData as unknown as Prisma.InputJsonValue,
        updated_by: POC_ADVISOR_ID,
      },
    });

    return NextResponse.json({
      message: `บันทึกรอยขีดเขียนหน้า ${pageNumber} ลง MySQL เรียบร้อยแล้ว`,
      pageNumber: saved.page_number,
      strokeCount: annotationData.strokes.length,
      updatedAt: saved.updated_at,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'ไม่สามารถบันทึกรอยขีดเขียนได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}