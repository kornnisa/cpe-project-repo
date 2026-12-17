/**
 * Admin API (UC-13): ดึงรายชื่อผู้ใช้ทั้งหมด (GET) และสร้างบัญชีผู้ใช้งานรายบุคคล (POST)
 */
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

const createUserSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(100),
  password: z
    .string()
    .min(8, 'รหัสผ่านเริ่มต้นต้องมีความยาวอย่างน้อย 8 ตัวอักษร')
    .max(100),
  full_name: z.string().trim().min(2, 'กรุณากรอกชื่อ-นามสกุล').max(100),
  student_code: z.string().trim().max(20).optional().nullable(),
  role: z.enum(['STUDENT', 'ADVISOR', 'ADMIN']),
});

export async function GET(request: NextRequest) {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q')?.trim() || '';
  const role = searchParams.get('role') || 'ALL';
  const status = searchParams.get('status') || 'ALL';

  const where: Prisma.UserWhereInput = {};

  if (q) {
    where.OR = [
      { full_name: { contains: q } },
      { email: { contains: q } },
      { student_code: { contains: q } },
    ];
  }

  if (role === 'STUDENT' || role === 'ADVISOR' || role === 'ADMIN') {
    where.role = role as UserRole;
  }

  if (status === 'ACTIVE' || status === 'SUSPENDED') {
    where.status = status as UserStatus;
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ role: 'asc' }, { created_at: 'desc' }],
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

  return NextResponse.json({ users });
}

export async function POST(request: NextRequest) {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'ข้อมูลบัญชีผู้ใช้งานไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    // แปลงค่าว่างเป็น null เพื่อไม่ให้ชน Unique Constraint ของ student_code ใน MySQL
    const studentCode =
      parsed.data.role === 'STUDENT' && parsed.data.student_code?.trim()
        ? parsed.data.student_code.trim()
        : null;

    if (parsed.data.role === 'STUDENT' && !studentCode) {
      return NextResponse.json(
        { error: 'กรุณากรอกรหัสนักศึกษาสำหรับบัญชีบทบาทนักศึกษา' },
        { status: 400 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);

    const created = await prisma.user.create({
      data: {
        email,
        password_hash: passwordHash,
        full_name: parsed.data.full_name,
        student_code: studentCode,
        role: parsed.data.role,
        status: 'ACTIVE',
      },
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

    return NextResponse.json(
      { message: 'สร้างบัญชีผู้ใช้งานเรียบร้อยแล้ว', user: created },
      { status: 201 }
    );
  } catch (error) {
    // UC-13 Exceptional Flow 1: อีเมลหรือรหัสนักศึกษาซ้ำในระบบ
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return NextResponse.json(
        { error: 'อีเมลหรือรหัสนักศึกษานี้มีอยู่ในระบบแล้ว' },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: 'เกิดข้อผิดพลาดขณะสร้างบัญชีผู้ใช้งาน' },
      { status: 500 }
    );
  }
}
