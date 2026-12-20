'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileUp,
  History,
  Loader2,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatCpeProjectCode } from '@/lib/project-code';
import SimplePdfPreview from '@/components/projects/SimplePdfPreview';

export interface MyProjectFileItem {
  file_id: string;
  file_type: 'REPORT' | 'POSTER' | 'PRESENTATION';
  file_name: string;
  file_size: number;
  version_number: number;
  change_note: string | null;
  approval_status: 'PENDING' | 'APPROVED' | 'REVISION_REQUIRED';
  reject_reason: string | null;
  is_latest: boolean;
  uploaded_at: string;
}

export interface MyProjectItem {
  project_id: string;
  title_th: string;
  title_en: string;
  abstract: string;
  status: 'DRAFT' | 'PENDING' | 'REVISION_REQUIRED' | 'PUBLISHED';
  reject_reason: string | null;
  advisor_name: string;
  category_name: string;
  year_label: string;
  program_name: string;
  files: MyProjectFileItem[];
}

interface MyProjectsClientProps {
  initialProjects: MyProjectItem[];
}

const PROJECT_STATUS_BADGE: Record<
  MyProjectItem['status'],
  { label: string; className: string }
> = {
  DRAFT: { label: 'ร่าง (ระบบตรวจรายบท)', className: 'bg-slate-100 text-slate-700' },
  PENDING: { label: 'รออนุมัติขึ้นคลัง', className: 'bg-amber-50 text-amber-700' },
  REVISION_REQUIRED: { label: 'ส่งกลับแก้ไข', className: 'bg-rose-50 text-rose-700' },
  PUBLISHED: { label: 'เผยแพร่แล้ว', className: 'bg-emerald-50 text-emerald-700' },
};

const FILE_STATUS_BADGE: Record<
  MyProjectFileItem['approval_status'],
  { label: string; className: string }
> = {
  PENDING: { label: 'รออนุมัติ', className: 'bg-amber-50 text-amber-700' },
  APPROVED: { label: 'อนุมัติแล้ว', className: 'bg-emerald-50 text-emerald-700' },
  REVISION_REQUIRED: { label: 'ส่งกลับแก้ไข', className: 'bg-rose-50 text-rose-700' },
};

