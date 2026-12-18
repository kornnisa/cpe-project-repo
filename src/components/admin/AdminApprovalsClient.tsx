'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileCheck2,
  FolderClock,
  History,
  Loader2,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import type { AdvisorApprovalCheck } from '@/lib/review-check';
import SimplePdfPreview from '@/components/projects/SimplePdfPreview';

export interface PendingProjectQueueItem {
  project_id: string;
  title_th: string;
  title_en: string;
  abstract: string;
  advisor_name: string;
  category_name: string;
  year_label: string;
  program_name: string;
  members: Array<{
    member_id: string;
    member_name: string;
    student_code: string | null;
  }>;
  keywords: string[];
  files: Array<{
    file_id: string;
    file_type: 'REPORT' | 'POSTER' | 'PRESENTATION';
    file_name: string;
    file_size: number;
    version_number: number;
    uploaded_at: string;
  }>;
  advisorCheck: AdvisorApprovalCheck;
}

export interface PendingRevisionQueueItem {
  file_id: string;
  project_id: string;
  project_title_th: string;
  advisor_name: string;
  year_label: string;
  file_name: string;
  file_size: number;
  version_number: number;
  change_note: string;
  uploader_name: string;
  uploaded_at: string;
  currentLiveFile: {
    file_id: string;
    file_name: string;
    version_number: number;
  } | null;
}

interface AdminApprovalsClientProps {
  initialProjects: PendingProjectQueueItem[];
  initialRevisions: PendingRevisionQueueItem[];
}

const FILE_TYPE_THAI: Record<'REPORT' | 'POSTER' | 'PRESENTATION', string> = {
  REPORT: 'เล่มรายงาน',
  POSTER: 'โปสเตอร์',
  PRESENTATION: 'ไฟล์นำเสนอ',
};

