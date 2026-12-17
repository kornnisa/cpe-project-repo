/**
 * API เข้าสู่ระบบ (UC-01)
 * ตรวจสอบความครบถ้วน (Zod) -> ตรวจสอบรหัสผ่าน (bcrypt) -> ตรวจสถานะ ACTIVE -> ออก JWT 24 ชม.
 */
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { createSessionToken, setSessionCookie } from '@/lib/auth';

const loginSchema = z.object({
  email: z.string().trim().min(1, 'กรุณากรอกชื่อผู้ใช้งานและรหัสผ่านให้ครบถ้วน'),
  password: z.string().min(1, 'กรุณากรอกชื่อผู้ใช้งานและรหัสผ่านให้ครบถ้วน'),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);

    // UC-01 Exceptional Flow 1: กรอกข้อมูลไม่ครบถ้วน
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'กรุณากรอกชื่อผู้ใช้งานและรหัสผ่านให้ครบถ้วน' },
        { status: 400 }
      );
    }

    const normalizedEmail = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    // UC-01 Exceptional Flow 2: ไม่พบบัญชีหรือรหัสผ่านไม่ถูกต้อง
    if (!user) {
      return NextResponse.json(
        { error: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' },
        { status: 401 }
      );
    }

    const isPasswordValid = await bcrypt.compare(
      parsed.data.password,
      user.password_hash
    );

    if (!isPasswordValid) {
      return NextResponse.json(
        { error: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' },
        { status: 401 }
      );
    }

    // UC-01 Exceptional Flow 3: บัญชีถูกระงับการใช้งานโดย Admin
    if (user.status === 'SUSPENDED') {
      return NextResponse.json(
        { error: 'บัญชีของท่านถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ' },
        { status: 403 }
      );
    }

    // สร้าง JWT อายุ 24 ชั่วโมง และบันทึกใน HttpOnly Cookie
    const token = await createSessionToken({
      user_id: user.user_id,
      role: user.role,
      email: user.email,
    });
    await setSessionCookie(token);

    return NextResponse.json({
      message: 'เข้าสู่ระบบสำเร็จ',
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        student_code: user.student_code,
        role: user.role,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'เกิดข้อผิดพลาดระหว่างเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง',
      },
      { status: 500 }
    );
  }
}
