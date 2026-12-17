/**
 * Admin API (UC-13): นำเข้าบัญชีผู้ใช้งานแบบกลุ่ม (Bulk Import จาก CSV)
 * ตรวจสอบความถูกต้องทีละแถวด้วย Zod + ตรวจซ้ำทั้งในไฟล์และใน MySQL ก่อนบันทึกแบบ Transaction
 */
import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

const csvRowSchema = z.object({
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง').max(100),
  password: z
    .string()
    .min(8, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร')
    .max(100),
  full_name: z.string().trim().min(2, 'กรุณาระบุชื่อ-นามสกุล').max(100),
  student_code: z.string().trim().max(20).optional().default(''),
  role: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(['STUDENT', 'ADVISOR', 'ADMIN'])),
});

interface RowError {
  rowNumber: number; // เลขแถวในไฟล์ CSV (แถวที่ 1 คือ Header, ข้อมูลเริ่มแถวที่ 2)
  email: string;
  reason: string;
}

export async function POST(request: NextRequest) {
  const auth = await checkApiRole(['ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await request.json();
    const rawRows = body?.rows;

    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return NextResponse.json(
        { error: 'ไม่พบข้อมูลรายการในไฟล์ CSV กรุณาตรวจสอบไฟล์อีกครั้ง' },
        { status: 400 }
      );
    }

    if (rawRows.length > 500) {
      return NextResponse.json(
        { error: 'รองรับการนำเข้าสูงสุดครั้งละ 500 รายการ' },
        { status: 400 }
      );
    }

    const rowErrors: RowError[] = [];
    const validatedRows: Array<{
      rowNumber: number;
      email: string;
      password: string;
      full_name: string;
      student_code: string | null;
      role: 'STUDENT' | 'ADVISOR' | 'ADMIN';
    }> = [];

    const seenEmails = new Set<string>();
    const seenStudentCodes = new Set<string>();

    // 1. ตรวจสอบโครงสร้างและข้อมูลซ้ำภายในไฟล์ CSV ทีละแถว
    rawRows.forEach((raw, idx) => {
      const rowNumber = idx + 2; // แถวที่ 1 เป็นหัวคอลัมน์
      const parsed = csvRowSchema.safeParse(raw);

      if (!parsed.success) {
        rowErrors.push({
          rowNumber,
          email: String(raw?.email ?? ''),
          reason: parsed.error.issues.map((i) => i.message).join(', '),
        });
        return;
      }

      const email = parsed.data.email.toLowerCase();
      const studentCode =
        parsed.data.role === 'STUDENT' && parsed.data.student_code.trim()
          ? parsed.data.student_code.trim()
          : null;

      if (parsed.data.role === 'STUDENT' && !studentCode) {
        rowErrors.push({
          rowNumber,
          email,
          reason: 'บทบาท STUDENT ต้องระบุรหัสนักศึกษา (student_code)',
        });
        return;
      }

      if (seenEmails.has(email)) {
        rowErrors.push({
          rowNumber,
          email,
          reason: 'อีเมลซ้ำกับแถวก่อนหน้าในไฟล์ CSV',
        });
        return;
      }
      seenEmails.add(email);

      if (studentCode) {
        if (seenStudentCodes.has(studentCode)) {
          rowErrors.push({
            rowNumber,
            email,
            reason: `รหัสนักศึกษา ${studentCode} ซ้ำกับแถวก่อนหน้าในไฟล์ CSV`,
          });
          return;
        }
        seenStudentCodes.add(studentCode);
      }

      validatedRows.push({
        rowNumber,
        email,
        password: parsed.data.password,
        full_name: parsed.data.full_name,
        student_code: studentCode,
        role: parsed.data.role,
      });
    });

    // 2. ตรวจสอบอีเมลและรหัสนักศึกษาซ้ำกับฐานข้อมูล MySQL ที่มีอยู่แล้ว
    if (validatedRows.length > 0) {
      const emailsToCheck = validatedRows.map((r) => r.email);
      const codesToCheck = validatedRows
        .map((r) => r.student_code)
        .filter((c): c is string => Boolean(c));

      const existingUsers = await prisma.user.findMany({
        where: {
          OR: [
            { email: { in: emailsToCheck } },
            ...(codesToCheck.length > 0
              ? [{ student_code: { in: codesToCheck } }]
              : []),
          ],
        },
        select: { email: true, student_code: true },
      });

      const dbEmailSet = new Set(existingUsers.map((u) => u.email.toLowerCase()));
      const dbCodeSet = new Set(
        existingUsers
          .map((u) => u.student_code)
          .filter((c): c is string => Boolean(c))
      );

      for (const row of validatedRows) {
        if (dbEmailSet.has(row.email)) {
          rowErrors.push({
            rowNumber: row.rowNumber,
            email: row.email,
            reason: 'อีเมลนี้มีอยู่ในระบบแล้ว',
          });
        } else if (row.student_code && dbCodeSet.has(row.student_code)) {
          rowErrors.push({
            rowNumber: row.rowNumber,
            email: row.email,
            reason: `รหัสนักศึกษา ${row.student_code} มีอยู่ในระบบแล้ว`,
          });
        }
      }
    }

    // UC-13 Exceptional Flow 2: หากพบแถวผิดพลาด ให้รายงานหมายเลขแถวทั้งหมดและยังไม่บันทึก
    if (rowErrors.length > 0) {
      rowErrors.sort((a, b) => a.rowNumber - b.rowNumber);
      return NextResponse.json(
        {
          error: `พบข้อผิดพลาดในไฟล์ CSV จำนวน ${rowErrors.length} แถว กรุณาแก้ไขก่อนนำเข้าใหม่`,
          rowErrors,
        },
        { status: 400 }
      );
    }

    // 3. เข้ารหัสรหัสผ่านด้วย bcrypt และบันทึกทั้งหมดพร้อมกันใน Transaction
    const recordsToCreate = await Promise.all(
      validatedRows.map(async (row) => ({
        email: row.email,
        password_hash: await bcrypt.hash(row.password, 10),
        full_name: row.full_name,
        student_code: row.student_code,
        role: row.role,
        status: 'ACTIVE' as const,
      }))
    );

    const result = await prisma.$transaction(async (tx) => {
      return tx.user.createMany({ data: recordsToCreate });
    });

    return NextResponse.json(
      {
        message: `นำเข้าบัญชีผู้ใช้งานสำเร็จทั้งหมด ${result.count} บัญชี`,
        importedCount: result.count,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: 'เกิดข้อผิดพลาดระหว่างนำเข้าไฟล์ CSV' },
      { status: 500 }
    );
  }
}
