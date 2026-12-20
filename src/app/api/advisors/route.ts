/**
 * API เพิ่มรายชื่ออาจารย์ที่ปรึกษาใหม่จากหน้าส่ง/นำเข้าโครงงาน (Figma หน้า 25-26)
 * สร้างบัญชีบทบาท ADVISOR ในตาราง users โดยอัตโนมัติ (Admin สามารถแก้ไขอีเมล/ตั้งรหัสผ่านภายหลังได้)
 */
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

const createAdvisorSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(3, 'กรุณาระบุตำแหน่งและชื่อ-นามสกุลอาจารย์ที่ปรึกษา (อย่างน้อย 3 ตัวอักษร)')
    .max(100, 'ชื่ออาจารย์ต้องไม่เกิน 100 ตัวอักษร'),
});

export async function POST(request: NextRequest) {
  const auth = await checkApiRole(['STUDENT', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = createAdvisorSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'ข้อมูลชื่ออาจารย์ไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    const fullName = parsed.data.full_name;

    // ตรวจสอบว่ามีชื่ออาจารย์ท่านนี้อยู่แล้วหรือไม่ หากมีอยู่แล้วคืนค่าเดิมกลับไปเลือกทันที
    const existing = await prisma.user.findFirst({
      where: {
        role: 'ADVISOR',
        full_name: fullName,
      },
      select: { user_id: true, full_name: true, status: true },
    });

    if (existing) {
      return NextResponse.json({
        message: `พบรายชื่อ "${existing.full_name}" ในระบบแล้วและเลือกให้อัตโนมัติ`,
        advisor: { id: existing.user_id, label: existing.full_name },
        alreadyExists: true,
      });
    }

    // สร้างอีเมลชั่วคราวไม่ซ้ำกันและรหัสผ่านสุ่ม (เข้ารหัสด้วย bcrypt)
    const randomTag = crypto.randomBytes(4).toString('hex');
    const tempEmail = `advisor.${randomTag}@cpe.local`;
    const tempPasswordHash = await bcrypt.hash(crypto.randomUUID(), 10);

    const created = await prisma.user.create({
      data: {
        email: tempEmail,
        password_hash: tempPasswordHash,
        full_name: fullName,
        student_code: null,
        role: 'ADVISOR',
        status: 'ACTIVE',
      },
      select: {
        user_id: true,
        full_name: true,
      },
    });

    return NextResponse.json(
      {
        message: `เพิ่มรายชื่อ "${created.full_name}" เข้าสู่ระบบเรียบร้อยแล้ว`,
        advisor: { id: created.user_id, label: created.full_name },
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'ไม่สามารถเพิ่มรายชื่ออาจารย์ได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
