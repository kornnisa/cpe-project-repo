'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  DownloadCloud,
  FileCheck2,
  FileUp,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

interface MasterOption {
  id: string;
  label: string;
}

interface StudentOption {
  user_id: string;
  full_name: string;
  student_code: string | null;
}

interface MemberDraft {
  user_id: string | null;
  member_name: string;
  student_code: string;
}

interface DraftFromReview {
  project_id: string;
  title_th: string;
  title_en: string;
  abstract: string;
  advisor_id: string;
  category_id: string;
  year_id: string;
  program_id: string;
  members: MemberDraft[];
  keywords: string[];
  reviewSummary: {
    totalChapters: number;
    approvedChapters: number;
    revisionChapters: number;
    pendingChapters: number;
  };
}

interface ProjectSubmitFormProps {
  currentUser: {
    user_id: string;
    full_name: string;
    student_code: string | null;
    role: 'STUDENT' | 'ADMIN';
  };
  advisors: MasterOption[];
  categories: MasterOption[];
  academicYears: MasterOption[];
  programs: MasterOption[];
  students: StudentOption[];
  suggestedKeywords: string[];
}

export default function ProjectSubmitForm({
  currentUser,
  advisors,
  categories,
  academicYears,
  programs,
  students,
  suggestedKeywords,
}: ProjectSubmitFormProps) {
  const router = useRouter();
  const isAdmin = currentUser.role === 'ADMIN';

  const [existingProjectId, setExistingProjectId] = useState<string | null>(null);
  const [draftsModalOpen, setDraftsModalOpen] = useState(false);
  const [draftsList, setDraftsList] = useState<DraftFromReview[]>([]);
  const [isLoadingDrafts, setIsLoadingDrafts] = useState(false);
  const [pulledNotice, setPulledNotice] = useState<string | null>(null);

  const [titleTh, setTitleTh] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [abstractText, setAbstractText] = useState('');
  const [advisorId, setAdvisorId] = useState(advisors[0]?.id ?? '');
  const [advisorOptions, setAdvisorOptions] = useState<MasterOption[]>(advisors);
  const [newAdvisorName, setNewAdvisorName] = useState('');
  const [isAddingAdvisor, setIsAddingAdvisor] = useState(false);
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [yearId, setYearId] = useState(academicYears[0]?.id ?? '');
  const [programId, setProgramId] = useState(programs[0]?.id ?? '');

  const [members, setMembers] = useState<MemberDraft[]>(
    isAdmin
      ? [{ user_id: null, member_name: '', student_code: '' }]
      : [
          {
            user_id: currentUser.user_id,
            member_name: currentUser.full_name,
            student_code: currentUser.student_code ?? '',
          },
        ]
  );

  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState('');

  const [reportFile, setReportFile] = useState<File | null>(null);
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [presentationFile, setPresentationFile] = useState<File | null>(null);

  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleOpenPullDrafts = async () => {
    setIsLoadingDrafts(true);
    setDraftsModalOpen(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/projects/drafts', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setDraftsList(data.drafts ?? []);
    } finally {
      setIsLoadingDrafts(false);
    }
  };

  const applyDraftToForm = (draft: DraftFromReview) => {
    setExistingProjectId(draft.project_id);
    setTitleTh(draft.title_th);
    setTitleEn(draft.title_en);
    setAbstractText(draft.abstract);
    setAdvisorId(draft.advisor_id);
    setCategoryId(draft.category_id);
    setYearId(draft.year_id);
    setProgramId(draft.program_id);
    if (draft.members.length > 0) setMembers(draft.members);
    setKeywords(draft.keywords);
    setPulledNotice(
      `เชื่อมข้อมูลจากโครงงานเดิม (${draft.project_id}) • มีประวัติส่งตรวจ ${draft.reviewSummary.totalChapters} บท`
    );
    setDraftsModalOpen(false);
  };

  const handleAddAdvisor = async () => {
    const fullName = newAdvisorName.trim();
    if (!fullName) {
      setFeedback({ type: 'error', text: 'กรุณาระบุชื่ออาจารย์ที่ปรึกษาที่ต้องการเพิ่ม' });
      return;
    }

    setIsAddingAdvisor(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/advisors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: fullName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'เพิ่มรายชื่ออาจารย์ที่ปรึกษาไม่สำเร็จ');

      const option = data.advisor as MasterOption;
      setAdvisorOptions((prev) =>
        prev.some((a) => a.id === option.id) ? prev : [...prev, option]
      );
      setAdvisorId(option.id);
      setNewAdvisorName('');
      setFeedback({ type: 'success', text: data.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เพิ่มรายชื่ออาจารย์ที่ปรึกษาไม่สำเร็จ',
      });
    } finally {
      setIsAddingAdvisor(false);
    }
  };

  const addMemberRow = () => {
    if (members.length >= 5) return;
    setMembers((prev) => [...prev, { user_id: null, member_name: '', student_code: '' }]);
  };

  const removeMemberRow = (idx: number) => {
    if (members.length <= 1) return;
    setMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSelectStudent = (idx: number, userId: string) => {
    const found = students.find((s) => s.user_id === userId);
    setMembers((prev) =>
      prev.map((m, i) =>
        i === idx
          ? found
            ? {
                user_id: found.user_id,
                member_name: found.full_name,
                student_code: found.student_code ?? '',
              }
            : { ...m, user_id: null }
          : m
      )
    );
  };

  const updateMemberField = (
    idx: number,
    field: 'member_name' | 'student_code',
    value: string
  ) => {
    setMembers((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m))
    );
  };

  const addKeyword = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned || keywords.length >= 15) return;
    if (!keywords.some((k) => k.toLowerCase() === cleaned.toLowerCase())) {
      setKeywords((prev) => [...prev, cleaned]);
    }
    setKeywordInput('');
  };

  const removeKeyword = (kw: string) => {
    setKeywords((prev) => prev.filter((k) => k !== kw));
  };

  const validateFileBeforeSelect = (
    file: File | undefined,
    maxMB: number,
    allowedExts: string[],
    label: string
  ): File | null => {
    if (!file) return null;
    const lower = file.name.toLowerCase();
    if (!allowedExts.some((ext) => lower.endsWith(ext))) {
      setFeedback({
        type: 'error',
        text: `${label}: รองรับเฉพาะไฟล์ ${allowedExts.join(', ')} เท่านั้น`,
      });
      return null;
    }
    if (file.size > maxMB * 1024 * 1024) {
      setFeedback({
        type: 'error',
        text: `${label}: ขนาดไฟล์เกิน ${maxMB} MB`,
      });
      return null;
    }
    setFeedback(null);
    return file;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!reportFile || !posterFile || !presentationFile) {
      setFeedback({
        type: 'error',
        text: 'กรุณาแนบไฟล์เอกสารให้ครบทั้ง 3 ประเภท (เล่มรายงาน, โปสเตอร์ และสไลด์นำเสนอ)',
      });
      return;
    }

    const formData = new FormData();
    formData.append(
      'metadata',
      JSON.stringify({
        existingProjectId,
        title_th: titleTh,
        title_en: titleEn,
        abstract: abstractText,
        advisor_id: advisorId,
        category_id: categoryId,
        year_id: yearId,
        program_id: programId,
        members,
        keywords,
      })
    );
    formData.append('report', reportFile);
    formData.append('poster', posterFile);
    formData.append('presentation', presentationFile);

    setIsSubmitting(true);
    setUploadProgress(0);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/projects');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      setIsSubmitting(false);
      try {
        const res = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          setUploadProgress(100);
          setFeedback({ type: 'success', text: res.message });
          setTimeout(() => {
            if (isAdmin && res.project?.project_id) {
              router.push(`/projects/${res.project.project_id}`);
            } else {
              router.push('/my-projects');
            }
            router.refresh();
          }, 1000);
        } else {
          setFeedback({ type: 'error', text: res.error || 'บันทึกโครงงานไม่สำเร็จ' });
        }
      } catch {
        setFeedback({ type: 'error', text: 'เกิดข้อผิดพลาดในการประมวลผลจากเซิร์ฟเวอร์' });
      }
    };

    xhr.onerror = () => {
      setIsSubmitting(false);
      setFeedback({ type: 'error', text: 'การเชื่อมต่อขัดข้องระหว่างอัปโหลดไฟล์' });
    };

    xhr.send(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* หัวหน้าจอชัดเจน เป็นสัดส่วน */}
      <div className="ui-hero-band -mx-4 -mt-8 mb-5 flex flex-wrap items-end justify-between gap-4 px-4 py-6 sm:-mx-6 sm:px-6">
        <div className="space-y-1">
          {!isAdmin && (
            <span className="font-mono text-[10px] font-semibold tracking-[0.16em] text-indigo-600">
              ส่งตรวจสอบก่อนขึ้นคลัง
            </span>
          )}
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
            {isAdmin ? 'นำเข้าโครงงานขึ้นคลัง' : 'ส่งโครงงานฉบับสมบูรณ์ขึ้นคลัง'}
          </h1>
          <p className="text-xs text-slate-500">
            กรอกข้อมูลโครงงานและแนบเอกสารครบทั้ง 3 ประเภท
          </p>
        </div>

        {!isAdmin && (
          <button
            type="button"
            onClick={handleOpenPullDrafts}
            className="ui-btn-secondary border-blue-200 bg-blue-50/60 text-blue-700 hover:bg-blue-50"
          >
            <DownloadCloud className="h-4 w-4" />
            <span>ดึงข้อมูลจากระบบตรวจรายบท</span>
          </button>
        )}
      </div>

      {pulledNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm font-medium text-blue-800">
          <span>{pulledNotice}</span>
          <button
            type="button"
            onClick={() => {
              setExistingProjectId(null);
              setPulledNotice(null);
            }}
            className="text-xs font-semibold text-blue-700 underline"
          >
            ยกเลิกการเชื่อมโยง
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* ส่วนที่ 1: ข้อมูลโครงงาน */}
      <section className="ui-card space-y-4 p-5 sm:p-6">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="inline-flex rounded-lg bg-indigo-50 px-3 py-1.5 text-sm font-bold text-[#1e3a8a]">
            ข้อมูลรายละเอียดโครงงาน
          </h2>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ชื่อโครงงาน (ภาษาไทย) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={titleTh}
                onChange={(e) => setTitleTh(e.target.value)}
                required
                maxLength={255}
                placeholder="ระบุชื่อโครงงานภาษาไทย"
                className="ui-input h-9"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ชื่อโครงงาน (ภาษาอังกฤษ) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                required
                maxLength={255}
                placeholder="Project Title in English"
                className="ui-input h-9"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              บทคัดย่อ (Abstract) <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={abstractText}
              onChange={(e) => setAbstractText(e.target.value)}
              required
              rows={4}
              maxLength={5000}
              placeholder="สรุปวัตถุประสงค์ วิธีการดำเนินงาน และผลลัพธ์ของโครงงาน..."
              className="ui-textarea"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                อาจารย์ที่ปรึกษาหลัก <span className="text-rose-500">*</span>
              </label>
              <select
                value={advisorId}
                onChange={(e) => setAdvisorId(e.target.value)}
                required
                className="ui-input"
              >
                {advisorOptions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                หมวดหมู่โครงงาน <span className="text-rose-500">*</span>
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                required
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
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                หลักสูตร / ภาคเรียน <span className="text-rose-500">*</span>
              </label>
              <select
                value={programId}
                onChange={(e) => setProgramId(e.target.value)}
                required
                className="ui-input"
              >
                {programs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ปีการศึกษา <span className="text-rose-500">*</span>
              </label>
              <select
                value={yearId}
                onChange={(e) => setYearId(e.target.value)}
                required
                className="ui-input h-9"
              >
                {academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    พ.ศ. {y.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[220px] flex-1">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  เพิ่มอาจารย์ที่ปรึกษาใหม่
                </label>
                <input
                  type="text"
                  value={newAdvisorName}
                  onChange={(e) => setNewAdvisorName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddAdvisor();
                    }
                  }}
                  maxLength={100}
                  placeholder="ระบุตำแหน่งและชื่อ-นามสกุล เช่น ผศ.ดร.สมชาย ใจดี"
                  className="ui-input"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleAddAdvisor()}
                disabled={isAddingAdvisor || !newAdvisorName.trim()}
                className="ui-btn-primary h-9 shrink-0 rounded-lg px-3 text-xs"
              >
                {isAddingAdvisor ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>เพิ่มอาจารย์ที่ปรึกษา</span>
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              รายชื่อใหม่จะถูกบันทึกในระบบทันที และถูกเลือกเป็นอาจารย์ที่ปรึกษาหลักโดยอัตโนมัติ
            </p>
          </div>
        </div>
      </section>

      {/* ส่วนที่ 2: สมาชิกและคำสำคัญ */}
      <section className="ui-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="inline-flex rounded-lg bg-indigo-50 px-3 py-1.5 text-sm font-bold text-[#1e3a8a]">
                สมาชิกโครงงาน ({members.length}/5 คน) และคำสำคัญ
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={addMemberRow}
            disabled={members.length >= 5}
            className="ui-btn-secondary h-9 px-3 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>เพิ่มสมาชิก</span>
          </button>
        </div>

        <div className="space-y-3">
          {members.map((m, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 sm:grid-cols-12"
            >
              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  เลือกจากบัญชีในระบบ
                </label>
                <select
                  value={m.user_id ?? ''}
                  onChange={(e) => handleSelectStudent(idx, e.target.value)}
                  className="ui-input"
                >
                  <option value="">-- ระบุชื่อเอง --</option>
                  {students.map((s) => (
                    <option key={s.user_id} value={s.user_id}>
                      {s.student_code ? `${s.student_code} — ` : ''}
                      {s.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  ชื่อ-นามสกุล คนที่ {idx + 1} *
                </label>
                <input
                  type="text"
                  value={m.member_name}
                  onChange={(e) => updateMemberField(idx, 'member_name', e.target.value)}
                  required
                  placeholder="นาย/นางสาว..."
                  className="ui-input"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium text-slate-500">
                  รหัสนักศึกษา
                </label>
                <input
                  type="text"
                  value={m.student_code}
                  onChange={(e) => updateMemberField(idx, 'student_code', e.target.value)}
                  placeholder="65010001"
                  className="ui-input font-mono"
                />
              </div>

              <div className="flex items-end justify-end sm:col-span-1">
                <button
                  type="button"
                  onClick={() => removeMemberRow(idx)}
                  disabled={members.length <= 1}
                  title="ลบสมาชิก"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-600 transition hover:bg-rose-50 disabled:opacity-35"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* คำสำคัญ */}
        <div className="space-y-2.5 border-t border-slate-100 pt-5">
          <label className="block text-sm font-medium text-slate-700">
            คำสำคัญ (Keywords)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addKeyword(keywordInput);
                }
              }}
              placeholder="คำสำคัญ เช่น Next.js, AI, IoT..."
              className="ui-input flex-1"
            />
            <button
              type="button"
              onClick={() => addKeyword(keywordInput)}
              className="ui-btn-secondary shrink-0"
            >
              เพิ่มแท็ก
            </button>
          </div>

          {keywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {keywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1 text-xs font-medium text-white"
                >
                  {kw}
                  <button
                    type="button"
                    onClick={() => removeKeyword(kw)}
                    className="rounded p-0.5 hover:bg-white/20"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {suggestedKeywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span>แนะนำ:</span>
              {suggestedKeywords.slice(0, 10).map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => addKeyword(kw)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-600 transition hover:border-blue-300 hover:text-blue-700"
                >
                  + {kw}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ส่วนที่ 3: แนบเอกสาร 3 ประเภท */}
      <section className="ui-card space-y-4 p-5 sm:p-6">
        <div className="border-b border-slate-100 pb-3">
          <div>
            <h2 className="inline-flex rounded-lg bg-indigo-50 px-3 py-1.5 text-sm font-bold text-[#1e3a8a]">
              แนบเอกสารฉบับสมบูรณ์ครบ 3 ประเภท
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              title: '1. เล่มรายงานฉบับสมบูรณ์',
              hint: '.pdf • สูงสุด 100 MB',
              accept: '.pdf,application/pdf',
              file: reportFile,
              onChange: (f?: File) =>
                setReportFile(validateFileBeforeSelect(f, 100, ['.pdf'], 'เล่มรายงาน')),
            },
            {
              title: '2. โปสเตอร์โครงงาน',
              hint: '.pdf, .png, .jpg • สูงสุด 50 MB',
              accept: '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg',
              file: posterFile,
              onChange: (f?: File) =>
                setPosterFile(
                  validateFileBeforeSelect(
                    f,
                    50,
                    ['.pdf', '.png', '.jpg', '.jpeg'],
                    'โปสเตอร์'
                  )
                ),
            },
            {
              title: '3. ไฟล์นำเสนอ (สไลด์)',
              hint: '.pdf • สูงสุด 200 MB',
              accept: '.pdf,application/pdf',
              file: presentationFile,
              onChange: (f?: File) =>
                setPresentationFile(
                  validateFileBeforeSelect(f, 200, ['.pdf'], 'ไฟล์นำเสนอ')
                ),
            },
          ].map((slot) => (
            <label
              key={slot.title}
              className={`flex cursor-pointer flex-col justify-between rounded-2xl border-2 border-dashed p-5 transition ${
                slot.file
                  ? 'border-emerald-300 bg-emerald-50/40'
                  : 'border-slate-200 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-900">{slot.title}</span>
                  {slot.file ? (
                    <FileCheck2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <FileUp className="h-5 w-5 text-slate-400" />
                  )}
                </div>
                <p className="text-xs text-slate-500">{slot.hint}</p>
              </div>

              <div className="mt-4 truncate rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-medium text-slate-700">
                {slot.file
                  ? `${slot.file.name} (${(slot.file.size / (1024 * 1024)).toFixed(2)} MB)`
                  : 'คลิกเพื่อเลือกไฟล์'}
              </div>

              <input
                type="file"
                accept={slot.accept}
                onChange={(e) => slot.onChange(e.target.files?.[0])}
                className="hidden"
              />
            </label>
          ))}
        </div>

        {isSubmitting && (
          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-xs font-semibold text-slate-700">
              <span>กำลังอัปโหลดไฟล์...</span>
              <span className="font-mono">{uploadProgress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="ui-btn-primary h-11 px-6"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>
            {isAdmin
              ? 'นำเข้าและเผยแพร่ขึ้นคลังทันที'
              : 'ส่งโครงงานขึ้นคลัง (รออนุมัติ)'}
          </span>
        </button>
      </div>

      {/* โมดอลดึงโครงงานเดิม (UC-06) */}
      {draftsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setDraftsModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                เลือกโครงงานเดิมจากระบบตรวจรายบท
              </h3>
              <button
                type="button"
                onClick={() => setDraftsModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isLoadingDrafts ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>กำลังค้นหาโครงงานเดิม...</span>
              </div>
            ) : draftsList.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                ไม่พบโครงงานเดิมในระบบตรวจรายบท สามารถกรอกข้อมูลใหม่ได้ทันที
              </p>
            ) : (
              <div className="max-h-80 space-y-2.5 overflow-auto">
                {draftsList.map((d) => (
                  <button
                    key={d.project_id}
                    type="button"
                    onClick={() => applyDraftToForm(d)}
                    className="w-full rounded-xl border border-slate-200 p-4 text-left transition hover:border-blue-400 hover:bg-blue-50/40"
                  >
                    <p className="text-sm font-bold text-slate-900">{d.title_th}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{d.title_en}</p>
                    <div className="mt-2.5 flex flex-wrap gap-2 text-xs font-medium">
                      <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-700">
                        ค้างตรวจ/แก้ไข{' '}
                        {d.reviewSummary.pendingChapters + d.reviewSummary.revisionChapters} บท
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </form>
  );
}
