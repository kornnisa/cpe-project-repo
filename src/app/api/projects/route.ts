/**
 * API คลังโครงงาน:
 * - GET  (UC-02): ค้นหาและกรองโครงงานที่เผยแพร่แล้ว (PUBLISHED)
 * - POST (UC-04, UC-05, UC-06): ส่งและนำเข้าโครงงานฉบับสมบูรณ์พร้อมไฟล์ 3 ประเภท + Rollback
 */
import { NextRequest, NextResponse, connection } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { checkApiRole } from '@/lib/auth';
import { formatCpeProjectCode } from '@/lib/project-code';
import {
  deletePrivateFile,
  FILE_LIMITS,
  savePrivateFile,
} from '@/lib/storage';

const memberInputSchema = z.object({
  user_id: z.string().trim().optional().nullable(),
  member_name: z.string().trim().min(2, 'กรุณากรอกชื่อ-นามสกุลสมาชิกให้ครบถ้วน').max(100),
  student_code: z.string().trim().max(20).optional().nullable(),
});

const submitProjectMetadataSchema = z.object({
  existingProjectId: z.string().trim().optional().nullable(),
  title_th: z.string().trim().min(3, 'กรุณากรอกชื่อโครงงานภาษาไทย').max(255),
  title_en: z.string().trim().min(3, 'กรุณากรอกชื่อโครงงานภาษาอังกฤษ').max(255),
  abstract: z.string().trim().min(10, 'กรุณากรอกบทคัดย่อโครงงาน').max(5000),
  advisor_id: z.string().trim().min(1, 'กรุณาเลือกอาจารย์ที่ปรึกษาหลัก 1 ท่าน'),
  category_id: z.string().trim().min(1, 'กรุณาเลือกหมวดหมู่โครงงาน'),
  year_id: z.string().trim().min(1, 'กรุณาเลือกปีการศึกษา'),
  program_id: z.string().trim().min(1, 'กรุณาเลือกหลักสูตร/ภาคเรียน'),
  members: z
    .array(memberInputSchema)
    .min(1, 'ต้องระบุสมาชิกผู้จัดทำอย่างน้อย 1 คน')
    .max(5, 'ระบุสมาชิกผู้จัดทำได้สูงสุดไม่เกิน 5 คน'),
  keywords: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
});

export async function GET(request: NextRequest) {
  await connection();

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q')?.trim() || '';
  const yearId = searchParams.get('year') || '';
  const categoryId = searchParams.get('category') || '';
  const programId = searchParams.get('program') || '';

  const where: Prisma.ProjectWhereInput = {
    status: 'PUBLISHED',
  };

  if (yearId) where.year_id = yearId;
  if (categoryId) where.category_id = categoryId;
  if (programId) where.program_id = programId;

  const isCodeQuery = /^cpe[-\s]?/i.test(q);

  if (q && !isCodeQuery) {
    where.OR = [
      { title_th: { contains: q } },
      { title_en: { contains: q } },
      { abstract: { contains: q } },
      { advisor: { full_name: { contains: q } } },
      {
        members: {
          some: {
            OR: [
              { member_name: { contains: q } },
              { student_code: { contains: q } },
            ],
          },
        },
      },
      {
        keywords: {
          some: {
            keyword: { keyword_name: { contains: q } },
          },
        },
      },
    ];
  }

  const projects = await prisma.project.findMany({
    where,
    include: {
      advisor: { select: { user_id: true, full_name: true } },
      category: { select: { category_id: true, category_name: true } },
      academicYear: { select: { year_id: true, year_label: true } },
      program: { select: { program_id: true, program_name: true } },
      members: { select: { member_id: true, member_name: true, student_code: true } },
      keywords: { include: { keyword: true } },
    },
    orderBy: [{ approved_at: 'desc' }, { project_id: 'desc' }],
  });

  const visibleProjects = isCodeQuery
    ? projects.filter((project) => {
        const code = formatCpeProjectCode({
          yearLabel: project.academicYear.year_label,
          programName: project.program.program_name,
          programId: project.program.program_id,
        });
        return code.toLocaleLowerCase().includes(q.toLocaleLowerCase());
      })
    : projects;

  return NextResponse.json({ projects: visibleProjects });
}

