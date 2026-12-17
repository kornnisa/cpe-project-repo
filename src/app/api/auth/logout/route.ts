/**
 * API ออกจากระบบ (UC-01): ทำลายคุกกี้เซสชันและคืนสิทธิ์กลับเป็นบุคคลทั่วไป (Guest)
 */
import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth';

export async function POST() {
  await clearSessionCookie();
  return NextResponse.json({ message: 'ออกจากระบบเรียบร้อยแล้ว' });
}
