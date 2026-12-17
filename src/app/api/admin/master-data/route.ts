/**
 * Admin API (UC-14): ดึงข้อมูลพื้นฐานทั้ง 3 ประเภทพร้อมนับจำนวนโครงงาน (GET)
 * และเพิ่มรายการใหม่ (POST): category | year | program
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

const createMasterSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('category'),
    name: z.string().trim().min(1, 'กรุณากรอกชื่อหมวดหมู่โครงงาน').max(100),
  }),
  z.object({
    type: z.literal('year'),
    label: z
      .string()
      .trim()
      .regex(/^\d{4}$/, 'ปีการศึกษาต้องเป็นตัวเลข พ.ศ. 4 หลัก (เช่น 2569)'),
  }),
  z.object({
    type: z.literal('program'),
    name: z.string().trim().min(1, 'กรุณากรอกชื่อหลักสูตร/ภาคเรียน').max(100),
  }),
]);

export async function GET() {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [categories, academicYears, programs] = await Promise.all([
    prisma.category.findMany({
      orderBy: { category_name: 'asc' },
      include: { _count: { select: { projects: true } } },
    }),
    prisma.academicYear.findMany({
      orderBy: { year_label: 'desc' },
      include: { _count: { select: { projects: true } } },
    }),
    prisma.program.findMany({
      orderBy: { program_id: 'asc' },
      include: { _count: { select: { projects: true } } },
    }),
  ]);

  return NextResponse.json({ categories, academicYears, programs });
}

export async function POST(request: NextRequest) {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = createMasterSchema.safeParse(body);

    // UC-14 Exceptional Flow 3: กรอกไม่ครบหรือปีการศึกษาไม่ใช่ตัวเลข 4 หลัก
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'ข้อมูลไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    if (parsed.data.type === 'category') {
      const created = await prisma.category.create({
        data: { category_name: parsed.data.name, is_active: true },
      });
      return NextResponse.json(
        { message: 'เพิ่มหมวดหมู่โครงงานเรียบร้อยแล้ว', item: created },
        { status: 201 }
      );
    }

    if (parsed.data.type === 'year') {
      const created = await prisma.academicYear.create({
        data: { year_label: parsed.data.label },
      });
      return NextResponse.json(
        { message: 'เพิ่มปีการศึกษาเรียบร้อยแล้ว', item: created },
        { status: 201 }
      );
    }

    const created = await prisma.program.create({
      data: { program_name: parsed.data.name, is_active: true },
    });
    return NextResponse.json(
      { message: 'เพิ่มหลักสูตร/ภาคเรียนเรียบร้อยแล้ว', item: created },
      { status: 201 }
    );
  } catch (error) {
    // UC-14 Exceptional Flow 1: ข้อมูลซ้ำกับที่มีอยู่แล้ว
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return NextResponse.json(
        { error: 'ข้อมูลนี้มีอยู่ในระบบแล้ว' },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: 'เกิดข้อผิดพลาดขณะบันทึกข้อมูลพื้นฐาน' },
      { status: 500 }
    );
  }
}
