'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { formatCpeProjectCode } from '@/lib/project-code';
import ProjectCard, { ProjectCardData } from '@/components/projects/ProjectCard';

export interface CatalogProjectItem extends ProjectCardData {
  approved_at: string | null;
  category_id: string;
  year_id: string;
}

interface FilterOption {
  id: string;
  label: string;
  count: number;
}

interface ProjectCatalogClientProps {
  initialProjects: CatalogProjectItem[];
  years: FilterOption[];
  categories: FilterOption[];
  programs: FilterOption[];
  popularKeywords: string[];
  initialQuery: string;
  initialYear: string;
  initialCategory: string;
  initialProgram: string;
}

export default function ProjectCatalogClient({
  initialProjects,
  years,
  categories,
  programs,
  popularKeywords,
  initialQuery,
  initialYear,
  initialCategory,
  initialProgram,
}: ProjectCatalogClientProps) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedProgram, setSelectedProgram] = useState(initialProgram);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [sortBy, setSortBy] = useState<'newest' | 'year_desc' | 'title_asc'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const hasFilters = Boolean(
    query.trim() || selectedProgram || selectedCategory || selectedYear
  );

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matched = initialProjects.filter((p) => {
      if (selectedProgram && p.program_id !== selectedProgram) return false;
      if (selectedCategory && p.category_id !== selectedCategory) return false;
      if (selectedYear && p.year_id !== selectedYear) return false;

      if (!q) return true;

      const cpeCode = formatCpeProjectCode({
        yearLabel: p.year_label,
        programName: p.program_name,
        programId: p.program_id,
      }).toLowerCase();

      return (
        cpeCode.includes(q) ||
        p.title_th.toLowerCase().includes(q) ||
        p.title_en.toLowerCase().includes(q) ||
        p.abstract.toLowerCase().includes(q) ||
        p.advisor_name.toLowerCase().includes(q) ||
        p.members.some(
          (m) =>
            m.member_name.toLowerCase().includes(q) ||
            (m.student_code && m.student_code.toLowerCase().includes(q))
        ) ||
        p.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'title_asc') return a.title_th.localeCompare(b.title_th, 'th');
      if (sortBy === 'year_desc') return b.year_label.localeCompare(a.year_label);
      const timeA = a.approved_at ? new Date(a.approved_at).getTime() : 0;
      const timeB = b.approved_at ? new Date(b.approved_at).getTime() : 0;
      return timeB - timeA;
    });
  }, [initialProjects, query, selectedProgram, selectedCategory, selectedYear, sortBy]);

  const resetFilters = () => {
    setQuery('');
    setSelectedProgram('');
    setSelectedCategory('');
    setSelectedYear('');
  };

  return (
    <div>
      {/* แถบหัว Hero สีคราม-ลาเวนเดอร์อ่อน (แก้ปัญหาหน้าขาวโล่ง + รวมค้นหาหลักไว้ในจุดเดียว) */}
      <section className="ui-hero-band">
        <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-1">
              <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-indigo-600">
                CPE PROJECT REPOSITORY
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                คลังโครงงานวิศวกรรมคอมพิวเตอร์
              </h1>
              <p className="text-sm text-slate-600">
                สืบค้นเล่มรายงานฉบับสมบูรณ์ โปสเตอร์ และสไลด์นำเสนอของสาขา
              </p>
            </div>

            {/* สถิติย่อ 3 ตัวเลขคมๆ แบบภาพตัวอย่าง */}
            <div className="flex items-center gap-6 self-start md:self-auto">
              <div className="text-center">
                <p className="font-mono text-2xl font-bold text-[#1e3a8a]">
                  {initialProjects.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500">โครงงาน</p>
              </div>
              <div className="h-8 w-px bg-indigo-200" />
              <div className="text-center">
                <p className="font-mono text-2xl font-bold text-[#1e3a8a]">
                  {years.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500">ปีการศึกษา</p>
              </div>
              <div className="h-8 w-px bg-indigo-200" />
              <div className="text-center">
                <p className="font-mono text-2xl font-bold text-[#1e3a8a]">
                  {categories.length}
                </p>
                <p className="text-[11px] font-medium text-slate-500">หมวดหมู่</p>
              </div>
            </div>
          </div>

          {/* แถบค้นหาหลักสีขาวลอยเด่นบนพื้นสีอ่อน */}
          <div className="flex flex-col gap-2 rounded-2xl border border-indigo-200/80 bg-white p-1.5 shadow-sm sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาด้วยชื่อโครงงาน, รหัส CPE-2569-4YR, ผู้จัดทำ, อาจารย์ หรือคำสำคัญ..."
                className="h-10 w-full rounded-xl bg-transparent pl-10 pr-4 text-sm text-slate-900 outline-none placeholder:text-slate-400"
              />
            </div>
            <button
              type="button"
              onClick={() => {}}
              className="ui-btn-primary shrink-0 px-5"
            >
              <span>ค้นหาโครงงาน</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* คำค้นหายอดนิยม 1 แถว */}
          {popularKeywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-1 font-medium text-slate-500">คำสำคัญ:</span>
              {popularKeywords.slice(0, 8).map((kw) => {
                const active = query.trim().toLowerCase() === kw.toLowerCase();
                return (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => setQuery(active ? '' : kw)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'border-[#1e3a8a] bg-[#1e3a8a] text-white'
                        : 'border-indigo-200/70 bg-white/80 text-slate-600 hover:border-indigo-400 hover:text-[#1e3a8a]'
                    }`}
                  >
                    {kw}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* พื้นที่หลัก 2 ฝั่งบนพื้นหลัง #eef2f6 (ซ้าย: ตัวกรอง / ขวา: การ์ด 3 คอลัมน์) */}
      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* ซ้าย: แถบตัวกรอง */}
          <aside className="lg:sticky lg:top-22 lg:col-span-3">
            <div className="ui-card divide-y divide-slate-100 p-4">
              <div className="flex items-center justify-between pb-3">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <SlidersHorizontal className="h-4 w-4 text-[#1e3a8a]" />
                  <span>ตัวกรองโครงงาน</span>
                </span>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    ล้างทั้งหมด
                  </button>
                )}
              </div>

              {/* ปีการศึกษา */}
              <div className="py-3.5 space-y-2">
                <p className="text-xs font-bold text-slate-700">ปีการศึกษา</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedYear('')}
                    className={`col-span-2 flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      selectedYear === ''
                        ? 'bg-indigo-50 font-bold text-[#1e3a8a]'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>ทุกปีการศึกษา</span>
                    <span className="font-mono text-[11px]">{initialProjects.length}</span>
                  </button>
                  {years.map((y) => {
                    const active = selectedYear === y.id;
                    return (
                      <button
                        key={y.id}
                        type="button"
                        onClick={() => setSelectedYear(active ? '' : y.id)}
                        className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition ${
                          active
                            ? 'bg-[#1e3a8a] font-bold text-white'
                            : 'bg-slate-50 text-slate-600 hover:bg-indigo-50/70'
                        }`}
                      >
                        <span className="font-mono">{y.label}</span>
                        <span className="font-mono text-[10px] opacity-75">{y.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* หมวดหมู่โครงงาน */}
              <div className="py-3.5 space-y-1.5">
                <p className="text-xs font-bold text-slate-700">หมวดหมู่โครงงาน</p>
                <div className="space-y-1">
                  {categories.map((c) => {
                    const active = selectedCategory === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCategory(active ? '' : c.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                          active
                            ? 'bg-indigo-50 font-bold text-[#1e3a8a]'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate pr-2">{c.label}</span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {c.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* หลักสูตร / ภาคเรียน 3 แบบ */}
              <div className="pt-3.5 space-y-1.5">
                <p className="text-xs font-bold text-slate-700">หลักสูตร / ภาคเรียน</p>
                <select
                  value={selectedProgram}
                  onChange={(e) => setSelectedProgram(e.target.value)}
                  className="ui-input h-9 text-xs"
                >
                  <option value="">ทุกหลักสูตร</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.count})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </aside>

          {/* ขวา: หัวแถบผลลัพธ์ + การ์ดโครงงาน 3 คอลัมน์ */}
          <section className="space-y-4 lg:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">โครงงานทั้งหมด</h2>
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-mono text-xs font-bold text-[#1e3a8a]">
                  {filteredProjects.length}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'newest' | 'year_desc' | 'title_asc')
                  }
                  className="h-9 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-700 outline-none focus:border-[#1e3a8a]"
                >
                  <option value="newest">เผยแพร่ล่าสุด</option>
                  <option value="year_desc">ปีการศึกษาล่าสุด</option>
                  <option value="title_asc">เรียงชื่อ ก–ฮ</option>
                </select>

                <div className="inline-flex h-9 items-center rounded-xl border border-slate-200/90 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    title="มุมมองการ์ด"
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                      viewMode === 'grid'
                        ? 'bg-indigo-50 text-[#1e3a8a]'
                        : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    title="มุมมองรายการ"
                    className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                      viewMode === 'list'
                        ? 'bg-indigo-50 text-[#1e3a8a]'
                        : 'text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="ui-card py-16 text-center">
                <BookOpen className="mx-auto h-9 w-9 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-700">
                  ไม่พบโครงงานที่ตรงกับเงื่อนไข
                </p>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="ui-btn-primary mt-4 h-9 text-xs"
                  >
                    แสดงโครงงานทั้งหมด
                  </button>
                )}
              </div>
            ) : (
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3'
                    : 'flex flex-col gap-4'
                }
              >
                {filteredProjects.map((project) => (
                  <ProjectCard
                    key={project.project_id}
                    project={project}
                    viewMode={viewMode}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
