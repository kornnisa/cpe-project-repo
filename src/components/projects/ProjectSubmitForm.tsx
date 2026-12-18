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
      if (res.ok) {
        setDraftsList(data.drafts ?? []);
      }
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
      `ดึงข้อมูลจากโครงงานเดิม (${draft.project_id}) เรียบร้อยแล้ว — เชื่อมประวัติตรวจรายบท ${draft.reviewSummary.totalChapters} บท`
    );
    setDraftsModalOpen(false);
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
    if (!cleaned) return;
    if (keywords.length >= 15) return;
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
    const okExt = allowedExts.some((ext) => lower.endsWith(ext));
    if (!okExt) {
      setFeedback({
        type: 'error',
        text: `${label}: รองรับเฉพาะไฟล์ ${allowedExts.join(', ')} เท่านั้น`,
      });
      return null;
    }
    if (file.size > maxMB * 1024 * 1024) {
      setFeedback({
        type: 'error',
        text: `${label}: ขนาดไฟล์เกิน ${maxMB} MB กรุณาลดขนาดไฟล์แล้วลองใหม่`,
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
        text: 'กรุณาแนบไฟล์เอกสารให้ครบทั้ง 3 ประเภท (เล่มรายงาน, โปสเตอร์ และไฟล์นำเสนอ)',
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
              router.push('/projects');
            }
            router.refresh();
          }, 1200);
        } else {
          setFeedback({ type: 'error', text: res.error || 'บันทึกโครงงานไม่สำเร็จ' });
        }
      } catch {
        setFeedback({ type: 'error', text: 'เกิดข้อผิดพลาดในการประมวลผลคำตอบจากเซิร์ฟเวอร์' });
      }
    };

    xhr.onerror = () => {
      setIsSubmitting(false);
      setFeedback({
        type: 'error',
        text: 'การเชื่อมต่อขัดข้องระหว่างอัปโหลดไฟล์ ระบบยกเลิกการบันทึกแล้ว กรุณาลองใหม่',
      });
    };

    xhr.send(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-block rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
            {isAdmin
              ? 'โหมดผู้ดูแลระบบ (นำเข้าเผยแพร่ทันที — PUBLISHED)'
              : 'โหมดนักศึกษา (ส่งตรวจสอบก่อนเผยแพร่ — PENDING)'}
          </span>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            ส่งและนำเข้าโครงงานฉบับสมบูรณ์ขึ้นคลัง (UC-04)
          </h1>
        </div>

        {!isAdmin && (
          <button
            type="button"
            onClick={handleOpenPullDrafts}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            <DownloadCloud className="h-4 w-4" />
            <span>ดึงข้อมูลจากระบบตรวจรายบท (UC-06)</span>
          </button>
        )}
      </div>

      {pulledNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-900">
          <span>{pulledNotice}</span>
          <button
            type="button"
            onClick={() => {
              setExistingProjectId(null);
              setPulledNotice(null);
            }}
            className="rounded px-2 py-0.5 text-indigo-700 underline hover:bg-indigo-100"
          >
            ยกเลิกการเชื่อมโยง
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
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

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <h2 className="border-b border-slate-100 pb-2 text-sm font-bold text-slate-900">
          1. ข้อมูลรายละเอียดโครงงาน
        </h2>

        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              ชื่อโครงงาน (ภาษาไทย) *
            </label>
            <input
              type="text"
              value={titleTh}
              onChange={(e) => setTitleTh(e.target.value)}
              required
              maxLength={255}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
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
              maxLength={255}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              บทคัดย่อ (Abstract) *
            </label>
            <textarea
              value={abstractText}
              onChange={(e) => setAbstractText(e.target.value)}
              required
              rows={4}
              maxLength={5000}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              อาจารย์ที่ปรึกษาหลัก (1 ท่าน) *
            </label>
            <select
              value={advisorId}
              onChange={(e) => setAdvisorId(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {advisors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              หมวดหมู่โครงงาน *
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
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
              ปีการศึกษา *
            </label>
            <select
              value={yearId}
              onChange={(e) => setYearId(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              หลักสูตร / ภาคเรียน *
            </label>
            <select
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                2. รายชื่อสมาชิกผู้จัดทำ ({members.length} / 5 คน) *
              </h2>
              <p className="text-xs text-slate-500">
                {isAdmin
                  ? 'เลือกจากบัญชีนักศึกษาในระบบ หรือพิมพ์ชื่อ-รหัสรุ่นพี่ได้โดยตรง'
                  : 'รองรับ 1–5 คน (เลือกจากบัญชีนักศึกษาในระบบหรือพิมพ์ชื่อ-รหัสสมาชิก)'}
              </p>
            </div>
            <button
              type="button"
              onClick={addMemberRow}
              disabled={members.length >= 5}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>เพิ่มสมาชิก</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {members.map((m, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    เชื่อมบัญชี (ไม่บังคับสำหรับรุ่นพี่)
                  </label>
                  <select
                    value={m.user_id ?? ''}
                    onChange={(e) => handleSelectStudent(idx, e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">-- พิมพ์ชื่อเอง / รุ่นพี่ไม่มีบัญชี --</option>
                    {students.map((s) => (
                      <option key={s.user_id} value={s.user_id}>
                        {s.student_code ? `${s.student_code} — ` : ''}
                        {s.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    ชื่อ-นามสกุลสมาชิกคนที่ {idx + 1} *
                  </label>
                  <input
                    type="text"
                    value={m.member_name}
                    onChange={(e) => updateMemberField(idx, 'member_name', e.target.value)}
                    required
                    placeholder="นาย/นางสาว..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[11px] font-medium text-slate-500">
                    รหัสนักศึกษา
                  </label>
                  <input
                    type="text"
                    value={m.student_code}
                    onChange={(e) => updateMemberField(idx, 'student_code', e.target.value)}
                    placeholder="65010001"
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>

                <div className="flex items-end justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => removeMemberRow(idx)}
                    disabled={members.length <= 1}
                    title="ลบสมาชิกแถวนี้"
                    className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-35"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-4">
          <label className="block text-xs font-bold text-slate-900">
            คำสำคัญ (Keywords / Tags)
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
              placeholder="พิมพ์คำสำคัญแล้วกด Enter เช่น Next.js, IoT, AI..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => addKeyword(keywordInput)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              เพิ่มแท็ก
            </button>
          </div>

          {keywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {keywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-white"
                >
                  {kw}
                  <button
                    type="button"
                    onClick={() => removeKeyword(kw)}
                    className="rounded-full p-0.5 hover:bg-white/20"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {suggestedKeywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] text-slate-500">
              <span>คำที่มีในระบบ:</span>
              {suggestedKeywords.slice(0, 10).map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => addKeyword(kw)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-700 hover:bg-slate-100"
                >
                  + {kw}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="border-b border-slate-100 pb-2">
          <h2 className="text-sm font-bold text-slate-900">
            3. แนบไฟล์เอกสารฉบับสมบูรณ์ครบทั้ง 3 ประเภท (UC-05) *
          </h2>
          <p className="text-xs text-slate-500">
            ระบบตรวจสอบนามสกุล ขนาดไฟล์ และโครงสร้างไบต์หัวไฟล์จริง (Magic Bytes) ก่อนบันทึก
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="flex cursor-pointer flex-col justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 hover:border-slate-500 hover:bg-slate-50">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">1. เล่มรายงานฉบับสมบูรณ์ *</span>
                {reportFile ? (
                  <FileCheck2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <FileUp className="h-4 w-4 text-slate-400" />
                )}
              </div>
              <p className="text-[11px] text-slate-500">รองรับ .pdf • ไม่เกิน 100 MB</p>
            </div>
            <p className="mt-3 truncate rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200">
              {reportFile
                ? `${reportFile.name} (${(reportFile.size / (1024 * 1024)).toFixed(2)} MB)`
                : 'คลิกเพื่อเลือกไฟล์ .pdf'}
            </p>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) =>
                setReportFile(
                  validateFileBeforeSelect(
                    e.target.files?.[0],
                    100,
                    ['.pdf'],
                    'เล่มรายงาน'
                  )
                )
              }
              className="hidden"
            />
          </label>

          <label className="flex cursor-pointer flex-col justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 hover:border-slate-500 hover:bg-slate-50">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">2. โปสเตอร์โครงงาน *</span>
                {posterFile ? (
                  <FileCheck2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <FileUp className="h-4 w-4 text-slate-400" />
                )}
              </div>
              <p className="text-[11px] text-slate-500">รองรับ .pdf, .png, .jpg • ไม่เกิน 50 MB</p>
            </div>
            <p className="mt-3 truncate rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200">
              {posterFile
                ? `${posterFile.name} (${(posterFile.size / (1024 * 1024)).toFixed(2)} MB)`
                : 'คลิกเพื่อเลือกไฟล์โปสเตอร์'}
            </p>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              onChange={(e) =>
                setPosterFile(
                  validateFileBeforeSelect(
                    e.target.files?.[0],
                    50,
                    ['.pdf', '.png', '.jpg', '.jpeg'],
                    'โปสเตอร์'
                  )
                )
              }
              className="hidden"
            />
          </label>

          <label className="flex cursor-pointer flex-col justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 hover:border-slate-500 hover:bg-slate-50">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">3. ไฟล์นำเสนอ (สไลด์) *</span>
                {presentationFile ? (
                  <FileCheck2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <FileUp className="h-4 w-4 text-slate-400" />
                )}
              </div>
              <p className="text-[11px] text-slate-500">รองรับ .pdf • ไม่เกิน 200 MB</p>
            </div>
            <p className="mt-3 truncate rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200">
              {presentationFile
                ? `${presentationFile.name} (${(presentationFile.size / (1024 * 1024)).toFixed(2)} MB)`
                : 'คลิกเพื่อเลือกไฟล์ .pdf'}
            </p>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) =>
                setPresentationFile(
                  validateFileBeforeSelect(
                    e.target.files?.[0],
                    200,
                    ['.pdf'],
                    'ไฟล์นำเสนอ'
                  )
                )
              }
              className="hidden"
            />
          </label>
        </div>

        {isSubmitting && (
          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-xs font-semibold text-slate-700">
              <span>กำลังอัปโหลดไฟล์และตรวจสอบความถูกต้อง...</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-slate-900 transition-all duration-200"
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
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>
            {isAdmin
              ? 'ยืนยันนำเข้าและเผยแพร่ขึ้นคลังทันที'
              : 'ยืนยันส่งโครงงานขึ้นคลัง (รอ Admin อนุมัติ)'}
          </span>
        </button>
      </div>

      {draftsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                เลือกโครงงานเดิมจากระบบตรวจรายบท (UC-06)
              </h3>
              <button
                type="button"
                onClick={() => setDraftsModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isLoadingDrafts ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>กำลังค้นหาโครงงานเดิมของคุณ...</span>
              </div>
            ) : draftsList.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-600">
                ไม่พบข้อมูลโครงงานเดิมในระบบตรวจรายบท ท่านสามารถกรอกข้อมูลโครงงานใหม่เพื่อส่งขึ้นคลังได้ทันที
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-auto">
                {draftsList.map((d) => (
                  <button
                    key={d.project_id}
                    type="button"
                    onClick={() => applyDraftToForm(d)}
                    className="w-full rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-indigo-400 hover:bg-indigo-50/40"
                  >
                    <p className="text-sm font-bold text-slate-900">{d.title_th}</p>
                    <p className="text-xs text-slate-500">{d.title_en}</p>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-700">
                        รหัส: {d.project_id}
                      </span>
                      <span className="rounded bg-emerald-50 px-2 py-0.5 text-emerald-700">
                        ผ่านอาจารย์: {d.reviewSummary.approvedChapters} บท
                      </span>
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-amber-700">
                        รอตรวจ/แก้ไข:{' '}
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
