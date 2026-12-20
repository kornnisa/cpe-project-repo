'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  FileImage,
  FileText,
  History,
  Loader2,
  Lock,
  Presentation,
  Tag,
  User,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface ProjectFileView {
  file_id: string;
  file_type: 'REPORT' | 'POSTER' | 'PRESENTATION';
  file_name: string;
  file_size: number;
  version_number: number;
  change_note: string | null;
  approval_status: 'PENDING' | 'APPROVED' | 'REVISION_REQUIRED';
  is_latest: boolean;
  uploaded_at: string;
}

interface ProjectDetailWorkspaceProps {
  projectId: string;
  yearLabel: string;
  programName: string;
  categoryName: string;
  advisorName: string;
  members: Array<{ member_id: string; member_name: string; student_code: string | null }>;
  keywords: string[];
  abstractText: string;
  isLoggedIn: boolean;
  files: ProjectFileView[];
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export default function ProjectDetailWorkspace({
  projectId,
  yearLabel,
  programName,
  categoryName,
  advisorName,
  members,
  keywords,
  abstractText,
  isLoggedIn,
  files,
}: ProjectDetailWorkspaceProps) {
  const reportVersions = files
    .filter((f) => f.file_type === 'REPORT')
    .sort((a, b) => b.version_number - a.version_number);

  const latestReport = reportVersions.find((f) => f.is_latest) ?? reportVersions[0] ?? null;
  const latestPoster = files.find((f) => f.file_type === 'POSTER') ?? null;
  const latestPresentation = files.find((f) => f.file_type === 'PRESENTATION') ?? null;

  const [activeFile, setActiveFile] = useState<ProjectFileView | null>(
    latestReport ?? latestPoster ?? latestPresentation
  );
  const [rightTab, setRightTab] = useState<'abstract' | 'history'>('abstract');

  // สถานะ PDF.js แบบฝังในหน้าเดียว (Inline Reader)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);

  const isImageFile = activeFile
    ? /\.(png|jpe?g)$/i.test(activeFile.file_name)
    : false;
  const activeUrl = activeFile
    ? `/api/projects/files/${activeFile.file_id}?mode=preview`
    : '';

  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    async function loadPdf() {
      if (!activeFile || isImageFile) {
        setPdfDoc(null);
        setTotalPages(0);
        setViewerError(null);
        return;
      }

      setIsLoadingDoc(true);
      setViewerError(null);
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const task = pdfjsLib.getDocument({ url: activeUrl, withCredentials: true });
        loadedDoc = await task.promise;
        if (cancelled) {
          void loadedDoc.cleanup();
          return;
        }
        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        setCurrentPage(1);
      } catch {
        if (!cancelled) {
          setViewerError('ไม่สามารถแสดงตัวอย่างไฟล์ PDF นี้บนเบราว์เซอร์ได้');
        }
      } finally {
        if (!cancelled) setIsLoadingDoc(false);
      }
    }

