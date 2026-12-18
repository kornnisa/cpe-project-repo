/**
 * API (UC-09 Main Flow ข้อ 2): นักศึกษาสร้างรายการโครงงานสถานะ DRAFT สำหรับส่งตรวจรายบทในส่วนที่ 2
 * ข้อมูลนี้สามารถดึงไปส่งขึ้นคลังโครงงาน (ส่วนที่ 1) ได้ทันทีผ่านปุ่ม UC-06
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

const memberSchema = z.object({
  user_id: z.string().trim().optional().nullable(),
  member_name: z.string().trim().min(2, 'กรุณากรอกชื่อ-นามสกุลสมาชิก').max(100),
  student_code: z.string().trim().max(20).optional().nullable(),
});

const createDraftProjectSchema = z.object({
  title_th: z.string().trim().min(3, 'กรุณากรอกชื่อโครงงานภาษาไทย').max(255),
  title_en: z.string().trim().min(3, 'กรุณากรอกชื่อโครงงานภาษาอังกฤษ').max(255),
  abstract: z.string().trim().min(10, 'กรุณากรอกบทคัดย่อเบื้องต้น').max(5000),
  advisor_id: z.string().trim().min(1, 'กรุณาเลือกอาจารย์ที่ปรึกษาหลัก 1 ท่าน'),
  category_id: z.string().trim().min(1, 'กรุณาเลือกหมวดหมู่โครงงาน'),
  year_id: z.string().trim().min(1, 'กรุณาเลือกปีการศึกษา'),
  program_id: z.string().trim().min(1, 'กรุณาเลือกหลักสูตร/ภาคเรียน'),
  members: z
    .array(memberSchema)
    .min(1, 'ต้องระบุสมาชิกผู้จัดทำอย่างน้อย 1 คน')
    .max(5, 'ระบุสมาชิกผู้จัดทำได้สูงสุดไม่เกิน 5 คน'),
  keywords: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
});

export async function POST(request: NextRequest) {
  const auth = await checkApiRole(['STUDENT']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = createDraftProjectSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'ข้อมูลโครงงานไม่ครบถ้วน' },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // ตรวจสอบการมีอยู่ของ FK (อาจารย์, หมวดหมู่, ปีการศึกษา, หลักสูตร)
    const [advisor, category, year, program] = await Promise.all([
      prisma.user.findFirst({
        where: { user_id: data.advisor_id, role: 'ADVISOR', status: 'ACTIVE' },
        select: { user_id: true },
      }),
      prisma.category.findUnique({ where: { category_id: data.category_id } }),
      prisma.academicYear.findUnique({ where: { year_id: data.year_id } }),
      prisma.program.findUnique({ where: { program_id: data.program_id } }),
    ]);

    if (!advisor) {
      return NextResponse.json(
        { error: 'ไม่พบข้อมูลอาจารย์ที่ปรึกษาที่เลือก' },
        { status: 400 }
      );
    }
    if (!category || !year || !program) {
      return NextResponse.json(
        { error: 'หมวดหมู่ ปีการศึกษา หรือหลักสูตรที่เลือกไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    const uniqueKeywords = Array.from(
      new Set(data.keywords.map((k) => k.trim()).filter(Boolean))
    );

    const created = await prisma.$transaction(async (tx) => {
      const project = await tx.project.create({
        data: {
          title_th: data.title_th,
          title_en: data.title_en,
          abstract: data.abstract,
          status: 'DRAFT',
          advisor_id: data.advisor_id,
          category_id: data.category_id,
          year_id: data.year_id,
          program_id: data.program_id,
          created_by: auth.user.user_id,
        },
      });

      await tx.projectMember.createMany({
        data: data.members.map((m) => ({
          project_id: project.project_id,
          user_id: m.user_id?.trim() ? m.user_id.trim() : null,
          member_name: m.member_name.trim(),
          student_code: m.student_code?.trim() ? m.student_code.trim() : null,
        })),
      });

      for (const kwName of uniqueKeywords) {
        const kw = await tx.keyword.upsert({
          where: { keyword_name: kwName },
          update: {},
          create: { keyword_name: kwName },
        });
        await tx.projectKeyword.create({
          data: {
            project_id: project.project_id,
            keyword_id: kw.keyword_id,
          },
        });
      }

      return project;
    });

    return NextResponse.json(
      {
        message: 'สร้างโครงงานสำหรับส่งตรวจรายบทเรียบร้อยแล้ว สามารถส่งเอกสารรายบทได้ทันที',
        project: created,
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'เกิดข้อผิดพลาดขณะสร้างโครงงาน';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
