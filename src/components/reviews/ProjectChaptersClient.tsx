'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FilePenLine,
  FileUp,
  History,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatCpeProjectCode } from '@/lib/project-code';

export interface ChapterSubView {
  submission_id: string;
  chapter_title: string;
  version_number: number;
  file_name: string;
  student_note: string | null;
  status: 'PENDING' | 'REVISION_REQUIRED' | 'APPROVED';
  advisor_comment: string | null;
  submitted_at: string;
  annotated_page_count: number;
}

interface ProjectChaptersClientProps {
  role: 'STUDENT' | 'ADVISOR';
  project: {
    project_id: string;
    title_th: string;
    status: 'DRAFT' | 'PENDING' | 'REVISION_REQUIRED' | 'PUBLISHED';
    advisor_name: string;
    year_label: string;
    category_name: string;
    program_name: string;
    members: string[];
  };
  submissions: ChapterSubView[];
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

const STATUS_STYLE: Record<
  ChapterSubView['status'],
  { label: string; className: string }
> = {
  PENDING: { label: 'รออาจารย์ตรวจ', className: 'bg-amber-50 text-amber-700' },
  REVISION_REQUIRED: { label: 'ต้องแก้ไข', className: 'bg-rose-50 text-rose-700' },
  APPROVED: { label: 'ผ่านแล้ว', className: 'bg-emerald-50 text-emerald-700' },
};

export default function ProjectChaptersClient({
  role,
  project,
  submissions,
}: ProjectChaptersClientProps) {
  const router = useRouter();
  const isAdvisor = role === 'ADVISOR';

  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [chapterChoice, setChapterChoice] = useState<string>(STANDARD_CHAPTERS[1]);
  const [customChapterTitle, setCustomChapterTitle] = useState('');
  const [studentNote, setStudentNote] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // จัดกลุ่มตามชื่อบท โดยโชว์เฉพาะเวอร์ชันล่าสุดด้านนอก และพับเวอร์ชันเก่าไว้ด้านใน
  const chapterMap = new Map<string, ChapterSubView[]>();
  for (const s of submissions) {
    const arr = chapterMap.get(s.chapter_title) ?? [];
    arr.push(s);
    chapterMap.set(s.chapter_title, arr);
  }
  const chapterGroups = Array.from(chapterMap.entries()).map(([title, list]) => {
    const sorted = [...list].sort((a, b) => b.version_number - a.version_number);
    return {
      title,
      latest: sorted[0],
      older: sorted.slice(1),
    };
  });

  const cpeCode = formatCpeProjectCode({
    yearLabel: project.year_label,
    programName: project.program_name,
  });

  const openSubmitModal = (presetTitle?: string) => {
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
    setSubmitModalOpen(true);
  };

  const handleSubmitChapter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFile) return;

    const finalTitle =
      chapterChoice === '__CUSTOM__' ? customChapterTitle.trim() : chapterChoice;
    if (finalTitle.length < 2) {
      setFeedback({ type: 'error', text: 'กรุณาระบุชื่อหัวข้อบทให้ครบถ้วน' });
      return;
    }

