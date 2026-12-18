'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  FilePenLine,
  FileUp,
  FolderPlus,
  Loader2,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';

export interface ReviewSubmissionItem {
  submission_id: string;
  project_id: string;
  chapter_title: string;
  version_number: number;
  file_name: string;
  file_size: number;
  student_note: string | null;
  status: 'PENDING' | 'REVISION_REQUIRED' | 'APPROVED';
  advisor_comment: string | null;
  submitter_name: string;
  reviewer_name: string | null;
  submitted_at: string;
  reviewed_at: string | null;
  annotated_page_count: number;
}

export interface ReviewProjectGroup {
  project_id: string;
  title_th: string;
  title_en: string;
  status: 'DRAFT' | 'PENDING' | 'REVISION_REQUIRED' | 'PUBLISHED';
  advisor_name: string;
  year_label: string;
  category_name: string;
  program_name: string;
  members: Array<{ member_name: string; student_code: string | null }>;
  submissions: ReviewSubmissionItem[];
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

interface ChapterReviewsDashboardProps {
  currentUser: {
    user_id: string;
    full_name: string;
    student_code: string | null;
    role: 'STUDENT' | 'ADVISOR';
  };
  projects: ReviewProjectGroup[];
  advisors: MasterOption[];
  categories: MasterOption[];
  academicYears: MasterOption[];
  programs: MasterOption[];
  students: StudentOption[];
}

const STANDARD_CHAPTERS = [
  'ส่วนหน้าและบทคัดย่อ',
  'บทที่ 1 บทนำ',
  'บทที่ 2 ทฤษฎีและงานวิจัยที่เกี่ยวข้อง',
  'บทที่ 3 การวิเคราะห์และออกแบบระบบ',
  'บทที่ 4 ผลการพัฒนาและทดสอบระบบ',
  'บทที่ 5 สรุปผลและข้อเสนอแนะ',
  'ภาคผนวกและบรรณานุกรม',
  'เล่มรายงานฉบับสมบูรณ์ (ร่างตรวจก่อนขึ้นคลัง)',
];

const STATUS_BADGE: Record<
  ReviewSubmissionItem['status'],
  { label: string; className: string }
> = {
  PENDING: { label: 'รออาจารย์ตรวจ', className: 'bg-amber-100 text-amber-800' },
  REVISION_REQUIRED: {
    label: 'ให้แก้ไขส่งใหม่',
    className: 'bg-rose-100 text-rose-700',
  },
  APPROVED: { label: 'อนุมัติผ่านแล้ว', className: 'bg-emerald-100 text-emerald-700' },
};

export default function ChapterReviewsDashboard({
  currentUser,
  projects,
  advisors,
  categories,
  academicYears,
  programs,
  students,
}: ChapterReviewsDashboardProps) {
  const router = useRouter();
  const isAdvisor = currentUser.role === 'ADVISOR';

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'REVISION_REQUIRED' | 'APPROVED'>('ALL');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // โมดอลส่งเอกสารรายบท (UC-09)
  const [submitModalProject, setSubmitModalProject] = useState<ReviewProjectGroup | null>(null);
  const [chapterChoice, setChapterChoice] = useState<string>(STANDARD_CHAPTERS[1]);
  const [customChapterTitle, setCustomChapterTitle] = useState('');
  const [studentNote, setStudentNote] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  // โมดอลสร้างโครงงานใหม่สำหรับส่งตรวจ (DRAFT — เฉพาะ Student)
  const [createModalOpen, setCreateModalOpen] = useState(false);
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
  const [isCreatingProject, setIsCreatingProject] = useState(false);

  // สรุปสถิติเวอร์ชันล่าสุดของแต่ละบท across ทุกโครงงาน
  const latestChapterEntries: ReviewSubmissionItem[] = [];
  for (const p of projects) {
    const byChapter = new Map<string, ReviewSubmissionItem>();
    for (const s of p.submissions) {
      const existing = byChapter.get(s.chapter_title);
      if (!existing || s.version_number > existing.version_number) {
        byChapter.set(s.chapter_title, s);
      }
    }
    latestChapterEntries.push(...Array.from(byChapter.values()));
  }

  const countPending = latestChapterEntries.filter((s) => s.status === 'PENDING').length;
  const countRevision = latestChapterEntries.filter(
    (s) => s.status === 'REVISION_REQUIRED'
  ).length;
  const countApproved = latestChapterEntries.filter((s) => s.status === 'APPROVED').length;

  // เปิดโมดอลส่งรายบท (รองรับกดจากปุ่ม "ส่งฉบับแก้ไข" เพื่อเติมชื่อบทเดิมให้ทันที)
  const openSubmitChapterModal = (project: ReviewProjectGroup, presetTitle?: string) => {
    setSubmitModalProject(project);
    setFeedback(null);
    setPdfFile(null);
    setStudentNote('');
    setUploadProgress(0);

    if (presetTitle) {
      if (STANDARD_CHAPTERS.includes(presetTitle)) {
        setChapterChoice(presetTitle);
        setCustomChapterTitle('');
      } else {
        setChapterChoice('__CUSTOM__');
        setCustomChapterTitle(presetTitle);
      }
    } else {
      setChapterChoice(STANDARD_CHAPTERS[1]);
      setCustomChapterTitle('');
    }
  };

  // ส่งเอกสารรายบท (UC-09) พร้อม Upload Progress Bar
  const handleSubmitChapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitModalProject || !pdfFile) return;

