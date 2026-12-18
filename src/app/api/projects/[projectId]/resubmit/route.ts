/**
 * API (AD-02 Return Loop): นักศึกษาแก้ไขข้อมูล/เปลี่ยนไฟล์บางตัวของโครงงานที่ถูก Admin ส่งกลับแก้ไข
 * (Project.status === 'REVISION_REQUIRED') แล้วส่งกลับเข้าคิว PENDING เพื่อรอตรวจสอบใหม่
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';
import { deletePrivateFile, FILE_LIMITS, savePrivateFile } from '@/lib/storage';

const resubmitMetaSchema = z.object({
  title_th: z.string().trim().min(3, 'กรุณากรอกชื่อโครงงานภาษาไทย').max(255),
  title_en: z.string().trim().min(3, 'กรุณากรอกชื่อโครงงานภาษาอังกฤษ').max(255),
  abstract: z.string().trim().min(10, 'กรุณากรอกบทคัดย่อ').max(5000),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const auth = await checkApiRole(['STUDENT']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const savedForRollback: string[] = [];

  try {
    const { projectId } = await context.params;

    const project = await prisma.project.findUnique({
      where: { project_id: projectId },
      include: {
        members: { select: { user_id: true } },
        files: true,
      },
    });

    if (!project) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลโครงงาน' }, { status: 404 });
    }

    const isOwner =
      project.created_by === auth.user.user_id ||
      project.members.some((m) => m.user_id === auth.user.user_id);

    if (!isOwner) {
      return NextResponse.json(
        { error: 'ท่านไม่มีสิทธิ์แก้ไขโครงงานนี้' },
        { status: 403 }
      );
    }

    if (project.status !== 'REVISION_REQUIRED') {
      return NextResponse.json(
        { error: 'โครงงานนี้ไม่ได้อยู่ในสถานะส่งกลับแก้ไข' },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const metaRaw = formData.get('metadata');
    if (typeof metaRaw !== 'string') {
      return NextResponse.json({ error: 'ข้อมูลโครงงานไม่สมบูรณ์' }, { status: 400 });
    }

    const parsed = resubmitMetaSchema.safeParse(JSON.parse(metaRaw));
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'กรุณากรอกข้อมูลโครงงานให้ครบถ้วน' },
        { status: 400 }
      );
    }

    const reportFile = formData.get('report');
    const posterFile = formData.get('poster');
    const presentationFile = formData.get('presentation');

    const replacements: Array<{
      fileType: 'REPORT' | 'POSTER' | 'PRESENTATION';
      fileName: string;
      relativePath: string;
      fileSize: number;
    }> = [];

    // ตรวจสอบเฉพาะไฟล์ที่นักศึกษาเลือกแนบเปลี่ยนใหม่ (หากไม่แนบจะใช้ไฟล์เดิมที่ส่งไว้แล้ว)
    if (reportFile instanceof File && reportFile.size > 0) {
      const saved = await savePrivateFile({
        category: 'projects',
        buffer: Buffer.from(await reportFile.arrayBuffer()),
        allowedMimes: ['application/pdf'],
        maxSizeBytes: FILE_LIMITS.REPORT,
      });
      savedForRollback.push(saved.relativePath);
      replacements.push({
        fileType: 'REPORT',
        fileName: reportFile.name,
        relativePath: saved.relativePath,
        fileSize: saved.fileSize,
      });
    }

    if (posterFile instanceof File && posterFile.size > 0) {
      const saved = await savePrivateFile({
        category: 'projects',
        buffer: Buffer.from(await posterFile.arrayBuffer()),
        allowedMimes: ['application/pdf', 'image/png', 'image/jpeg'],
        maxSizeBytes: FILE_LIMITS.POSTER,
      });
      savedForRollback.push(saved.relativePath);
      replacements.push({
        fileType: 'POSTER',
        fileName: posterFile.name,
        relativePath: saved.relativePath,
        fileSize: saved.fileSize,
      });
    }

    if (presentationFile instanceof File && presentationFile.size > 0) {
      const saved = await savePrivateFile({
        category: 'projects',
        buffer: Buffer.from(await presentationFile.arrayBuffer()),
        allowedMimes: ['application/pdf'],
        maxSizeBytes: FILE_LIMITS.PRESENTATION,
      });
      savedForRollback.push(saved.relativePath);
      replacements.push({
        fileType: 'PRESENTATION',
        fileName: presentationFile.name,
        relativePath: saved.relativePath,
        fileSize: saved.fileSize,
      });
    }

    const oldPathsToCleanup: string[] = [];

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { project_id: projectId },
        data: {
          title_th: parsed.data.title_th,
          title_en: parsed.data.title_en,
          abstract: parsed.data.abstract,
          status: 'PENDING',
          reject_reason: null,
        },
      });

      // เปลี่ยนไฟล์เดิมทั้งหมดที่ยังไม่ APPROVED กลับเป็น PENDING
      await tx.projectFile.updateMany({
        where: { project_id: projectId, approval_status: 'REVISION_REQUIRED' },
        data: { approval_status: 'PENDING', reject_reason: null },
      });

      // แทนที่ไฟล์ประเภทที่มีการอัปโหลดใหม่
      for (const rep of replacements) {
        const existingOfType = project.files.find((f) => f.file_type === rep.fileType);
        if (existingOfType) {
          oldPathsToCleanup.push(existingOfType.file_path);
          await tx.projectFile.update({
            where: { file_id: existingOfType.file_id },
            data: {
              file_name: rep.fileName,
              file_path: rep.relativePath,
              file_size: rep.fileSize,
              approval_status: 'PENDING',
              reject_reason: null,
              uploaded_by: auth.user.user_id,
              uploaded_at: new Date(),
            },
          });
        } else {
          await tx.projectFile.create({
            data: {
              project_id: projectId,
              file_type: rep.fileType,
              file_name: rep.fileName,
              file_path: rep.relativePath,
              file_size: rep.fileSize,
              version_number: 1,
              approval_status: 'PENDING',
              is_latest: false,
              uploaded_by: auth.user.user_id,
            },
          });
        }
      }

      const admins = await tx.user.findMany({
        where: { role: 'ADMIN', status: 'ACTIVE' },
        select: { user_id: true },
      });
      if (admins.length > 0) {
        await tx.notification.createMany({
          data: admins.map((adm) => ({
            user_id: adm.user_id,
            project_id: projectId,
            title: 'นักศึกษาส่งโครงงานแก้ไขกลับเข้าตรวจสอบใหม่',
            message: `${auth.user.full_name} แก้ไขโครงงาน "${parsed.data.title_th}" และส่งกลับเข้ามาให้ตรวจสอบอีกครั้ง`,
            noti_type: 'PROJECT_SUBMITTED',
          })),
        });
      }
    });

    // ลบไฟล์ร่างเก่าที่ถูกแทนที่ออกหลัง Transaction สำเร็จ
    await Promise.all(oldPathsToCleanup.map((p) => deletePrivateFile(p)));

    return NextResponse.json({
      message: 'ส่งโครงงานฉบับแก้ไขกลับเข้าตรวจสอบเรียบร้อยแล้ว (สถานะ: Pending)',
    });
  } catch (error) {
    await Promise.all(savedForRollback.map((p) => deletePrivateFile(p)));
    const message =
      error instanceof Error ? error.message : 'เกิดข้อผิดพลาดขณะส่งแก้ไขโครงงาน';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
