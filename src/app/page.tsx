/**
 * หน้าหลักของระบบ (รวมหน้าแรกและคลังโครงงานเป็นหน้าเดียวกัน)
 */
import { prisma } from '@/lib/prisma';
import ProjectCatalogClient from '@/components/projects/ProjectCatalogClient';

export const instant = false;

export default async function HomeRepositoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    year?: string;
    category?: string;
    program?: string;
  }>;
}) {
  const params = await searchParams;

  const [projects, years, categories, programs] = await Promise.all([
    prisma.project.findMany({
      where: { status: 'PUBLISHED' },
      include: {
        advisor: { select: { full_name: true } },
        category: { select: { category_id: true, category_name: true } },
        academicYear: { select: { year_id: true, year_label: true } },
        program: { select: { program_id: true, program_name: true } },
        members: { select: { member_name: true, student_code: true } },
        keywords: { include: { keyword: true } },
        files: {
          where: { file_type: 'POSTER', approval_status: 'APPROVED' },
          orderBy: [{ is_latest: 'desc' }, { uploaded_at: 'desc' }],
          take: 1,
          select: { file_id: true, file_name: true },
        },
      },
      orderBy: [{ approved_at: 'desc' }, { project_id: 'desc' }],
    }),
    prisma.academicYear.findMany({ orderBy: { year_label: 'desc' } }),
    prisma.category.findMany({
      where: { is_active: true },
      orderBy: { category_name: 'asc' },
    }),
    prisma.program.findMany({
      where: { is_active: true },
      orderBy: { program_id: 'asc' },
    }),
  ]);

  const serialized = projects.map((p) => {
    const poster = p.files[0];
    const isImagePoster = poster && /\.(png|jpe?g)$/i.test(poster.file_name);
    return {
      project_id: p.project_id,
      title_th: p.title_th,
      title_en: p.title_en,
      abstract: p.abstract,
      approved_at: p.approved_at ? p.approved_at.toISOString() : null,
      advisor_name: p.advisor.full_name,
      category_id: p.category.category_id,
      category_name: p.category.category_name,
      year_id: p.academicYear.year_id,
      year_label: p.academicYear.year_label,
      program_id: p.program.program_id,
      program_name: p.program.program_name,
      members: p.members,
      keywords: p.keywords.map((k) => k.keyword.keyword_name),
      poster_image_url: isImagePoster
        ? `/api/projects/files/${poster.file_id}?mode=preview`
        : null,
    };
  });

  // นับจำนวนโครงงานที่เผยแพร่ในแต่ละตัวกรอง + คำสำคัญยอดนิยม
  const kwCount = new Map<string, number>();
  for (const p of serialized) {
    for (const kw of p.keywords) {
      kwCount.set(kw, (kwCount.get(kw) ?? 0) + 1);
    }
  }
  const popularKeywords = Array.from(kwCount.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([kw]) => kw);

  return (
    <ProjectCatalogClient
      initialProjects={serialized}
      years={years.map((y) => ({
        id: y.year_id,
        label: y.year_label,
        count: serialized.filter((p) => p.year_id === y.year_id).length,
      }))}
      categories={categories.map((c) => ({
        id: c.category_id,
        label: c.category_name,
        count: serialized.filter((p) => p.category_id === c.category_id).length,
      }))}
      programs={programs.map((p) => ({
        id: p.program_id,
        label: p.program_name,
        count: serialized.filter((pr) => pr.program_id === p.program_id).length,
      }))}
      popularKeywords={popularKeywords}
      initialQuery={params.q?.trim() || ''}
      initialYear={params.year || ''}
      initialCategory={params.category || ''}
      initialProgram={params.program || ''}
    />
  );
}
