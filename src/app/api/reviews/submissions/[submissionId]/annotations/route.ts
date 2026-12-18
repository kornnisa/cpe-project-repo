/**
 * API โหลด (GET) และบันทึก (PUT) รอยขีดเขียนรูปแบบ JSON แยกตามหน้า (UC-11 & UC-12)
 * - GET: อนุญาตทั้งอาจารย์ที่ปรึกษาหลักและนักศึกษาเจ้าของโครงงาน
 * - PUT: อนุญาตเฉพาะอาจารย์ที่ปรึกษาหลักของโครงงานนี้เท่านั้น (บันทึก updated_by จาก JWT Session จริง)
 *   รองรับทั้งการบันทึกทีละหน้า ({ pageNumber, annotationData }) และแบบหลายหน้าพร้อมกัน ({ pages: [...] })
 */
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';
import {
  PageAnnotationData,
  saveAnnotationRequestSchema,
} from '@/lib/annotation-types';

const batchSaveAnnotationsSchema = z.object({
  pages: z.array(saveAnnotationRequestSchema).min(1).max(200),
});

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
      return NextResponse.json({ error: 'ไม่พบรายการส่งตรวจรายบท' }, { status: 404 });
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
        { error: 'ท่านไม่มีสิทธิ์ดูข้อมูลรอยขีดเขียนของโครงงานนี้' },
        { status: 403 }
      );
    }

    const rows = await prisma.pdfAnnotation.findMany({
      where: { submission_id: submissionId },
      orderBy: { page_number: 'asc' },
    });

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
      { error: 'ไม่สามารถโหลดข้อมูลรอยขีดเขียนได้ กรุณารีเฟรชหน้าจอ' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ submissionId: string }> }
) {
  // UC-11: การขีดเขียนและบันทึกสงวนสิทธิ์เฉพาะอาจารย์ที่ปรึกษา (ADVISOR) เท่านั้น
  const auth = await checkApiRole(['ADVISOR']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { submissionId } = await context.params;
    const rawBody = await request.json();

    const submission = await prisma.chapterSubmission.findUnique({
      where: { submission_id: submissionId },
      include: {
        project: { select: { advisor_id: true } },
      },
    });

    if (!submission) {
      return NextResponse.json(
        { error: 'ไม่พบรายการส่งตรวจรายบทที่อ้างอิง' },
        { status: 404 }
      );
    }

    if (submission.project.advisor_id !== auth.user.user_id) {
      return NextResponse.json(
        { error: 'ท่านไม่มีสิทธิ์ขีดเขียนบนเอกสารของโครงงานที่ไม่ได้อยู่ในที่ปรึกษา' },
        { status: 403 }
      );
    }

    // รองรับทั้งรูปแบบบันทึกหลายหน้าพร้อมกัน และรูปแบบบันทึกทีละหน้า
    let itemsToSave: Array<{
      pageNumber: number;
      annotationData: PageAnnotationData;
    }> = [];

    const batchParsed = batchSaveAnnotationsSchema.safeParse(rawBody);
    if (batchParsed.success) {
      itemsToSave = batchParsed.data.pages;
    } else {
      const singleParsed = saveAnnotationRequestSchema.safeParse(rawBody);
      if (!singleParsed.success) {
        return NextResponse.json(
          { error: 'ข้อมูลพิกัดรอยขีดเขียนไม่ถูกต้องตามรูปแบบที่กำหนด' },
          { status: 400 }
        );
      }
      itemsToSave = [singleParsed.data];
    }

    await prisma.$transaction(async (tx) => {
      for (const item of itemsToSave) {
        if (item.annotationData.strokes.length === 0) {
          await tx.pdfAnnotation.deleteMany({
            where: {
              submission_id: submissionId,
              page_number: item.pageNumber,
            },
          });
        } else {
          await tx.pdfAnnotation.upsert({
            where: {
              submission_id_page_number: {
                submission_id: submissionId,
                page_number: item.pageNumber,
              },
            },
            update: {
              annotation_data:
                item.annotationData as unknown as Prisma.InputJsonValue,
              updated_by: auth.user.user_id,
            },
            create: {
              submission_id: submissionId,
              page_number: item.pageNumber,
              annotation_data:
                item.annotationData as unknown as Prisma.InputJsonValue,
              updated_by: auth.user.user_id,
            },
          });
        }
      }
    });

    const totalAnnotatedPages = await prisma.pdfAnnotation.count({
      where: { submission_id: submissionId },
    });

    return NextResponse.json({
      message:
        itemsToSave.length === 1
          ? `บันทึกรอยขีดเขียนหน้า ${itemsToSave[0].pageNumber} เรียบร้อยแล้ว`
          : `บันทึกรอยขีดเขียนทั้งหมด ${itemsToSave.length} หน้าเรียบร้อยแล้ว`,
      annotatedPageCount: totalAnnotatedPages,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'การเชื่อมต่อขัดข้อง ไม่สามารถบันทึกรอยขีดเขียนได้ กรุณากดบันทึกใหม่อีกครั้ง';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
