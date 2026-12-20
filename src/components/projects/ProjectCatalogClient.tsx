'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  LayoutGrid,
  List,
  Search,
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
}

interface ProjectCatalogClientProps {
  initialProjects: CatalogProjectItem[];
  categories: FilterOption[];
  programs: FilterOption[];
  initialQuery: string;
  initialCategory: string;
  initialProgram: string;
}

export default function ProjectCatalogClient({
  initialProjects,
  categories,
  programs,
  initialQuery,
  initialCategory,
  initialProgram,
}: ProjectCatalogClientProps) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedProgram, setSelectedProgram] = useState(initialProgram);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // ดรอปดาวน์เลือกหมวดหมู่แบบกำหนดเอง
  const [catMenuOpen, setCatMenuOpen] = useState(false);
  const catDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (catDropdownRef.current && !catDropdownRef.current.contains(e.target as Node)) {
        setCatMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const hasFilters = Boolean(query.trim() || selectedCategory || selectedProgram);

  const selectedCategoryLabel =
    categories.find((c) => c.id === selectedCategory)?.label ?? 'ทุกหมวดหมู่';

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matched = initialProjects.filter((p) => {
      if (selectedCategory && p.category_id !== selectedCategory) return false;
      if (selectedProgram && p.program_id !== selectedProgram) return false;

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
      const timeA = a.approved_at ? new Date(a.approved_at).getTime() : 0;
      const timeB = b.approved_at ? new Date(b.approved_at).getTime() : 0;
      return timeB - timeA;
    });
  }, [initialProjects, query, selectedCategory, selectedProgram]);

  const resetFilters = () => {
    setQuery('');
    setSelectedCategory('');
    setSelectedProgram('');
  };

  return (
    <div>
      {/* Hero Band โล่งสะอาดตาม Figma หน้า 2 */}
      <section className="ui-hero-band">
        <div className="mx-auto max-w-6xl space-y-5 px-4 py-7 text-center sm:px-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            คลังโครงงานวิศวกรรมคอมพิวเตอร์
          </h1>

          <div className="mx-auto flex max-w-2xl flex-col gap-2 rounded-2xl border border-indigo-200/80 bg-white p-1.5 text-left shadow-sm sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อโครงงาน ผู้จัดทำ หรือคำสำคัญ..."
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
        </div>
      </section>

      {/* พื้นที่หลัก 2 ฝั่ง: ซ้ายตัวกรอง 2 ช่อง / ขวาการ์ด 3 คอลัมน์ */}
      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <aside className="lg:sticky lg:top-22 lg:col-span-3">
            <div className="ui-card space-y-5 p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-900">ตัวกรองโครงงาน</h2>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    ล้างค่า
                  </button>
                )}
              </div>

              {/* ตัวกรองที่ 1: หมวดหมู่โครงงาน */}
              <div ref={catDropdownRef} className="relative space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  หมวดหมู่โครงงาน
                </label>
                <button
                  type="button"
                  onClick={() => setCatMenuOpen((v) => !v)}
                  className="flex h-10 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 text-left text-sm text-slate-800 transition hover:border-indigo-300"
                >
                  <span className="truncate pr-2">{selectedCategoryLabel}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                </button>

                {catMenuOpen && (
                  <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('');
                        setCatMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                        selectedCategory === ''
                          ? 'bg-indigo-50 text-[#1e3a8a]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>ทุกหมวดหมู่</span>
                      {selectedCategory === '' && <Check className="h-3.5 w-3.5" />}
                    </button>

                    {categories.map((c) => {
                      const active = selectedCategory === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(c.id);
                            setCatMenuOpen(false);
                          }}
                          className={`mt-1 flex w-full items-start justify-between gap-2 rounded-xl px-3 py-2 text-left transition ${
                            active
                              ? 'bg-indigo-50 text-[#1e3a8a]'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold leading-snug">{c.label}</p>
                          </div>
                          {active && <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ตัวกรองที่ 2: หลักสูตร / ภาคเรียน */}
              <div className="space-y-2 border-t border-slate-100 pt-4">
                <label className="block text-xs font-bold text-slate-700">
                  หลักสูตร / ภาคเรียน
                </label>
                <select
                  value={selectedProgram}
                  onChange={(e) => setSelectedProgram(e.target.value)}
                  className="ui-input"
                >
                  <option value="">ทุกหลักสูตร</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </aside>

          {/* ขวา: หัวแถบผลลัพธ์ + การ์ด 3 คอลัมน์ */}
          <section className="space-y-4 lg:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">โครงงานทั้งหมด</h2>
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-mono text-xs font-bold text-[#1e3a8a]">
                  {filteredProjects.length}
                </span>
              </div>
              <div
                role="group"
                aria-label="รูปแบบการแสดงผล"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1"
              >
                <button
                  type="button"
                  aria-label="มุมมองการ์ดแนวตั้ง"
                  aria-pressed={viewMode === 'grid'}
                  title="มุมมองการ์ดแนวตั้ง"
                  onClick={() => setViewMode('grid')}
                  className={`rounded-lg p-2 transition ${
                    viewMode === 'grid'
                      ? 'bg-indigo-50 text-[#1e3a8a]'
                      : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="มุมมองรายการแนวนอน"
                  aria-pressed={viewMode === 'list'}
                  title="มุมมองรายการแนวนอน"
                  onClick={() => setViewMode('list')}
                  className={`rounded-lg p-2 transition ${
                    viewMode === 'list'
                      ? 'bg-indigo-50 text-[#1e3a8a]'
                      : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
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
                    layout={viewMode}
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