export default function MyProjectsClient({ initialProjects }: MyProjectsClientProps) {
  const router = useRouter();

  const [revTarget, setRevTarget] = useState<MyProjectItem | null>(null);
  const [revFile, setRevFile] = useState<File | null>(null);
  const [changeNote, setChangeNote] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const [resubmitTarget, setResubmitTarget] = useState<MyProjectItem | null>(null);
  const [editTitleTh, setEditTitleTh] = useState('');
  const [editTitleEn, setEditTitleEn] = useState('');
  const [editAbstract, setEditAbstract] = useState('');
  const [replaceReport, setReplaceReport] = useState<File | null>(null);
  const [replacePoster, setReplacePoster] = useState<File | null>(null);
  const [replaceSlides, setReplaceSlides] = useState<File | null>(null);

  const [previewFile, setPreviewFile] = useState<MyProjectFileItem | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const openResubmitModal = (p: MyProjectItem) => {
    setResubmitTarget(p);
    setEditTitleTh(p.title_th);
    setEditTitleEn(p.title_en);
    setEditAbstract(p.abstract);
    setReplaceReport(null);
    setReplacePoster(null);
    setReplaceSlides(null);
    setFeedback(null);
  };

  const handleSubmitRevision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!revTarget || !revFile) return;

    setFeedback(null);
    setIsUploading(true);
    setUploadProgress(0);

    const formData = new FormData();
    formData.append('report', revFile);
    formData.append('change_note', changeNote);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/projects/${revTarget.project_id}/revisions`);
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
          setRevTarget(null);
          setRevFile(null);
          setChangeNote('');
          router.refresh();
        } else {
          setFeedback({ type: 'error', text: res.error || 'อัปโหลดไม่สำเร็จ' });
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

  const handleResubmitProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resubmitTarget) return;

    setFeedback(null);
    setIsUploading(true);
    setUploadProgress(0);

    const formData = new FormData();
    formData.append(
      'metadata',
      JSON.stringify({
        title_th: editTitleTh,
        title_en: editTitleEn,
        abstract: editAbstract,
      })
    );
    if (replaceReport) formData.append('report', replaceReport);
    if (replacePoster) formData.append('poster', replacePoster);
    if (replaceSlides) formData.append('presentation', replaceSlides);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/projects/${resubmitTarget.project_id}/resubmit`);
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
          setResubmitTarget(null);
          router.refresh();
        } else {
          setFeedback({ type: 'error', text: res.error || 'ส่งแก้ไขไม่สำเร็จ' });
        }
      } catch {
        setFeedback({ type: 'error', text: 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์' });
      }
    };
    xhr.onerror = () => {
      setIsUploading(false);
      setFeedback({ type: 'error', text: 'การเชื่อมต่อขัดข้องระหว่างส่งข้อมูล' });
    };
    xhr.send(formData);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900">โครงงานของฉัน</h1>
          <p className="text-sm text-slate-500">
            ติดตามสถานะอนุมัติ ส่งแก้ไขงานที่ถูกตีกลับ และอัปเดตเล่มรายงานเวอร์ชันใหม่
          </p>
        </div>
        <Link href="/projects/submit" className="ui-btn-primary">
          <UploadCloud className="h-4 w-4" />
          <span>ส่งโครงงานขึ้นคลัง</span>
        </Link>
      </div>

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

      {initialProjects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-700">ยังไม่มีโครงงานในระบบ</p>
          <Link href="/projects/submit" className="ui-btn-primary">
            ส่งโครงงานฉบับสมบูรณ์ขึ้นคลัง
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {initialProjects.map((p) => {
            const cpeCode = formatCpeProjectCode({
              yearLabel: p.year_label,
              programName: p.program_name,
            });
            const reportFiles = p.files
              .filter((f) => f.file_type === 'REPORT')
              .sort((a, b) => b.version_number - a.version_number);
            const hasPendingRev = reportFiles.some(
              (f) => f.approval_status === 'PENDING'
            );

            return (
              <article key={p.project_id} className="ui-card p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className="font-mono text-blue-600">{cpeCode}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 ${
                          PROJECT_STATUS_BADGE[p.status].className
                        }`}
                      >
                        {PROJECT_STATUS_BADGE[p.status].label}
                      </span>
                      <span className="text-slate-400">
                        {p.category_name} • ที่ปรึกษา {p.advisor_name}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{p.title_th}</h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/projects/${p.project_id}`}
                      className="ui-btn-secondary h-9 px-3.5 text-xs"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>เปิดดูหน้าโครงงาน</span>
                    </Link>

                    {p.status === 'PUBLISHED' && (
                      <button
                        type="button"
                        disabled={hasPendingRev}
                        onClick={() => {
                          setRevTarget(p);
                          setRevFile(null);
                          setChangeNote('');
                          setFeedback(null);
                        }}
                        className="ui-btn-primary h-9 px-3.5 text-xs"
                      >
                        <FileUp className="h-3.5 w-3.5" />
                        <span>
                          {hasPendingRev ? 'ฉบับแก้ไขรออนุมัติ' : 'อัปเดตเล่มรายงาน'}
                        </span>
                      </button>
                    )}

                    {p.status === 'REVISION_REQUIRED' && (
                      <button
                        type="button"
                        onClick={() => openResubmitModal(p)}
                        className="ui-btn-danger h-9 px-3.5 text-xs"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>แก้ไขและส่งใหม่</span>
                      </button>
                    )}
                  </div>
                </div>

                {p.status === 'REVISION_REQUIRED' && p.reject_reason && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                    <strong>เหตุผลที่ต้องแก้ไข:</strong> {p.reject_reason}
                  </div>
                )}

                {reportFiles.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
                      <History className="h-3.5 w-3.5" />
                      ประวัติเล่มรายงาน ({reportFiles.length} เวอร์ชัน)
                    </p>
                    <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
                          <tr>
                            <th className="px-4 py-3">เวอร์ชัน</th>
                            <th className="px-4 py-3">ชื่อไฟล์</th>
                            <th className="px-4 py-3">หมายเหตุการแก้ไข</th>
                            <th className="px-4 py-3">สถานะ</th>
                            <th className="px-4 py-3 text-right">ตัวอย่าง</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {reportFiles.map((f) => (
                            <tr key={f.file_id} className="hover:bg-slate-50/60">
                              <td className="px-4 py-3 font-mono text-xs font-bold text-slate-800">
                                v{f.version_number}
                                {f.is_latest && (
                                  <span className="ml-1.5 rounded-full bg-emerald-50 px-2 py-0.5 font-sans text-[11px] font-semibold text-emerald-700">
                                    ฉบับล่าสุด
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-700">
                                {f.file_name}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-600">
                                {f.change_note || '—'}
                                {f.approval_status === 'REVISION_REQUIRED' &&
                                  f.reject_reason && (
                                    <p className="mt-1 text-rose-700">
                                      ส่งกลับ: {f.reject_reason}
                                    </p>
                                  )}
                              </td>
                              <td className="px-4 py-3">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                    FILE_STATUS_BADGE[f.approval_status].className
                                  }`}
                                >
                                  {FILE_STATUS_BADGE[f.approval_status].label}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(f)}
                                  className="ui-btn-secondary h-8 px-3 text-xs"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>ดูไฟล์</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* โมดอลอัปเดตเล่มรายงานฉบับแก้ไข (UC-07) */}
      {revTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setRevTarget(null)}
        >
          <form
            onSubmit={handleSubmitRevision}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  อัปโหลดเล่มรายงานฉบับแก้ไข
                </h2>
                <p className="truncate text-xs text-slate-500">{revTarget.title_th}</p>
              </div>
              <button
                type="button"
                onClick={() => setRevTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-blue-50/70 p-3 text-xs text-blue-800">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                ระหว่างรออนุมัติ เล่มรายงานเวอร์ชันเดิมจะยังคงแสดงบนหน้าคลังตามปกติ
              </span>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                ไฟล์เล่มรายงาน (.pdf ไม่เกิน 100 MB) *
              </label>
              <input
                type="file"
                accept=".pdf,application/pdf"
                required
                onChange={(e) => setRevFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                หมายเหตุการแก้ไข *
              </label>
              <textarea
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                required
                minLength={3}
                maxLength={500}
                rows={3}
                placeholder="อธิบายจุดที่ปรับปรุงแก้ไข..."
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
                    className="h-full bg-blue-600 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRevTarget(null)}
                className="ui-btn-secondary"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isUploading || !revFile || changeNote.trim().length < 3}
                className="ui-btn-primary"
              >
                {isUploading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>ส่งรออนุมัติ</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* โมดอลแก้ไขและส่งโครงงานที่ถูกตีกลับใหม่ */}
      {resubmitTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setResubmitTarget(null)}
        >
          <form
            onSubmit={handleResubmitProject}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                แก้ไขข้อมูลและส่งตรวจสอบใหม่
              </h2>
              <button
                type="button"
                onClick={() => setResubmitTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {resubmitTarget.reject_reason && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <strong>เหตุผลที่ต้องแก้ไข:</strong> {resubmitTarget.reject_reason}
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                ชื่อโครงงาน (ภาษาไทย) *
              </label>
              <input
                type="text"
                value={editTitleTh}
                onChange={(e) => setEditTitleTh(e.target.value)}
                required
                className="ui-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                ชื่อโครงงาน (ภาษาอังกฤษ) *
              </label>
              <input
                type="text"
                value={editTitleEn}
                onChange={(e) => setEditTitleEn(e.target.value)}
                required
                className="ui-input"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                บทคัดย่อ *
              </label>
              <textarea
                value={editAbstract}
                onChange={(e) => setEditAbstract(e.target.value)}
                required
                rows={3}
                className="ui-textarea"
              />
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-600">
                เปลี่ยนไฟล์เฉพาะรายการที่ต้องแก้ไข (เว้นว่างหากใช้ไฟล์เดิม)
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <label className="rounded-xl border border-slate-200 p-2.5 text-xs">
                  <span className="block font-semibold text-slate-700">เล่มรายงาน (.pdf)</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => setReplaceReport(e.target.files?.[0] ?? null)}
                    className="mt-1.5 w-full text-[11px]"
                  />
                </label>
                <label className="rounded-xl border border-slate-200 p-2.5 text-xs">
                  <span className="block font-semibold text-slate-700">โปสเตอร์</span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    onChange={(e) => setReplacePoster(e.target.files?.[0] ?? null)}
                    className="mt-1.5 w-full text-[11px]"
                  />
                </label>
                <label className="rounded-xl border border-slate-200 p-2.5 text-xs">
                  <span className="block font-semibold text-slate-700">สไลด์ (.pdf)</span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => setReplaceSlides(e.target.files?.[0] ?? null)}
                    className="mt-1.5 w-full text-[11px]"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResubmitTarget(null)}
                className="ui-btn-secondary"
              >
                ยกเลิก
              </button>
              <button type="submit" disabled={isUploading} className="ui-btn-primary">
                {isUploading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>ส่งตรวจสอบใหม่</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {previewFile && (
        <SimplePdfPreview
          fileUrl={`/api/projects/files/${previewFile.file_id}?mode=preview`}
          fileName={previewFile.file_name}
          isImage={/\.(png|jpe?g)$/i.test(previewFile.file_name)}
          isGuest={false}
          onClose={() => setPreviewFile(null)}
        />
      )}
    </div>
  );
}
