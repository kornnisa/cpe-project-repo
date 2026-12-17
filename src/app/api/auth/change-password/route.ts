/**
 * API เปลี่ยนรหัสผ่านด้วยตนเอง (UC-01 Main Flow ข้อ 6)
 */
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'กรุณากรอกรหัสผ่านเดิม'),
    newPassword: z
      .string()
      .min(8, 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร')
      .max(100, 'รหัสผ่านใหม่ต้องไม่เกิน 100 ตัวอักษร'),
    confirmPassword: z.string().min(1, 'กรุณายืนยันรหัสผ่านใหม่'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน',
    path: ['confirmPassword'],
  });

export async function POST(request: NextRequest) {
  const auth = await checkApiRole();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message || 'ข้อมูลรหัสผ่านไม่ถูกต้อง';
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { user_id: auth.user.user_id },
      select: { password_hash: true },
    });

    if (!dbUser) {
      return NextResponse.json({ error: 'ไม่พบบัญชีผู้ใช้งาน' }, { status: 404 });
    }

    const isMatch = await bcrypt.compare(
      parsed.data.currentPassword,
      dbUser.password_hash
    );

    if (!isMatch) {
      return NextResponse.json(
        { error: 'รหัสผ่านเดิมไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return NextResponse.json(
        { error: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม' },
        { status: 400 }
      );
    }

    const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
    await prisma.user.update({
      where: { user_id: auth.user.user_id },
      data: { password_hash: newHash },
    });

    return NextResponse.json({ message: 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว' });
  } catch {
    return NextResponse.json(
      { error: 'เกิดข้อผิดพลาดขณะเปลี่ยนรหัสผ่าน' },
      { status: 500 }
    );
  }
}