export async function POST(request: NextRequest) {
  const auth = await checkApiRole(['STUDENT', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const savedPathsForRollback: string[] = [];

  try {
    const formData = await request.formData();
    const metadataRaw = formData.get('metadata');
    const reportFile = formData.get('report');
    const posterFile = formData.get('poster');
    const presentationFile = formData.get('presentation');

    if (typeof metadataRaw !== 'string') {
      return NextResponse.json(
        { error: 'ข้อมูลรายละเอียดโครงงานไม่สมบูรณ์' },
        { status: 400 }
      );
    }

    let metadataJson: unknown;
    try {
      metadataJson = JSON.parse(metadataRaw);
    } catch {
      return NextResponse.json(
        { error: 'รูปแบบข้อมูลรายละเอียดโครงงานไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    const parsed = submitProjectMetadataSchema.safeParse(metadataJson);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'กรุณากรอกข้อมูลโครงงานให้ครบถ้วน' },
        { status: 400 }
      );
    }

    if (
      !(reportFile instanceof File) ||
      !(posterFile instanceof File) ||
      !(presentationFile instanceof File)
    ) {
      return NextResponse.json(
        {
          error:
            'กรุณาแนบไฟล์เอกสารให้ครบทั้ง 3 ประเภท (เล่มรายงาน, โปสเตอร์ และไฟล์นำเสนอ)',
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const isAdmin = auth.user.role === 'ADMIN';

    let linkedDraftId: string | null = null;
    if (!isAdmin && data.existingProjectId) {
      const draft = await prisma.project.findFirst({
        where: {
          project_id: data.existingProjectId,
          status: 'DRAFT',
          OR: [
            { created_by: auth.user.user_id },
            { members: { some: { user_id: auth.user.user_id } } },
          ],
        },
        select: { project_id: true },
      });

      if (!draft) {
        return NextResponse.json(
          { error: 'ไม่พบโครงงานเดิมสถานะร่าง หรือโครงงานนี้ถูกส่งขึ้นคลังไปแล้ว' },
          { status: 400 }
        );
      }
      linkedDraftId = draft.project_id;
    }

    const [advisor, category, year, program] = await Promise.all([
      prisma.user.findFirst({
        where: { user_id: data.advisor_id, role: 'ADVISOR', status: 'ACTIVE' },
        select: { user_id: true },
      }),
      prisma.category.findUnique({ where: { category_id: data.category_id } }),
      prisma.academicYear.findUnique({ where: { year_id: data.year_id } }),
      prisma.program.findUnique({ where: { program_id: data.program_id } }),
    ]);

    if (!advisor) {
      return NextResponse.json(
        { error: 'ไม่พบข้อมูลอาจารย์ที่ปรึกษาที่เลือกในระบบ' },
        { status: 400 }
      );
    }
    if (!category || !year || !program) {
      return NextResponse.json(
        { error: 'หมวดหมู่ ปีการศึกษา หรือหลักสูตรที่เลือกไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    const reportBuf = Buffer.from(await reportFile.arrayBuffer());
    const savedReport = await savePrivateFile({
      category: 'projects',
      buffer: reportBuf,
      allowedMimes: ['application/pdf'],
      maxSizeBytes: FILE_LIMITS.REPORT,
    }).catch((err) => {
      throw new Error(`ไฟล์เล่มรายงาน: ${err instanceof Error ? err.message : 'ไม่ถูกต้อง'} (รองรับ .pdf ไม่เกิน 100 MB)`);
    });
    savedPathsForRollback.push(savedReport.relativePath);

    const posterBuf = Buffer.from(await posterFile.arrayBuffer());
    const savedPoster = await savePrivateFile({
      category: 'projects',
      buffer: posterBuf,
      allowedMimes: ['application/pdf', 'image/png', 'image/jpeg'],
      maxSizeBytes: FILE_LIMITS.POSTER,
    }).catch((err) => {
      throw new Error(`ไฟล์โปสเตอร์: ${err instanceof Error ? err.message : 'ไม่ถูกต้อง'} (รองรับ .pdf, .png, .jpg ไม่เกิน 50 MB)`);
    });
    savedPathsForRollback.push(savedPoster.relativePath);

    const presentationBuf = Buffer.from(await presentationFile.arrayBuffer());
    const savedPresentation = await savePrivateFile({
      category: 'projects',
      buffer: presentationBuf,
      allowedMimes: ['application/pdf'],
      maxSizeBytes: FILE_LIMITS.PRESENTATION,
    }).catch((err) => {
      throw new Error(`ไฟล์นำเสนอ: ${err instanceof Error ? err.message : 'ไม่ถูกต้อง'} (รองรับ .pdf ไม่เกิน 200 MB)`);
    });
    savedPathsForRollback.push(savedPresentation.relativePath);

    const uniqueKeywords = Array.from(
      new Set(data.keywords.map((k) => k.trim()).filter(Boolean))
    );

    const now = new Date();
    const targetProjectStatus = isAdmin ? 'PUBLISHED' : 'PENDING';
    const targetFileStatus = isAdmin ? 'APPROVED' : 'PENDING';
    const targetIsLatest = isAdmin;

    const createdProject = await prisma.$transaction(async (tx) => {
      let projectId: string;

      if (linkedDraftId) {
        const updated = await tx.project.update({
          where: { project_id: linkedDraftId },
          data: {
            title_th: data.title_th,
            title_en: data.title_en,
            abstract: data.abstract,
            status: targetProjectStatus,
            reject_reason: null,
            advisor_id: data.advisor_id,
            category_id: data.category_id,
            year_id: data.year_id,
            program_id: data.program_id,
          },
        });
        projectId = updated.project_id;

        await tx.projectMember.deleteMany({ where: { project_id: projectId } });
        await tx.projectKeyword.deleteMany({ where: { project_id: projectId } });
      } else {
        const created = await tx.project.create({
          data: {
            title_th: data.title_th,
            title_en: data.title_en,
            abstract: data.abstract,
            status: targetProjectStatus,
            advisor_id: data.advisor_id,
            category_id: data.category_id,
            year_id: data.year_id,
            program_id: data.program_id,
            created_by: auth.user.user_id,
            approved_at: isAdmin ? now : null,
          },
        });
        projectId = created.project_id;
      }

      await tx.projectMember.createMany({
        data: data.members.map((m) => ({
          project_id: projectId,
          user_id: m.user_id?.trim() ? m.user_id.trim() : null,
          member_name: m.member_name.trim(),
          student_code: m.student_code?.trim() ? m.student_code.trim() : null,
        })),
      });

      for (const kwName of uniqueKeywords) {
        const kw = await tx.keyword.upsert({
          where: { keyword_name: kwName },
          update: {},
          create: { keyword_name: kwName },
        });
        await tx.projectKeyword.create({
          data: {
            project_id: projectId,
            keyword_id: kw.keyword_id,
          },
        });
      }

      await tx.projectFile.createMany({
        data: [
          {
            project_id: projectId,
            file_type: 'REPORT',
            file_name: reportFile.name,
            file_path: savedReport.relativePath,
            file_size: savedReport.fileSize,
            version_number: 1,
            change_note: isAdmin ? 'นำเข้าโครงงานโดยผู้ดูแลระบบ' : 'ส่งเล่มรายงานฉบับสมบูรณ์ครั้งแรก',
            approval_status: targetFileStatus,
            is_latest: targetIsLatest,
            uploaded_by: auth.user.user_id,
            approved_by: isAdmin ? auth.user.user_id : null,
            approved_at: isAdmin ? now : null,
          },
          {
            project_id: projectId,
            file_type: 'POSTER',
            file_name: posterFile.name,
            file_path: savedPoster.relativePath,
            file_size: savedPoster.fileSize,
            version_number: 1,
            approval_status: targetFileStatus,
            is_latest: targetIsLatest,
            uploaded_by: auth.user.user_id,
            approved_by: isAdmin ? auth.user.user_id : null,
            approved_at: isAdmin ? now : null,
          },
          {
            project_id: projectId,
            file_type: 'PRESENTATION',
            file_name: presentationFile.name,
            file_path: savedPresentation.relativePath,
            file_size: savedPresentation.fileSize,
            version_number: 1,
            approval_status: targetFileStatus,
            is_latest: targetIsLatest,
            uploaded_by: auth.user.user_id,
            approved_by: isAdmin ? auth.user.user_id : null,
            approved_at: isAdmin ? now : null,
          },
        ],
      });

      if (!isAdmin) {
        const admins = await tx.user.findMany({
          where: { role: 'ADMIN', status: 'ACTIVE' },
          select: { user_id: true },
        });
        if (admins.length > 0) {
          await tx.notification.createMany({
            data: admins.map((adm) => ({
              user_id: adm.user_id,
              project_id: projectId,
              title: 'มีโครงงานใหม่รอตรวจสอบและอนุมัติขึ้นคลัง',
              message: `${auth.user.full_name} ส่งโครงงาน "${data.title_th}" เข้ามาในระบบคลัง`,
              noti_type: 'PROJECT_SUBMITTED',
            })),
          });
        }
      }

      return { project_id: projectId, status: targetProjectStatus };
    });

    return NextResponse.json(
      {
        message: isAdmin
          ? 'นำเข้าและเผยแพร่โครงงานขึ้นคลังเรียบร้อยแล้ว (Published)'
          : 'ส่งโครงงานฉบับสมบูรณ์เรียบร้อยแล้ว สถานะ: รอผู้ดูแลระบบตรวจสอบและอนุมัติ (Pending)',
        project: createdProject,
      },
      { status: 201 }
    );
  } catch (error) {
    await Promise.all(savedPathsForRollback.map((p) => deletePrivateFile(p)));

    const message =
      error instanceof Error ? error.message : 'เกิดข้อผิดพลาดขณะบันทึกโครงงาน';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
