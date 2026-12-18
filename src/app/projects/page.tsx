/**
 * หน้าคลังโครงงานสาธารณะ (UC-02)
 * ค้นหาและกรองโครงงานที่เผยแพร่แล้ว (PUBLISHED) ตามปีการศึกษา หมวดหมู่ และหลักสูตร 3 แบบ
 */
import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { Prisma } from '@prisma/client';
import { BookOpen, Calendar, GraduationCap, Search, Tag, User } from 'lucide-react';
import { prisma } from '@/lib/prisma';

type SearchParams = {
  q?: string;
  year?: string;
  category?: string;
  program?: string;
};

export default function ProjectsCatalogPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-slate-500 sm:px-6">
          กำลังโหลดคลังโครงงาน...
        </div>
      }
    >
      <ProjectsCatalogContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ProjectsCatalogContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();

  const params = await searchParams;
  const q = params.q?.trim() || '';
  const year = params.year || '';
  const category = params.category || '';
  const program = params.program || '';

  const where: Prisma.ProjectWhereInput = { status: 'PUBLISHED' };
  if (year) where.year_id = year;
  if (category) where.category_id = category;
  if (program) where.program_id = program;

  if (q) {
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
          some: { keyword: { keyword_name: { contains: q } } },
        },
      },
    ];
  }

  const [projects, years, categories, programs] = await Promise.all([
    prisma.project.findMany({
      where,
      include: {
        advisor: { select: { full_name: true } },
        category: { select: { category_name: true } },
        academicYear: { select: { year_label: true } },
        program: { select: { program_name: true } },
        members: { select: { member_id: true, member_name: true } },
        keywords: { include: { keyword: true } },
      },
      orderBy: [{ approved_at: 'desc' }, { project_id: 'desc' }],
    }),
    prisma.academicYear.findMany({ orderBy: { year_label: 'desc' } }),
    prisma.category.findMany({ orderBy: { category_name: 'asc' } }),
    prisma.program.findMany({ orderBy: { program_id: 'asc' } }),
  ]);

  const hasFilters = Boolean(q || year || category || program);

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          คลังข้อมูลโครงงานวิศวกรรมคอมพิวเตอร์ (UC-02)
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          สืบค้นโครงงานที่เผยแพร่แล้ว ({projects.length} เรื่อง) • กรองตามปีการศึกษา หมวดหมู่ และหลักสูตร 3 แบบ
        </p>
      </div>

      <form
        method="GET"
        action="/projects"
        className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-12"
      >
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            name="q"
            defaultValue={q}
            placeholder="ชื่อโครงงาน, ผู้จัดทำ, อาจารย์, คำสำคัญ..."
            className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>

        <select
          name="year"
          defaultValue={year}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm md:col-span-2"
        >
          <option value="">ทุกปีการศึกษา</option>
          {years.map((y) => (
            <option key={y.year_id} value={y.year_id}>
              ปีการศึกษา {y.year_label}
            </option>
          ))}
        </select>

        <select
          name="category"
          defaultValue={category}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm md:col-span-2"
        >
          <option value="">ทุกหมวดหมู่</option>
          {categories.map((c) => (
            <option key={c.category_id} value={c.category_id}>
              {c.category_name}
            </option>
          ))}
        </select>

        <select
          name="program"
          defaultValue={program}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm md:col-span-2"
        >
          <option value="">ทุกหลักสูตร</option>
          {programs.map((p) => (
            <option key={p.program_id} value={p.program_id}>
              {p.program_name}
            </option>
          ))}
        </select>

        <div className="flex gap-1.5 md:col-span-2">
          <button
            type="submit"
            className="flex-1 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            ค้นหา
          </button>
          {hasFilters && (
            <Link
              href="/projects"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              ล้าง
            </Link>
          )}
        </div>
      </form>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <BookOpen className="mx-auto h-10 w-10 text-slate-400" />
          <p className="mt-3 text-base font-bold text-slate-800">
            ไม่พบโครงงานที่ตรงกับเงื่อนไขการค้นหา
          </p>
          {hasFilters && (
            <Link
              href="/projects"
              className="mt-3 inline-block rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
            >
              ล้างตัวกรองทั้งหมด
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {projects.map((p) => (
            <Link
              key={p.project_id}
              href={`/projects/${p.project_id}`}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-400 hover:shadow"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                    <Calendar className="h-3 w-3" />
                    {p.academicYear.year_label}
                  </span>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                    {p.category.category_name}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                    <GraduationCap className="h-3 w-3" />
                    {p.program.program_name}
                  </span>
                </div>

                <h2 className="text-base font-bold text-slate-900">{p.title_th}</h2>
                <p className="text-xs text-slate-500">{p.title_en}</p>
                <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                  {p.abstract}
                </p>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    ผู้จัดทำ: {p.members.map((m) => m.member_name).join(', ')}
                  </span>
                  <span>ที่ปรึกษา: {p.advisor.full_name}</span>
                </div>

                {p.keywords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <Tag className="h-3 w-3 text-slate-400" />
                    {p.keywords.map((k) => (
                      <span
                        key={k.keyword_id}
                        className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600"
                      >
                        #{k.keyword.keyword_name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