    const formData = new FormData();
    formData.append('project_id', project.project_id);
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
          setSubmitModalOpen(false);
          router.refresh();
        } else {
          setFeedback({ type: 'error', text: res.error || 'ส่งเอกสารไม่สำเร็จ' });
        }
      } catch {
        setFeedback({ type: 'error', text: 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์' });
      }
    };
    xhr.onerror = () => {
      setIsUploading(false);
      setFeedback({ type: 'error', text: 'การเชื่อมต่อขัดข้องระหว่างอัปโหลด' });
    };
    xhr.send(formData);
  };

  return (
    <div>
      {/* แถบหัวเฉพาะโครงงานนี้ */}
      <section className="ui-hero-band">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <Link
            href="/reviews"
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1e3a8a]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>กลับหน้ารายการโครงงานทั้งหมด</span>
          </Link>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono font-bold text-[#1e3a8a]">{cpeCode}</span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-600">{project.category_name}</span>
              </div>
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {project.title_th}
              </h1>
              <p className="text-xs text-slate-500">
                ผู้จัดทำ: {project.members.join(' • ')} • ที่ปรึกษา: {project.advisor_name}
              </p>
            </div>

            {!isAdvisor && (
              <div className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openSubmitModal()}
                  className="ui-btn-primary"
                >
                  <FileUp className="h-4 w-4" />
                  <span>ส่งเอกสารรายบท</span>
                </button>
                {project.status === 'DRAFT' && (
                  <Link href="/projects/submit" className="ui-btn-secondary">
                    <UploadCloud className="h-4 w-4" />
                    <span>ส่งขึ้นคลัง</span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-7 sm:px-6">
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

        {chapterGroups.length === 0 ? (
          <div className="ui-card py-16 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700">
              ยังไม่มีการส่งเอกสารรายบทในโครงงานนี้
            </p>
            {!isAdvisor && (
              <button
                type="button"
                onClick={() => openSubmitModal()}
                className="ui-btn-primary"
              >
                ส่งเอกสารบทแรก
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {chapterGroups.map(({ title, latest, older }) => {
              const isExpanded = Boolean(expandedHistory[title]);
              return (
                <article key={title} className="ui-card overflow-hidden">
                  {/* แถวหลัก: แสดงเฉพาะเวอร์ชันล่าสุดของบทนี้ สะอาดตา 1 บล็อก */}
                  <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">{title}</h2>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                          v{latest.version_number}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            STATUS_STYLE[latest.status].className
                          }`}
                        >
                          {STATUS_STYLE[latest.status].label}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500">
                        ไฟล์: <span className="font-medium text-slate-700">{latest.file_name}</span> • ส่งเมื่อ{' '}
                        {new Date(latest.submitted_at).toLocaleDateString('th-TH')}
                        {latest.annotated_page_count > 0 && (
                          <span className="ml-2 font-semibold text-[#1e3a8a]">
                            • มีรอยขีดเขียน {latest.annotated_page_count} หน้า
                          </span>
                        )}
                      </p>

                      {latest.advisor_comment && (
                        <p className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
                          <strong className="text-slate-800">ข้อเสนอแนะ:</strong>{' '}
                          {latest.advisor_comment}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {!isAdvisor && latest.status === 'REVISION_REQUIRED' && (
                        <button
                          type="button"
                          onClick={() => openSubmitModal(title)}
                          className="ui-btn-danger h-9 px-3.5 text-xs"
                        >
                          <FileUp className="h-3.5 w-3.5" />
                          <span>ส่งแก้ v{latest.version_number + 1}</span>
                        </button>
                      )}

                      <Link
                        href={`/reviews/${latest.submission_id}`}
                        className={
                          isAdvisor
                            ? 'ui-btn-primary h-9 px-4 text-xs'
                            : 'ui-btn-secondary h-9 px-4 text-xs'
                        }
                      >
                        {isAdvisor ? (
                          <>
                            <FilePenLine className="h-3.5 w-3.5" />
                            <span>ตรวจ PDF</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>ดูรอยขีดเขียน</span>
                          </>
                        )}
                      </Link>
                    </div>
                  </div>

                  {/* แถบพับเก็บเวอร์ชันเก่า (ไม่โผล่รกหน้าจอจนกว่าจะกดเปิด) */}
                  {older.length > 0 && (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistory((prev) => ({
                            ...prev,
                            [title]: !prev[title],
                          }))
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#1e3a8a]"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>ประวัติเวอร์ชันก่อนหน้า ({older.length})</span>
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {isExpanded && (
                        <div className="mt-2.5 divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 bg-white">
                          {older.map((old) => (
                            <div
                              key={old.submission_id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-bold text-slate-700">
                                    v{old.version_number}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                      STATUS_STYLE[old.status].className
                                    }`}
                                  >
                                    {STATUS_STYLE[old.status].label}
                                  </span>
                                  <span className="text-slate-400">
                                    {new Date(old.submitted_at).toLocaleDateString('th-TH')}
                                  </span>
                                </div>
                                {old.advisor_comment && (
                                  <p className="text-slate-500">{old.advisor_comment}</p>
                                )}
                              </div>

                              <Link
                                href={`/reviews/${old.submission_id}`}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-600 hover:border-indigo-300 hover:text-[#1e3a8a]"
                              >
                                เปิดดู v{old.version_number}
                              </Link>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* โมดอลส่งเอกสารรายบท */}
      {submitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setSubmitModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitChapter}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">ส่งเอกสารรายบท</h2>
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                หัวข้อบท *
              </label>
              <select
                value={chapterChoice}
                onChange={(e) => setChapterChoice(e.target.value)}
                className="ui-input"
              >
                {STANDARD_CHAPTERS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
                <option value="__CUSTOM__">กำหนดชื่อหัวข้อเอง...</option>
              </select>
            </div>

            {chapterChoice === '__CUSTOM__' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  พิมพ์ชื่อหัวข้อบท *
                </label>
                <input
                  type="text"
                  value={customChapterTitle}
                  onChange={(e) => setCustomChapterTitle(e.target.value)}
                  required
                  maxLength={150}
                  className="ui-input"
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                ไฟล์ PDF (ไม่เกิน 50 MB) *
              </label>
              <input
                type="file"
                accept=".pdf,application/pdf"
                required
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                ข้อความถึงอาจารย์ที่ปรึกษา (ไม่บังคับ)
              </label>
              <textarea
                value={studentNote}
                onChange={(e) => setStudentNote(e.target.value)}
                rows={2}
                maxLength={500}
                className="ui-textarea"
              />
            </div>

            {isUploading && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>กำลังอัปโหลด...</span>
                  <span className="font-mono">{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-[#1e3a8a] transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubmitModalOpen(false)}
                className="ui-btn-secondary"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isUploading || !pdfFile}
                className="ui-btn-primary"
              >
                {isUploading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>ส่งตรวจ</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
