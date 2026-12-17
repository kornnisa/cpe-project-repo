/**
 * โมดูลจัดการการยืนยันตัวตน (Authentication) และควบคุมสิทธิ์ (RBAC)
 * อ้างอิง: UC-01, BR-01 (อายุเซสชัน 24 ชั่วโมง) และบทที่ 2 หัวข้อ 2.4.5 (JWT + jose)
 */
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify, errors as joseErrors } from 'jose';
import type { UserRole, UserStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export const SESSION_COOKIE_NAME = 'cpe_session';
export const SESSION_DURATION_SECONDS = 60 * 60 * 24; // 24 ชั่วโมง (86,400 วินาที)

export interface SessionUser {
  user_id: string;
  email: string;
  full_name: string;
  student_code: string | null;
  role: UserRole;
  status: UserStatus;
}

interface JwtSessionPayload {
  sub: string;
  role: UserRole;
  email: string;
}

function getJwtSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('กรุณากำหนดค่า JWT_SECRET ในไฟล์ .env (ความยาวอย่างน้อย 16 ตัวอักษร)');
  }
  return new TextEncoder().encode(secret);
}

/**
 * สร้าง JWT Token ที่ลงนามด้วย HS256 และกำหนดวันหมดอายุ 24 ชั่วโมง
 */
export async function createSessionToken(user: {
  user_id: string;
  role: UserRole;
  email: string;
}): Promise<string> {
  return new SignJWT({
    role: user.role,
    email: user.email,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.user_id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getJwtSecretKey());
}

/**
 * ตรวจสอบความถูกต้องและอายุของ JWT Token
 */
export async function verifySessionToken(token: string): Promise<{
  payload: JwtSessionPayload | null;
  expired: boolean;
}> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretKey(), {
      algorithms: ['HS256'],
    });

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.role !== 'string' ||
      typeof payload.email !== 'string'
    ) {
      return { payload: null, expired: false };
    }

    return {
      payload: {
        sub: payload.sub,
        role: payload.role as UserRole,
        email: payload.email,
      },
      expired: false,
    };
  } catch (err) {
    if (err instanceof joseErrors.JWTExpired) {
      return { payload: null, expired: true };
    }
    return { payload: null, expired: false };
  }
}

/**
 * บันทึก JWT ลงใน HttpOnly Cookie (อายุ 24 ชั่วโมง)
 */
export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DURATION_SECONDS,
  });
}

/**
 * ลบคุกกี้เซสชันเมื่อผู้ใช้งานออกจากระบบ
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

/**
 * อ่านข้อมูลผู้ใช้งานปัจจุบันจาก Cookie พร้อมตรวจสถานะล่าสุดใน MySQL
 * คืนค่า null หากเป็น Guest, เซสชันหมดอายุ หรือบัญชีถูกระงับสิทธิ์
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const { payload } = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { user_id: payload.sub },
    select: {
      user_id: true,
      email: true,
      full_name: true,
      student_code: true,
      role: true,
      status: true,
    },
  });

  if (!user || user.status !== 'ACTIVE') {
    return null;
  }

  return user;
}

/**
 * ตรวจสอบสถานะเซสชันแบบละเอียด (ใช้แยกกรณี "ยังไม่ล็อกอิน" กับ "หมดอายุ 24 ชม.")
 */
export async function getSessionStatus(): Promise<{
  user: SessionUser | null;
  expired: boolean;
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return { user: null, expired: false };

  const { payload, expired } = await verifySessionToken(token);
  if (expired) return { user: null, expired: true };
  if (!payload) return { user: null, expired: false };

  const user = await prisma.user.findUnique({
    where: { user_id: payload.sub },
    select: {
      user_id: true,
      email: true,
      full_name: true,
      student_code: true,
      role: true,
      status: true,
    },
  });

  if (!user || user.status !== 'ACTIVE') {
    return { user: null, expired: false };
  }

  return { user, expired: false };
}

/**
 * ตัวช่วยตรวจสิทธิ์ RBAC สำหรับ Route Handlers (คืนค่า HTTP 401 หรือ 403 เมื่อไม่ผ่าน)
 */
export async function checkApiRole(allowedRoles?: UserRole[]): Promise<
  | { ok: true; user: SessionUser }
  | { ok: false; status: 401 | 403; error: string }
> {
  const { user, expired } = await getSessionStatus();

  if (!user) {
    return {
      ok: false,
      status: 401,
      error: expired
        ? 'เซสชันการใช้งานของท่านหมดอายุแล้ว (ครบ 24 ชั่วโมง) กรุณาเข้าสู่ระบบใหม่อีกครั้ง'
        : 'กรุณาเข้าสู่ระบบก่อนดำเนินการ',
    };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      ok: false,
      status: 403,
      error: 'ท่านไม่มีสิทธิ์เข้าถึงฟังก์ชันนี้',
    };
  }

  return { ok: true, user };
}

/** ชื่อบทบาทภาษาไทยสำหรับแสดงผลบนหน้าเว็บ */
export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'ผู้ดูแลระบบ',
  ADVISOR: 'อาจารย์ที่ปรึกษา',
  STUDENT: 'นักศึกษา',
};
