/**
 * API ดึงรายการแจ้งเตือนล่าสุดของผู้ใช้งานที่เข้าสู่ระบบ (อ้างอิงตาราง notifications 7 คอลัมน์)
 */
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';

export async function GET() {
  const auth = await checkApiRole();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const notifications = await prisma.notification.findMany({
    where: { user_id: auth.user.user_id },
    orderBy: { created_at: 'desc' },
    take: 25,
    include: {
      project: {
        select: {
          project_id: true,
          status: true,
        },
      },
    },
  });

  const formatted = notifications.map((n) => ({
    notification_id: n.notification_id,
    project_id: n.project_id,
    project_status: n.project?.status ?? null,
    title: n.title,
    message: n.message,
    noti_type: n.noti_type,
    created_at: n.created_at.toISOString(),
  }));

  return NextResponse.json({ notifications: formatted });
}