    loadPdf();
    return () => {
      cancelled = true;
      if (loadedDoc) void loadedDoc.cleanup();
    };
  }, [activeFile, activeUrl, isImageFile]);

  useEffect(() => {
    if (isImageFile || !pdfDoc || currentPage < 1 || currentPage > totalPages) return;
    let cancelled = false;

    async function renderPage() {
      const canvas = canvasRef.current;
      if (!canvas || !pdfDoc) return;
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale: zoom });
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const task = page.render({ canvas, canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        if (err instanceof Error && err.name === 'RenderingCancelledException') return;
        if (!cancelled) setViewerError('เกิดข้อผิดพลาดระหว่างเรนเดอร์หน้าเอกสาร');
      }
    }

    renderPage();
    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, currentPage, totalPages, zoom, isImageFile]);

  const docTabs = [
    {
      key: 'REPORT',
      label: 'เล่มรายงาน',
      icon: <FileText className="h-3.5 w-3.5" />,
      file: latestReport,
    },
    {
      key: 'POSTER',
      label: 'โปสเตอร์',
      icon: <FileImage className="h-3.5 w-3.5" />,
      file: latestPoster,
    },
    {
      key: 'PRESENTATION',
      label: 'สไลด์นำเสนอ',
      icon: <Presentation className="h-3.5 w-3.5" />,
      file: latestPresentation,
    },
  ];

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      {/* ฝั่งซ้าย (7/12): ตัวอ่าน PDF.js / โปสเตอร์ฝังในหน้าเดียวเลย (สไตล์ image_af8deb.png) */}
      <section className="ui-card overflow-hidden lg:col-span-7">
        {/* แถบหัวตัวอ่าน + แท็บสลับ 3 เอกสาร */}
        <div className="space-y-3 border-b border-slate-200/80 bg-slate-50/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {docTabs.map((tab) => {
                const isSelected = activeFile?.file_id === tab.file?.file_id && Boolean(tab.file);
                return (
                  <button
                    key={tab.key}
                    type="button"
                    disabled={!tab.file}
                    onClick={() => tab.file && setActiveFile(tab.file)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition disabled:opacity-35 ${
                      isSelected
                        ? 'bg-[#1e3a8a] text-white shadow-2xs'
                        : 'border border-slate-200 bg-white text-slate-600 hover:text-[#1e3a8a]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {activeFile && (
              isLoggedIn ? (
                <a
                  href={`/api/projects/files/${activeFile.file_id}?mode=download`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-[#1e3a8a] hover:bg-indigo-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>โหลดไฟล์นี้</span>
                </a>
              ) : (
                <Link
                  href={`/login?next=/projects/${projectId}`}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-amber-50 px-2.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <Lock className="h-3 w-3" />
                  <span>ล็อกอินเพื่อดาวน์โหลด</span>
                </Link>
              )
            )}
          </div>

          {/* แถบควบคุมหน้า PDF + ซูม */}
          {activeFile && !isImageFile && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="truncate font-medium text-slate-500">
                {activeFile.file_name} • v{activeFile.version_number} ({formatSize(activeFile.file_size)})
              </span>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[54px] text-center font-mono text-[11px] font-bold">
                    {totalPages > 0 ? `${currentPage}/${totalPages}` : '—'}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                    className="rounded p-1 text-slate-600 hover:bg-slate-100"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[40px] text-center font-mono text-[11px] font-bold">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                    className="rounded p-1 text-slate-600 hover:bg-slate-100"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* พื้นที่แสดงเอกสารจริง */}
        <div
          className="flex min-h-[540px] max-h-[760px] items-start justify-center overflow-auto bg-slate-200/70 p-4"
          onContextMenu={(e) => {
            if (!isLoggedIn) e.preventDefault();
          }}
        >
          {!activeFile ? (
            <p className="my-auto text-sm text-slate-500">ยังไม่มีไฟล์เอกสารในโครงงานนี้</p>
          ) : isLoadingDoc ? (
            <div className="my-auto flex items-center gap-2 text-sm font-medium text-slate-600">
              <Loader2 className="h-5 w-5 animate-spin text-[#1e3a8a]" />
              <span>กำลังโหลดเอกสาร...</span>
            </div>
          ) : viewerError ? (
            <div className="my-auto flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-semibold text-rose-700 shadow-xs">
              <AlertCircle className="h-4 w-4" />
              <span>{viewerError}</span>
            </div>
          ) : isImageFile ? (
            <img
              src={activeUrl}
              alt={activeFile.file_name}
              draggable={isLoggedIn}
              className="max-h-[700px] max-w-full rounded-lg bg-white shadow-md"
            />
          ) : (
            <div className="overflow-hidden rounded-lg bg-white shadow-md ring-1 ring-slate-200">
              <canvas ref={canvasRef} className="block" />
            </div>
          )}
        </div>
      </section>

      {/* ฝั่งขวา (5/12): การ์ดข้อมูลโครงงาน + การ์ดแท็บ บทคัดย่อ / ประวัติเวอร์ชัน */}
      <aside className="space-y-5 lg:col-span-5">
        {/* การ์ดข้อมูลโครงงาน */}
        <section className="ui-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">ข้อมูลโครงงาน</h2>
            <span className="rounded-lg bg-indigo-50 px-2.5 py-1 font-mono text-xs font-bold text-[#1e3a8a]">
              ปีการศึกษา {yearLabel}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
              <div>
                <p className="font-medium text-slate-400">คณะผู้จัดทำ</p>
                <ul className="mt-0.5 space-y-0.5 font-semibold text-slate-800">
                  {members.map((m) => (
                    <li key={m.member_id}>
                      {m.member_name}{' '}
                      {m.student_code && (
                        <span className="font-mono font-normal text-slate-400">
                          ({m.student_code})
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <User className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
              <div>
                <p className="font-medium text-slate-400">อาจารย์ที่ปรึกษา</p>
                <p className="mt-0.5 font-semibold text-slate-800">{advisorName}</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-600">
            {categoryName} • {programName}
          </div>
        </section>

        {/* การ์ดแท็บ บทคัดย่อ / ประวัติเวอร์ชัน */}
        <section className="ui-card overflow-hidden">
          <div className="grid grid-cols-2 border-b border-slate-100 bg-slate-50/70">
            <button
              type="button"
              onClick={() => setRightTab('abstract')}
              className={`relative py-3 text-xs font-bold transition ${
                rightTab === 'abstract'
                  ? 'bg-white text-[#1e3a8a]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              บทคัดย่อ
              {rightTab === 'abstract' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#1e3a8a]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setRightTab('history')}
              className={`relative py-3 text-xs font-bold transition ${
                rightTab === 'history'
                  ? 'bg-white text-[#1e3a8a]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              ประวัติเวอร์ชัน ({reportVersions.length})
              {rightTab === 'history' && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#1e3a8a]" />
              )}
            </button>
          </div>

          <div className="p-5">
            {rightTab === 'abstract' ? (
              <div className="space-y-4">
                <p className="whitespace-pre-line text-sm leading-7 text-slate-600">
                  {abstractText}
                </p>

                {keywords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                    <Tag className="h-3.5 w-3.5 text-slate-400" />
                    {keywords.map((kw) => (
                      <Link
                        key={kw}
                        href={`/?q=${encodeURIComponent(kw)}`}
                        className="rounded-lg bg-indigo-50/80 px-2.5 py-1 text-xs font-medium text-[#1e3a8a] hover:bg-indigo-100"
                      >
                        {kw}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {reportVersions.length === 0 ? (
                  <p className="text-xs text-slate-400">ยังไม่มีประวัติเล่มรายงาน</p>
                ) : (
                  reportVersions.map((ver) => {
                    const isViewing = activeFile?.file_id === ver.file_id;
                    return (
                      <div
                        key={ver.file_id}
                        className={`rounded-xl border p-3 transition ${
                          isViewing
                            ? 'border-[#1e3a8a] bg-indigo-50/40'
                            : 'border-slate-200/80 bg-slate-50/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <History className="h-3.5 w-3.5 text-[#1e3a8a]" />
                            <span className="font-mono text-xs font-bold text-slate-900">
                              v{ver.version_number}
                            </span>
                            {ver.is_latest && (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                ล่าสุด
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {new Date(ver.uploaded_at).toLocaleDateString('th-TH')}
                          </span>
                        </div>

                        {ver.change_note && (
                          <p className="mt-1 text-xs text-slate-600">{ver.change_note}</p>
                        )}

                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveFile(ver)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:text-[#1e3a8a]"
                          >
                            {isViewing ? 'กำลังเปิดอ่าน' : 'เปิดอ่านเวอร์ชันนี้'}
                          </button>
                          {isLoggedIn && (
                            <a
                              href={`/api/projects/files/${ver.file_id}?mode=download`}
                              className="rounded-lg bg-[#1e3a8a] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#172e6e]"
                            >
                              ดาวน์โหลด
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>
      </aside>
    </div>
  );
}