export default function AdminApprovalsClient({
  initialProjects,
  initialRevisions,
}: AdminApprovalsClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'projects' | 'revisions'>('projects');
  const [projects, setProjects] = useState(initialProjects);
  const [revisions, setRevisions] = useState(initialRevisions);

  const [isBusy, setIsBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // โมดอลระบุเหตุผลส่งกลับแก้ไข (บังคับระบุตาม UC-08 Exceptional Flow 3)
  const [rejectModal, setRejectModal] = useState<{
    targetType: 'PROJECT' | 'REPORT_REVISION';
    targetId: string;
    title: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // ตัวเปิดดูตัวอย่างไฟล์
  const [previewTarget, setPreviewTarget] = useState<{
    fileId: string;
    fileName: string;
  } | null>(null);

  const reloadQueue = async () => {
    const res = await fetch('/api/admin/approvals', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    setProjects(data.pendingProjects ?? []);
    setRevisions(data.pendingRevisions ?? []);
    router.refresh();
  };

  const handleApprove = async (
    targetType: 'PROJECT' | 'REPORT_REVISION',
    targetId: string
  ) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType, targetId, decision: 'APPROVE' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'อนุมัติไม่สำเร็จ');

      setFeedback({ type: 'success', text: data.message });
      await reloadQueue();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModal) return;

    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/approvals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: rejectModal.targetType,
          targetId: rejectModal.targetId,
          decision: 'REJECT',
          rejectReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ส่งกลับแก้ไขไม่สำเร็จ');

      setFeedback({ type: 'success', text: data.message });
      setRejectModal(null);
      setRejectReason('');
      await reloadQueue();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          ตรวจสอบและอนุมัติโครงงานขึ้นคลัง (UC-08 — Admin Only)
        </h1>
        <p className="text-xs text-slate-500">
          ตรวจสอบความถูกต้องของข้อมูลและไฟล์ 3 ประเภท พร้อมระบบตรวจสอบการผ่านอาจารย์ที่ปรึกษาอัตโนมัติ
        </p>
      </div>

      {/* แท็บเลือกคิว 2 ประเภท */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('projects')}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold ${
            activeTab === 'projects'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <FolderClock className="h-4 w-4" />
          <span>คำขอเผยแพร่โครงงานใหม่</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              activeTab === 'projects'
                ? 'bg-white/20 text-white'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {projects.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('revisions')}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold ${
            activeTab === 'revisions'
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <History className="h-4 w-4" />
          <span>คำขออัปเดตแก้ไขเล่มรายงาน</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              activeTab === 'revisions'
                ? 'bg-white/20 text-white'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {revisions.length}
          </span>
        </button>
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

      {/* แท็บที่ 1: รายการโครงงานใหม่รออนุมัติ (UC-04 -> UC-08) */}
      {activeTab === 'projects' && (
        <div className="space-y-4">
          {projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              ไม่มีโครงงานใหม่ที่รอตรวจสอบและอนุมัติในขณะนี้
            </div>
          ) : (
            projects.map((p) => (
              <article
                key={p.project_id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className="font-mono text-slate-500">{p.project_id}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                        ปี {p.year_label}
                      </span>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-indigo-700">
                        {p.category_name}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                        {p.program_name}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{p.title_th}</h2>
                    <p className="text-xs text-slate-500">{p.title_en}</p>
                  </div>
                </div>

                {/* แถบผลตรวจสอบการผ่านอาจารย์ที่ปรึกษาอัตโนมัติ (BR-06 & AD-02 D5) */}
                <div
                  className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium ${
                    !p.advisorCheck.hasChapterReview
                      ? 'border-sky-200 bg-sky-50 text-sky-900'
                      : p.advisorCheck.canApprove
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-rose-200 bg-rose-50 text-rose-900'
                  }`}
                >
                  {p.advisorCheck.canApprove ? (
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <div className="space-y-1">
                    <p className="font-bold">
                      ผลการตรวจสอบสถานะอาจารย์ที่ปรึกษาอัตโนมัติ:{' '}
                      {p.advisorCheck.summaryText}
                    </p>
                    {!p.advisorCheck.canApprove && (
                      <p>
                        บทที่ยังค้างอยู่:{' '}
                        {p.advisorCheck.blockingChapters
                          .map((b) => `${b.chapter_title} v${b.version_number} (${b.status})`)
                          .join(', ')}{' '}
                        — <strong>ระบบระงับปุ่มอนุมัติชั่วคราว (สามารถกดส่งกลับแจ้งนักศึกษาได้เท่านั้น)</strong>
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 text-xs text-slate-700 sm:grid-cols-2">
                  <div>
                    <p className="font-bold text-slate-900">คณะผู้จัดทำ:</p>
                    <p>
                      {p.members
                        .map(
                          (m) =>
                            `${m.member_name}${m.student_code ? ` (${m.student_code})` : ''}`
                        )
                        .join(', ')}
                    </p>
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">อาจารย์ที่ปรึกษาหลัก:</p>
                    <p>{p.advisor_name}</p>
                  </div>
                </div>

                <p className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                  <strong className="text-slate-800">บทคัดย่อ:</strong> {p.abstract}
                </p>

                {/* ปุ่ม Preview ไฟล์ทั้ง 3 ประเภท */}
                <div className="flex flex-wrap gap-2">
                  {p.files.map((f) => (
                    <button
                      key={f.file_id}
                      type="button"
                      onClick={() =>
                        setPreviewTarget({ fileId: f.file_id, fileName: f.file_name })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5 text-indigo-600" />
                      <span>
                        ดูตัวอย่าง {FILE_TYPE_THAI[f.file_type]} ({f.file_name})
                      </span>
                    </button>
                  ))}
                </div>

                {/* ปุ่มตัดสินใจอนุมัติ / ส่งกลับแก้ไข */}
                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setRejectModal({
                        targetType: 'PROJECT',
                        targetId: p.project_id,
                        title: p.title_th,
                      });
                      setRejectReason('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>ส่งกลับแก้ไข</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy || !p.advisorCheck.canApprove}
                    onClick={() => handleApprove('PROJECT', p.project_id)}
                    title={
                      !p.advisorCheck.canApprove
                        ? 'ยังไม่ผ่านการตรวจรายบทจากอาจารย์ที่ปรึกษาครบทุกบท'
                        : 'อนุมัติเผยแพร่โครงงานขึ้นคลังสาธารณะ'
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <FileCheck2 className="h-4 w-4" />
                    )}
                    <span>อนุมัติเผยแพร่ (Approve)</span>
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* แท็บที่ 2: คำขออัปเดตแก้ไขเล่มรายงาน (UC-07 -> UC-08) */}
      {activeTab === 'revisions' && (
        <div className="space-y-4">
          {revisions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              ไม่มีคำขออัปเดตแก้ไขเล่มรายงานที่รอตรวจสอบในขณะนี้
            </div>
          ) : (
            revisions.map((r) => (
              <article
                key={r.file_id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-bold text-indigo-700">
                      คำขอเล่มรายงานเวอร์ชัน v{r.version_number}
                    </span>
                    <h2 className="mt-1 text-base font-bold text-slate-900">
                      {r.project_title_th}
                    </h2>
                    <p className="text-xs text-slate-500">
                      ส่งโดย: {r.uploader_name} • ปีการศึกษา {r.year_label} • ที่ปรึกษา:{' '}
                      {r.advisor_name}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                  <strong>หมายเหตุการแก้ไข (Change Note):</strong> {r.change_note}
                </div>

                {/* ปุ่ม Preview เปรียบเทียบฉบับใหม่กับฉบับเดิมที่เผยแพร่อยู่ */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewTarget({ fileId: r.file_id, fileName: r.file_name })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>ดูตัวอย่างฉบับใหม่ v{r.version_number} ({r.file_name})</span>
                  </button>

                  {r.currentLiveFile && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewTarget({
                          fileId: r.currentLiveFile!.file_id,
                          fileName: r.currentLiveFile!.file_name,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>
                        เทียบฉบับเดิมที่เผยแพร่อยู่ v{r.currentLiveFile.version_number}
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setRejectModal({
                        targetType: 'REPORT_REVISION',
                        targetId: r.file_id,
                        title: `${r.project_title_th} (v${r.version_number})`,
                      });
                      setRejectReason('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>ส่งกลับแก้ไข</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleApprove('REPORT_REVISION', r.file_id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <FileCheck2 className="h-4 w-4" />
                    )}
                    <span>อนุมัติเป็นฉบับล่าสุด (Approve)</span>
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* โมดอลระบุเหตุผลส่งกลับแก้ไข (บังคับกรอกตาม UC-08 Exceptional Flow 3) */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleConfirmReject}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  ระบุเหตุผลการส่งกลับแก้ไข
                </h2>
                <p className="truncate text-xs text-slate-500">{rejectModal.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                เหตุผลหรือจุดที่นักศึกษาต้องปรับปรุง *
              </label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                required
                minLength={3}
                maxLength={500}
                rows={4}
                placeholder="ระบุจุดที่ต้องแก้ไขให้นักศึกษาทราบอย่างชัดเจน..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isBusy || rejectReason.trim().length < 3}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>ยืนยันส่งกลับแก้ไข</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {previewTarget && (
        <SimplePdfPreview
          fileUrl={`/api/projects/files/${previewTarget.fileId}?mode=preview`}
          fileName={previewTarget.fileName}
          isImage={/\.(png|jpe?g)$/i.test(previewTarget.fileName)}
          isGuest={false}
          onClose={() => setPreviewTarget(null)}
        />
      )}
    </div>
  );
}
