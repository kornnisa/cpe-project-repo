/**
 * Admin API (UC-13): แก้ไขข้อมูล รีเซ็ตรหัสผ่าน และระงับ/เปิดใช้งานบัญชีผู้ใช้งาน (PATCH)
 */
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

const updateUserSchema = z.object({
  full_name: z.string().trim().min(2, 'กรุณากรอกชื่อ-นามสกุล').max(100).optional(),
  student_code: z.string().trim().max(20).optional().nullable(),
  role: z.enum(['STUDENT', 'ADVISOR', 'ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  newPassword: z
    .string()
    .min(8, 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร')
    .max(100)
    .optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { userId } = await context.params;
    const body = await request.json();
    const parsed = updateUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'ข้อมูลที่แก้ไขไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    // UC-13 Exceptional Flow 3: ป้องกัน Admin ระงับบัญชีของตนเองที่กำลังใช้งานอยู่
    if (userId === auth.user.user_id && parsed.data.status === 'SUSPENDED') {
      return NextResponse.json(
        { error: 'ไม่สามารถระงับบัญชีผู้ดูแลระบบที่กำลังเข้าใช้งานอยู่ได้' },
        { status: 400 }
      );
    }

    // ป้องกัน Admin ลดสิทธิ์ตัวเองจนเข้าระบบจัดการไม่ได้
    if (
      userId === auth.user.user_id &&
      parsed.data.role &&
      parsed.data.role !== 'ADMIN'
    ) {
      return NextResponse.json(
        { error: 'ไม่สามารถเปลี่ยนบทบาทบัญชีผู้ดูแลระบบที่กำลังเข้าใช้งานอยู่ได้' },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({
      where: { user_id: userId },
    });

    if (!existing) {
      return NextResponse.json({ error: 'ไม่พบบัญชีผู้ใช้งานนี้ในระบบ' }, { status: 404 });
    }

    const updateData: Prisma.UserUpdateInput = {};

    if (parsed.data.full_name !== undefined) {
      updateData.full_name = parsed.data.full_name;
    }

    const finalRole = parsed.data.role ?? existing.role;
    if (parsed.data.role !== undefined) {
      updateData.role = parsed.data.role;
    }

    if (parsed.data.student_code !== undefined) {
      const cleanedCode = parsed.data.student_code?.trim() || null;
      updateData.student_code = finalRole === 'STUDENT' ? cleanedCode : null;
    } else if (parsed.data.role && parsed.data.role !== 'STUDENT') {
      updateData.student_code = null;
    }

    if (parsed.data.status !== undefined) {
      updateData.status = parsed.data.status;
    }

    if (parsed.data.newPassword) {
      updateData.password_hash = await bcrypt.hash(parsed.data.newPassword, 10);
    }

    const updated = await prisma.user.update({
      where: { user_id: userId },
      data: updateData,
      select: {
        user_id: true,
        email: true,
        full_name: true,
        student_code: true,
        role: true,
        status: true,
        created_at: true,
      },
    });

    return NextResponse.json({
      message: 'บันทึกข้อมูลบัญชีผู้ใช้งานเรียบร้อยแล้ว',
      user: updated,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return NextResponse.json(
        { error: 'อีเมลหรือรหัสนักศึกษานี้ซ้ำกับบัญชีอื่นในระบบ' },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: 'เกิดข้อผิดพลาดขณะอัปเดตบัญชีผู้ใช้งาน' },
      { status: 500 }
    );
  }
}