    const finalTitle =
      chapterChoice === '__CUSTOM__' ? customChapterTitle.trim() : chapterChoice;
    if (finalTitle.length < 2) {
      setFeedback({ type: 'error', text: 'กรุณาระบุชื่อหัวข้อบทให้ครบถ้วน' });
      return;
    }

    if (pdfFile.size > 50 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'รองรับเฉพาะไฟล์ PDF ขนาดไม่เกิน 50 MB เท่านั้น' });
      return;
    }

    const formData = new FormData();
    formData.append('project_id', submitModalProject.project_id);
    formData.append('chapter_title', finalTitle);
    formData.append('student_note', studentNote);
    formData.append('file', pdfFile);

    setIsUploading(true);
    setUploadProgress(0);
    setFeedback(null);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/reviews/submissions');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      setIsUploading(false);
      try {
        const res = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          setFeedback({ type: 'success', text: res.message });
          setSubmitModalProject(null);
          router.refresh();
        } else {
          setFeedback({ type: 'error', text: res.error || 'ส่งเอกสารรายบทไม่สำเร็จ' });
        }
      } catch {
        setFeedback({ type: 'error', text: 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์' });
      }
    };

    xhr.onerror = () => {
      setIsUploading(false);
      setFeedback({ type: 'error', text: 'การเชื่อมต่อขัดข้องระหว่างอัปโหลดไฟล์ PDF' });
    };

    xhr.send(formData);
  };

  // สร้างโครงงาน DRAFT ใหม่สำหรับส่งตรวจรายบท
  const handleCreateDraftProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingProject(true);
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

      setFeedback({ type: 'success', text: data.message });
      setCreateModalOpen(false);
      setTitleTh('');
      setTitleEn('');
      setAbstractText('');
      setKeywordsText('');
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsCreatingProject(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ส่วนหัว */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isAdvisor
              ? 'รายการตรวจและประเมินเอกสารรายบท (UC-10 / UC-11 / UC-12)'
              : 'ระบบส่งตรวจเอกสารรายบทและติดตามผล (UC-09 / UC-12)'}
          </h1>
          <p className="text-xs text-slate-500">
            {isAdvisor
              ? 'เปิดตรวจเอกสาร PDF ของนักศึกษาในที่ปรึกษา ขีดเขียนข้อเสนอแนะ และอนุมัติผ่านรายบท'
              : 'ส่งไฟล์ PDF รายบทให้อาจารย์ตรวจ (ส่งหลายบทควบคู่กันได้ไม่บล็อกกัน) พร้อมดูประวัติรอยขีดเขียนทุกเวอร์ชัน'}
          </p>
        </div>

        {!isAdvisor && (
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <FolderPlus className="h-4 w-4" />
            <span>สร้างโครงงานสำหรับส่งตรวจ</span>
          </button>
        )}
      </div>

      {/* การ์ดสรุปสถานะเอกสารรายบท (UC-12) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
          <div className="flex items-center justify-between text-rose-700">
            <span className="text-xs font-bold">บทที่ต้องแก้ไขส่งใหม่</span>
            <AlertTriangle className="h-4 w-4" />
          </div>
          <p className="mt-1 text-2xl font-bold text-rose-800">{countRevision} บท</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center justify-between text-amber-800">
            <span className="text-xs font-bold">รออาจารย์ที่ปรึกษาตรวจ</span>
            <Clock className="h-4 w-4" />
          </div>
          <p className="mt-1 text-2xl font-bold text-amber-900">{countPending} บท</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex items-center justify-between text-emerald-700">
            <span className="text-xs font-bold">ได้รับการอนุมัติผ่านแล้ว</span>
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <p className="mt-1 text-2xl font-bold text-emerald-800">{countApproved} บท</p>
        </div>
      </div>

      {/* ตัวกรองสถานะ */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'ALL', label: 'ทั้งหมด' },
          { key: 'PENDING', label: 'รออาจารย์ตรวจ' },
          { key: 'REVISION_REQUIRED', label: 'ให้แก้ไขส่งใหม่' },
          { key: 'APPROVED', label: 'อนุมัติผ่านแล้ว' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() =>
              setStatusFilter(
                tab.key as 'ALL' | 'PENDING' | 'REVISION_REQUIRED' | 'APPROVED'
              )
            }
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
              statusFilter === tab.key
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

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

      {/* รายการโครงงานและประวัติการส่งตรวจรายบท */}
      {projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-700">
            {isAdvisor
              ? 'ยังไม่มีโครงงานของนักศึกษาในที่ปรึกษาในระบบ'
              : 'ยังไม่มีรายการโครงงานในระบบส่งตรวจรายบท'}
          </p>
          {!isAdvisor && (
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
            >
              สร้างโครงงานสำหรับส่งตรวจรายบท
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {projects.map((proj) => {
            // จัดกลุ่มเอกสารตามชื่อหัวข้อบท (chapter_title)
            const chapterMap = new Map<string, ReviewSubmissionItem[]>();
            for (const sub of proj.submissions) {
              if (statusFilter !== 'ALL' && sub.status !== statusFilter) continue;
              const arr = chapterMap.get(sub.chapter_title) ?? [];
              arr.push(sub);
              chapterMap.set(sub.chapter_title, arr);
            }
            const chapterGroups = Array.from(chapterMap.entries());

            return (
              <section
                key={proj.project_id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className="font-mono text-slate-500">{proj.project_id}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                        ปี {proj.year_label}
                      </span>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                        {proj.category_name}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                        {proj.program_name}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{proj.title_th}</h2>
                    <p className="text-xs text-slate-500">
                      ผู้จัดทำ: {proj.members.map((m) => m.member_name).join(', ')} •
                      อาจารย์ที่ปรึกษา: {proj.advisor_name}
                    </p>
                  </div>

                  {!isAdvisor && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openSubmitChapterModal(proj)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <FileUp className="h-3.5 w-3.5" />
                        <span>ส่งเอกสารรายบท (UC-09)</span>
                      </button>

                      {proj.status === 'DRAFT' && (
                        <Link
                          href="/projects/submit"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                        >
                          <UploadCloud className="h-3.5 w-3.5" />
                          <span>ส่งขึ้นคลังโครงงาน (UC-04/06)</span>
                        </Link>
                      )}
                    </div>
                  )}
                </div>

                {/* รายการแต่ละหัวข้อบท + ประวัติทุกเวอร์ชัน */}
                {chapterGroups.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    {statusFilter === 'ALL'
                      ? 'ยังไม่มีประวัติการส่งตรวจเอกสารรายบทในโครงงานนี้'
                      : 'ไม่มีรายการเอกสารที่ตรงกับตัวกรองสถานะที่เลือก'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {chapterGroups.map(([chapterTitle, versions]) => {
                      const sorted = [...versions].sort(
                        (a, b) => b.version_number - a.version_number
                      );
                      const latest = sorted[0];

                      return (
                        <div
                          key={chapterTitle}
                          className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-bold text-slate-900">
                                {chapterTitle}
                              </h3>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  STATUS_BADGE[latest.status].className
                                }`}
                              >
                                ล่าสุด v{latest.version_number}:{' '}
                                {STATUS_BADGE[latest.status].label}
                              </span>
                            </div>

                            {!isAdvisor && latest.status === 'REVISION_REQUIRED' && (
                              <button
                                type="button"
                                onClick={() => openSubmitChapterModal(proj, chapterTitle)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                              >
                                <FileUp className="h-3.5 w-3.5" />
                                <span>ส่งฉบับแก้ไข (v{latest.version_number + 1})</span>
                              </button>
                            )}
                          </div>

                          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-slate-50 font-bold text-slate-600">
                                <tr>
                                  <th className="px-3 py-2">เวอร์ชัน</th>
                                  <th className="px-3 py-2">ไฟล์และบันทึกจากนักศึกษา</th>
                                  <th className="px-3 py-2">ข้อเสนอแนะอาจารย์</th>
                                  <th className="px-3 py-2">สถานะ</th>
                                  <th className="px-3 py-2 text-right">เปิดเอกสาร PDF</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {sorted.map((sub) => (
                                  <tr key={sub.submission_id}>
                                    <td className="px-3 py-2.5 font-mono font-bold text-slate-800">
                                      v{sub.version_number}
                                      <p className="font-sans text-[10px] font-normal text-slate-400">
                                        {new Date(sub.submitted_at).toLocaleString('th-TH')}
                                      </p>
                                    </td>
                                    <td className="px-3 py-2.5">
                                      <p className="font-medium text-slate-800">
                                        {sub.file_name}
                                      </p>
                                      {sub.student_note && (
                                        <p className="mt-0.5 text-slate-500">
                                          หมายเหตุ นศ.: {sub.student_note}
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-3 py-2.5 text-slate-700">
                                      {sub.advisor_comment || '—'}
                                      {sub.annotated_page_count > 0 && (
                                        <p className="mt-0.5 font-semibold text-indigo-700">
                                          มีรอยขีดเขียนบน PDF {sub.annotated_page_count} หน้า
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-3 py-2.5">
                                      <span
                                        className={`rounded-full px-2 py-0.5 font-semibold ${
                                          STATUS_BADGE[sub.status].className
                                        }`}
                                      >
                                        {STATUS_BADGE[sub.status].label}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2.5 text-right">
                                      <Link
                                        href={`/reviews/${sub.submission_id}`}
                                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold ${
                                          isAdvisor
                                            ? 'bg-slate-900 text-white hover:bg-slate-800'
                                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                        }`}
                                      >
                                        {isAdvisor ? (
                                          <>
                                            <FilePenLine className="h-3.5 w-3.5" />
                                            <span>ตรวจ / ขีดเขียน PDF</span>
                                          </>
                                        ) : (
                                          <>
                                            <Eye className="h-3.5 w-3.5" />
                                            <span>ดูรอยขีดเขียน</span>
                                          </>
                                        )}
                                      </Link>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* โมดอลส่งเอกสารรายบท (UC-09) */}
      {submitModalProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmitChapter}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  ส่งเอกสารรายบทเพื่อขอรับการตรวจ (UC-09)
                </h2>
                <p className="truncate text-xs text-slate-500">
                  {submitModalProject.title_th}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubmitModalProject(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                เลือกหัวข้อบท (หรือกำหนดชื่อหัวข้อเอง) *
              </label>
              <select
                value={chapterChoice}
                onChange={(e) => setChapterChoice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {STANDARD_CHAPTERS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
                <option value="__CUSTOM__">✏️ กำหนดชื่อหัวข้อเอง...</option>
              </select>
            </div>

            {chapterChoice === '__CUSTOM__' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  พิมพ์ชื่อหัวข้อบทที่ต้องการส่ง *
                </label>
                <input
                  type="text"
                  value={customChapterTitle}
                  onChange={(e) => setCustomChapterTitle(e.target.value)}
                  required
                  maxLength={150}
                  placeholder="เช่น ภาคผนวก คู่มือการติดตั้งระบบ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                แนบไฟล์เอกสาร PDF (ขนาดไม่เกิน 50 MB) *
              </label>
              <input
                type="file"
                accept=".pdf,application/pdf"
                required
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ข้อความถึงอาจารย์ที่ปรึกษา (ไม่บังคับ)
              </label>
              <textarea
                value={studentNote}
                onChange={(e) => setStudentNote(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder="เช่น ส่งบทที่ 2 ฉบับร่างแรก หรือแก้ไขตามรอยขีดเขียนรอบก่อนเรียบร้อยแล้วครับ..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {isUploading && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>กำลังอัปโหลดไฟล์ PDF...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-slate-900 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubmitModalProject(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isUploading || !pdfFile}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isUploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>ส่งตรวจเอกสารรายบท</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* โมดอลสร้างโครงงานใหม่สำหรับส่งตรวจ (DRAFT — เฉพาะ Student) */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreateDraftProject}
            className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                สร้างโครงงานสำหรับส่งตรวจเอกสารรายบท (DRAFT)
              </h2>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  ชื่อโครงงาน (ภาษาไทย) *
                </label>
                <input
                  type="text"
                  value={titleTh}
                  onChange={(e) => setTitleTh(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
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
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  อาจารย์ที่ปรึกษาหลัก *
                </label>
                <select
                  value={advisorId}
                  onChange={(e) => setAdvisorId(e.target.value)}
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

            {/* สมาชิก 1-5 คน */}
            <div className="space-y-2 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">
                  สมาชิกผู้จัดทำ ({members.length} / 5 คน) *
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  เพิ่มสมาชิก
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
                    className="col-span-4 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="">-- เลือกบัญชี นศ. --</option>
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
                    className="col-span-4 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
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
                    className="col-span-3 rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={members.length <= 1}
                    onClick={() =>
                      setMembers((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 flex items-center justify-center rounded-lg border border-rose-200 text-rose-600 disabled:opacity-35"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                คำสำคัญ (คั่นด้วยเครื่องหมายจุลภาค เช่น Next.js, MySQL, AI)
              </label>
              <input
                type="text"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder="Next.js, PDF.js, IoT"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isCreatingProject}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isCreatingProject && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>สร้างโครงงานสำหรับส่งตรวจ</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
