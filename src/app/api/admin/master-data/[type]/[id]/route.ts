/**
 * Admin API (UC-14): แก้ไขชื่อ/เปิด-ปิดสถานะ (PATCH) และลบข้อมูลพื้นฐานพร้อมตรวจ FK (DELETE)
 * Dynamic Route: /api/admin/master-data/[type]/[id] (type = category | year | program)
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

const patchSchema = z.object({
  name: z.string().trim().min(1, 'กรุณากรอกชื่อรายการ').max(100).optional(),
  label: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'ปีการศึกษาต้องเป็นตัวเลข พ.ศ. 4 หลัก')
    .optional(),
  is_active: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { type, id } = await context.params;
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'ข้อมูลไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    if (type === 'category') {
      const updated = await prisma.category.update({
        where: { category_id: id },
        data: {
          ...(parsed.data.name !== undefined ? { category_name: parsed.data.name } : {}),
          ...(parsed.data.is_active !== undefined ? { is_active: parsed.data.is_active } : {}),
        },
      });
      return NextResponse.json({
        message: 'อัปเดตหมวดหมู่โครงงานเรียบร้อยแล้ว',
        item: updated,
      });
    }

    if (type === 'year') {
      if (!parsed.data.label) {
        return NextResponse.json(
          { error: 'กรุณาระบุปีการศึกษา 4 หลัก' },
          { status: 400 }
        );
      }
      const updated = await prisma.academicYear.update({
        where: { year_id: id },
        data: { year_label: parsed.data.label },
      });
      return NextResponse.json({
        message: 'อัปเดตปีการศึกษาเรียบร้อยแล้ว',
        item: updated,
      });
    }

    if (type === 'program') {
      const updated = await prisma.program.update({
        where: { program_id: id },
        data: {
          ...(parsed.data.name !== undefined ? { program_name: parsed.data.name } : {}),
          ...(parsed.data.is_active !== undefined ? { is_active: parsed.data.is_active } : {}),
        },
      });
      return NextResponse.json({
        message: 'อัปเดตหลักสูตร/ภาคเรียนเรียบร้อยแล้ว',
        item: updated,
      });
    }

    return NextResponse.json({ error: 'ประเภทข้อมูลไม่ถูกต้อง' }, { status: 400 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return NextResponse.json(
          { error: 'ข้อมูลนี้มีอยู่ในระบบแล้ว' },
          { status: 409 }
        );
      }
      if (error.code === 'P2025') {
        return NextResponse.json(
          { error: 'ไม่พบรายการข้อมูลนี้ในระบบ' },
          { status: 404 }
        );
      }
    }
    return NextResponse.json(
      { error: 'เกิดข้อผิดพลาดขณะอัปเดตข้อมูลพื้นฐาน' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ type: string; id: string }> }
) {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { type, id } = await context.params;

    if (type === 'category') {
      const usedCount = await prisma.project.count({ where: { category_id: id } });
      // UC-14 Exceptional Flow 2: ป้องกันลบรายการที่มีโครงงานอ้างอิงอยู่
      if (usedCount > 0) {
        return NextResponse.json(
          {
            error: `ไม่สามารถลบข้อมูลนี้ได้เนื่องจากมีโครงงานอ้างอิงใช้งานอยู่ (${usedCount} โครงงาน) แนะนำให้เปลี่ยนสถานะเป็นปิดการใช้งานแทน`,
          },
          { status: 409 }
        );
      }
      await prisma.category.delete({ where: { category_id: id } });
      return NextResponse.json({ message: 'ลบหมวดหมู่โครงงานเรียบร้อยแล้ว' });
    }

    if (type === 'year') {
      const usedCount = await prisma.project.count({ where: { year_id: id } });
      if (usedCount > 0) {
        return NextResponse.json(
          {
            error: `ไม่สามารถลบปีการศึกษานี้ได้เนื่องจากมีโครงงานอ้างอิงใช้งานอยู่ (${usedCount} โครงงาน)`,
          },
          { status: 409 }
        );
      }
      await prisma.academicYear.delete({ where: { year_id: id } });
      return NextResponse.json({ message: 'ลบปีการศึกษาเรียบร้อยแล้ว' });
    }

    if (type === 'program') {
      const usedCount = await prisma.project.count({ where: { program_id: id } });
      if (usedCount > 0) {
        return NextResponse.json(
          {
            error: `ไม่สามารถลบหลักสูตรนี้ได้เนื่องจากมีโครงงานอ้างอิงใช้งานอยู่ (${usedCount} โครงงาน) แนะนำให้เปลี่ยนสถานะเป็นปิดการใช้งานแทน`,
          },
          { status: 409 }
        );
      }
      await prisma.program.delete({ where: { program_id: id } });
      return NextResponse.json({ message: 'ลบหลักสูตร/ภาคเรียนเรียบร้อยแล้ว' });
    }

    return NextResponse.json({ error: 'ประเภทข้อมูลไม่ถูกต้อง' }, { status: 400 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2003'
    ) {
      return NextResponse.json(
        {
          error:
            'ไม่สามารถลบข้อมูลนี้ได้เนื่องจากมีโครงงานอ้างอิงใช้งานอยู่ แนะนำให้เปลี่ยนสถานะเป็นปิดการใช้งานแทน',
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: 'เกิดข้อผิดพลาดขณะลบข้อมูลพื้นฐาน' },
      { status: 500 }
    );
  }
}
