/**
 * API สตรีมไฟล์เอกสารในส่วนที่ 1 (ProjectFile) จาก Private Local Directory
 * - ?mode=preview  : Guest ดูตัวอย่างได้เฉพาะโครงงาน PUBLISHED และไฟล์ APPROVED
 * - ?mode=download : บังคับเข้าสู่ระบบก่อน (Guest ถูกปฏิเสธ HTTP 401 ตาม UC-03 & BR-02)
 */
import { NextRequest, NextResponse, connection } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionStatus } from '@/lib/auth';
import { readPrivateFile } from '@/lib/storage';

function getMimeFromPath(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/pdf';
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ fileId: string }> }
) {
  try {
    await connection();

    const { fileId } = await context.params;
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode') === 'download' ? 'download' : 'preview';

    const { user, expired } = await getSessionStatus();

    if (mode === 'download' && !user) {
      return NextResponse.json(
        {
          error: expired
            ? 'เซสชันการใช้งานของท่านหมดอายุแล้ว (ครบ 24 ชั่วโมง) กรุณาเข้าสู่ระบบใหม่อีกครั้ง'
            : 'กรุณาเข้าสู่ระบบก่อนดาวน์โหลดเอกสาร',
        },
        { status: 401 }
      );
    }

    const file = await prisma.projectFile.findUnique({
      where: { file_id: fileId },
      include: {
        project: {
          include: {
            members: { select: { user_id: true } },
          },
        },
      },
    });

    if (!file) {
      return NextResponse.json(
        { error: 'ไม่พบข้อมูลไฟล์เอกสารในระบบ' },
        { status: 404 }
      );
    }

    const isPublicApproved =
      file.project.status === 'PUBLISHED' && file.approval_status === 'APPROVED';

    if (!isPublicApproved) {
      if (!user) {
        return NextResponse.json(
          { error: 'เอกสารนี้ยังไม่เปิดเผยแพร่ กรุณาเข้าสู่ระบบ' },
          { status: 401 }
        );
      }
      const isOwnerOrRelated =
        user.role === 'ADMIN' ||
        file.project.advisor_id === user.user_id ||
        file.project.created_by === user.user_id ||
        file.project.members.some((m) => m.user_id === user.user_id);

      if (!isOwnerOrRelated) {
        return NextResponse.json(
          { error: 'ท่านไม่มีสิทธิ์เข้าถึงไฟล์เอกสารที่ยังไม่เผยแพร่นี้' },
          { status: 403 }
        );
      }
    }

    const fileBuffer = await readPrivateFile(file.file_path);
    const contentType = getMimeFromPath(file.file_path);
    const disposition = mode === 'download' ? 'attachment' : 'inline';

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(file.file_name)}`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'ไม่พบไฟล์เอกสารในระบบ กรุณาติดต่อผู้ดูแลระบบ' },
      { status: 404 }
    );
  }
}
