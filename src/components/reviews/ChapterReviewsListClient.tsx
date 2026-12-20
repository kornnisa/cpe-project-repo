'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderPlus,
  Loader2,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { formatCpeProjectCode } from '@/lib/project-code';

export interface ReviewProjectSummary {
  project_id: string;
  title_th: string;
  title_en: string;
  status: 'DRAFT' | 'PENDING' | 'REVISION_REQUIRED' | 'PUBLISHED';
  advisor_name: string;
  year_label: string;
  category_name: string;
  program_name: string;
  members: string[];
  total_chapters: number;
  pending_count: number;
  revision_count: number;
  approved_count: number;
  last_submitted_at: string | null;
}

interface MasterOption {
  id: string;
  label: string;
}

interface StudentOption {
  user_id: string;
  full_name: string;
  student_code: string | null;
}

interface ChapterReviewsListClientProps {
  currentUser: {
    user_id: string;
    full_name: string;
    student_code: string | null;
    role: 'STUDENT' | 'ADVISOR';
  };
  projects: ReviewProjectSummary[];
  advisors: MasterOption[];
  categories: MasterOption[];
  academicYears: MasterOption[];
  programs: MasterOption[];
  students: StudentOption[];
}

export default function ChapterReviewsListClient({
  currentUser,
  projects,
  advisors,
  categories,
  academicYears,
  programs,
  students,
}: ChapterReviewsListClientProps) {
  const router = useRouter();
  const isAdvisor = currentUser.role === 'ADVISOR';

  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'PENDING' | 'REVISION' | 'DONE'>('ALL');
  const [createModalOpen, setCreateModalOpen] = useState(false);

  // ฟอร์มสร้างโครงงานร่าง (เฉพาะ Student)
  const [titleTh, setTitleTh] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [abstractText, setAbstractText] = useState('');
  const [advisorId, setAdvisorId] = useState(advisors[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [yearId, setYearId] = useState(academicYears[0]?.id ?? '');
  const [programId, setProgramId] = useState(programs[0]?.id ?? '');
  const [members, setMembers] = useState<
    Array<{ user_id: string | null; member_name: string; student_code: string }>
  >([
    {
      user_id: currentUser.user_id,
      member_name: currentUser.full_name,
      student_code: currentUser.student_code ?? '',
    },
  ]);
  const [keywordsText, setKeywordsText] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const totalPending = projects.reduce((sum, p) => sum + p.pending_count, 0);
  const totalRevision = projects.reduce((sum, p) => sum + p.revision_count, 0);
  const totalApproved = projects.reduce((sum, p) => sum + p.approved_count, 0);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (filterMode === 'PENDING' && p.pending_count === 0) return false;
      if (filterMode === 'REVISION' && p.revision_count === 0) return false;
      if (
        filterMode === 'DONE' &&
        (p.total_chapters === 0 || p.pending_count > 0 || p.revision_count > 0)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        p.title_th.toLowerCase().includes(q) ||
        p.title_en.toLowerCase().includes(q) ||
        p.members.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [projects, query, filterMode]);

  const handleCreateDraftProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    setFeedback(null);
    try {
      const keywords = keywordsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/reviews/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title_th: titleTh,
          title_en: titleEn,
          abstract: abstractText,
          advisor_id: advisorId,
          category_id: categoryId,
          year_id: yearId,
          program_id: programId,
          members,
          keywords,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'สร้างโครงงานไม่สำเร็จ');

      setCreateModalOpen(false);
      setTitleTh('');
      setTitleEn('');
      setAbstractText('');
      setKeywordsText('');
      router.push(`/reviews/project/${data.project.project_id}`);
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div>
      {/* แถบหัวสีครามอ่อน แยกสัดส่วนชัดเจน */}
      <section className="ui-hero-band">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-7 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="space-y-1">
            <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-indigo-600">
              CHAPTER REVIEW SYSTEM
            </p>
            <h1 className="text-2xl font-bold text-slate-900">
              {isAdvisor ? 'ตรวจเอกสารรายบท' : 'ส่งตรวจเอกสารรายบท'}
            </h1>
            <p className="text-sm text-slate-600">
              เลือกโครงงานที่ต้องการเพื่อเปิดดูรายการบทและตรวจเอกสาร PDF
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* ตัวเลขสรุปกะทัดรัด */}
            <div className="flex items-center gap-4 rounded-xl border border-indigo-200/80 bg-white/85 px-4 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700">
                <Clock className="h-3.5 w-3.5" />
                รอตรวจ {totalPending}
              </span>
              <span className="h-3.5 w-px bg-slate-200" />
              <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
                <AlertTriangle className="h-3.5 w-3.5" />
                แก้ไข {totalRevision}
              </span>
              <span className="h-3.5 w-px bg-slate-200" />
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                ผ่าน {totalApproved}
              </span>
            </div>

            {!isAdvisor && (
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="ui-btn-primary"
              >
                <FolderPlus className="h-4 w-4" />
                <span>สร้างโครงงานใหม่</span>
              </button>
            )}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
        {feedback && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* แถบค้นหา + ตัวกรองแบบกะทัดรัด */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อโครงงานหรือผู้จัดทำ..."
              className="ui-input pl-10"
            />
          </div>

          <div className="inline-flex flex-wrap gap-1.5">
            {[
              { key: 'ALL', label: `ทั้งหมด (${projects.length})` },
              { key: 'PENDING', label: 'มีบทรอตรวจ' },
              { key: 'REVISION', label: 'มีบทต้องแก้ไข' },
              { key: 'DONE', label: 'ผ่านครบแล้ว' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() =>
                  setFilterMode(t.key as 'ALL' | 'PENDING' | 'REVISION' | 'DONE')
                }
                className={`h-9 rounded-xl px-3.5 text-xs font-semibold transition ${
                  filterMode === t.key
                    ? 'bg-[#1e3a8a] text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* รายการโครงงานแบบการ์ดเรียบสะอาด (คลิกแล้วค่อยเข้าไปดูรายการบท) */}
        {filteredProjects.length === 0 ? (
          <div className="ui-card py-16 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700">
              {isAdvisor
                ? 'ไม่พบโครงงานในที่ปรึกษาที่ตรงกับเงื่อนไข'
                : 'ยังไม่มีรายการโครงงานสำหรับส่งตรวจรายบท'}
            </p>
            {!isAdvisor && projects.length === 0 && (
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="ui-btn-primary"
              >
                สร้างโครงงานสำหรับส่งตรวจ
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredProjects.map((proj) => {
              const cpeCode = formatCpeProjectCode({
                yearLabel: proj.year_label,
                programName: proj.program_name,
              });
              const hasUrgent = isAdvisor
                ? proj.pending_count > 0
                : proj.revision_count > 0;

              return (
                <Link
                  key={proj.project_id}
                  href={`/reviews/project/${proj.project_id}`}
                  className={`group ui-card flex flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md ${
                    hasUrgent ? 'border-l-4 border-l-[#1e3a8a]' : ''
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#1e3a8a]">
                        {cpeCode}
                      </span>
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {proj.category_name}
                      </span>
                    </div>

                    <h2 className="line-clamp-2 text-base font-bold text-slate-900 group-hover:text-[#1e3a8a]">
                      {proj.title_th}
                    </h2>

                    <p className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                      <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{proj.members.join(' • ')}</span>
                    </p>
                  </div>

                  {/* แถบสรุปสถานะรายบท + ปุ่มเข้าดู */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      {proj.pending_count > 0 && (
                        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-700">
                          รอตรวจ {proj.pending_count} บท
                        </span>
                      )}
                      {proj.revision_count > 0 && (
                        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-rose-700">
                          ต้องแก้ไข {proj.revision_count} บท
                        </span>
                      )}
                      {proj.approved_count > 0 && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                          ผ่านแล้ว {proj.approved_count} บท
                        </span>
                      )}
                      {proj.total_chapters === 0 && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-500">
                          ยังไม่ได้ส่งบทใดๆ
                        </span>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1e3a8a]">
                      <span>เปิดดูรายบท</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>

      {/* โมดอลสร้างโครงงานใหม่ (เฉพาะ Student) */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setCreateModalOpen(false)}
        >
          <form
            onSubmit={handleCreateDraftProject}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                สร้างโครงงานสำหรับส่งตรวจรายบท
              </h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  ชื่อโครงงาน (ภาษาไทย) *
                </label>
                <input
                  type="text"
                  value={titleTh}
                  onChange={(e) => setTitleTh(e.target.value)}
                  required
                  className="ui-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  ชื่อโครงงาน (ภาษาอังกฤษ) *
                </label>
                <input
                  type="text"
                  value={titleEn}
                  onChange={(e) => setTitleEn(e.target.value)}
                  required
                  className="ui-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  บทคัดย่อเบื้องต้น *
                </label>
                <textarea
                  value={abstractText}
                  onChange={(e) => setAbstractText(e.target.value)}
                  required
                  rows={3}
                  className="ui-textarea"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  อาจารย์ที่ปรึกษา *
                </label>
                <select
                  value={advisorId}
                  onChange={(e) => setAdvisorId(e.target.value)}
                  className="ui-input"
                >
                  {advisors.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  หมวดหมู่โครงงาน *
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="ui-input"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  ปีการศึกษา *
                </label>
                <select
                  value={yearId}
                  onChange={(e) => setYearId(e.target.value)}
                  className="ui-input"
                >
                  {academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      พ.ศ. {y.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  หลักสูตร / ภาคเรียน *
                </label>
                <select
                  value={programId}
                  onChange={(e) => setProgramId(e.target.value)}
                  className="ui-input"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  สมาชิกผู้จัดทำ ({members.length}/5 คน)
                </label>
                <button
                  type="button"
                  disabled={members.length >= 5}
                  onClick={() =>
                    setMembers((prev) => [
                      ...prev,
                      { user_id: null, member_name: '', student_code: '' },
                    ])
                  }
                  className="ui-btn-secondary h-8 px-2.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>เพิ่มสมาชิก</span>
                </button>
              </div>
              {members.map((m, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <select
                    value={m.user_id ?? ''}
                    onChange={(e) => {
                      const found = students.find((s) => s.user_id === e.target.value);
                      setMembers((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? found
                              ? {
                                  user_id: found.user_id,
                                  member_name: found.full_name,
                                  student_code: found.student_code ?? '',
                                }
                              : { ...row, user_id: null }
                            : row
                        )
                      );
                    }}
                    className="ui-input col-span-4 text-xs"
                  >
                    <option value="">-- เลือกบัญชี --</option>
                    {students.map((s) => (
                      <option key={s.user_id} value={s.user_id}>
                        {s.student_code ? `${s.student_code} ` : ''}
                        {s.full_name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={m.member_name}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, member_name: e.target.value } : row
                        )
                      )
                    }
                    required
                    placeholder="ชื่อ-นามสกุล"
                    className="ui-input col-span-4 text-xs"
                  />
                  <input
                    type="text"
                    value={m.student_code}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, student_code: e.target.value } : row
                        )
                      )
                    }
                    placeholder="รหัสนักศึกษา"
                    className="ui-input col-span-3 font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={members.length <= 1}
                    onClick={() =>
                      setMembers((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 flex h-10 items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-35"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                คำสำคัญ (คั่นด้วยจุลภาค เช่น Next.js, MySQL)
              </label>
              <input
                type="text"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                className="ui-input"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="ui-btn-secondary"
              >
                ยกเลิก
              </button>
              <button type="submit" disabled={isCreating} className="ui-btn-primary">
                {isCreating && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>สร้างโครงงาน</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
