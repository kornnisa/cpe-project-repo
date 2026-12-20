'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Folder,
  Loader2,
  Lock,
  Maximize2,
  User,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface ProjectFileView {
  file_id: string;
  file_type: 'REPORT' | 'POSTER' | 'PRESENTATION';
  file_name: string;
  file_size: number;
  version_number: number;
  approval_status: 'PENDING' | 'APPROVED' | 'REVISION_REQUIRED';
  is_latest: boolean;
  uploaded_at: string;
}

export interface ChapterHistoryItem {
  submission_id: string;
  chapter_title: string;
  version_number: number;
  file_name: string;
  status: 'PENDING' | 'REVISION_REQUIRED' | 'APPROVED';
  submitted_at: string;
}

interface ProjectDetailWorkspaceProps {
  projectId: string;
  titleTh: string;
  yearLabel: string;
  advisorName: string;
  approvedAt: string | null;
  members: Array<{ member_id: string; member_name: string; student_code: string | null }>;
  keywords: string[];
  abstractText: string;
  isLoggedIn: boolean;
  files: ProjectFileView[];
  chapterSubmissions: ChapterHistoryItem[];
}

// โครงสร้างพื้นฐาน 5 บทสำหรับแท็บประวัติการแก้ไข (ตามข้อตกลงกับผู้ใช้งาน)
const BASE_FIVE_CHAPTERS = [
  { key: 'CH1', prefix: 'บทที่ 1', shortLabel: 'บทที่ 1', defaultSub: 'บทนำ' },
  { key: 'CH2', prefix: 'บทที่ 2', shortLabel: 'บทที่ 2', defaultSub: 'ทฤษฎีและงานวิจัยที่เกี่ยวข้อง' },
  { key: 'CH3', prefix: 'บทที่ 3', shortLabel: 'บทที่ 3', defaultSub: 'การวิเคราะห์และออกแบบระบบ' },
  { key: 'CH4', prefix: 'บทที่ 4', shortLabel: 'บทที่ 4', defaultSub: 'ผลการพัฒนาและทดสอบระบบ' },
  { key: 'CH5', prefix: 'บทที่ 5', shortLabel: 'บทที่ 5', defaultSub: 'สรุปผลและข้อเสนอแนะ' },
];

type ViewerSource =
  | {
      kind: 'PROJECT_FILE';
      fileType: 'REPORT' | 'POSTER' | 'PRESENTATION';
      fileId: string;
      fileName: string;
      label: string;
      previewUrl: string;
      downloadUrl: string;
      isImage: boolean;
    }
  | {
      kind: 'CHAPTER_VERSION';
      submissionId: string;
      chapterTitle: string;
      versionNumber: number;
      isLatestVersion: boolean;
      fileName: string;
      submittedAt: string;
      previewUrl: string;
      isImage: false;
    };

export default function ProjectDetailWorkspace({
  projectId,
  titleTh,
  yearLabel,
  advisorName,
  approvedAt,
  members,
  keywords,
  abstractText,
  isLoggedIn,
  files,
  chapterSubmissions,
}: ProjectDetailWorkspaceProps) {
  const latestReport =
    files.find((f) => f.file_type === 'REPORT' && f.is_latest) ??
    files.find((f) => f.file_type === 'REPORT') ??
    null;
  const latestPoster = files.find((f) => f.file_type === 'POSTER') ?? null;
  const latestPresentation = files.find((f) => f.file_type === 'PRESENTATION') ?? null;

  const toProjectSource = (
    f: ProjectFileView | null,
    label: string
  ): ViewerSource | null => {
    if (!f) return null;
    return {
      kind: 'PROJECT_FILE',
      fileType: f.file_type,
      fileId: f.file_id,
      fileName: f.file_name,
      label,
      previewUrl: `/api/projects/files/${f.file_id}?mode=preview`,
      downloadUrl: `/api/projects/files/${f.file_id}?mode=download`,
      isImage: /\.(png|jpe?g)$/i.test(f.file_name),
    };
  };

  const reportSource = toProjectSource(latestReport, 'เล่มรายงานฉบับสมบูรณ์');
  const posterSource = toProjectSource(latestPoster, 'โปสเตอร์โครงงาน');
  const slidesSource = toProjectSource(latestPresentation, 'สไลด์นำเสนอโครงงาน');

  const [viewerSource, setViewerSource] = useState<ViewerSource | null>(
    reportSource ?? posterSource ?? slidesSource
  );
  const [rightTab, setRightTab] = useState<'abstract' | 'history'>('abstract');
  const [selectedChapterKey, setSelectedChapterKey] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // จัดกลุ่มประวัติการแก้ไขเฉพาะจาก CHAPTER_SUBMISSION แยกตาม 5 บทพื้นฐาน + บทเพิ่มเติม (ไม่ปนเล่มสมบูรณ์)
  const chapterFolders = useMemo(() => {
    const buckets = new Map<
      string,
      {
        key: string;
        shortLabel: string;
        subTitle: string;
        items: ChapterHistoryItem[];
      }
    >();

    for (const base of BASE_FIVE_CHAPTERS) {
      buckets.set(base.key, {
        key: base.key,
        shortLabel: base.shortLabel,
        subTitle: base.defaultSub,
        items: [],
      });
    }

    for (const sub of chapterSubmissions) {
      const matchedBase = BASE_FIVE_CHAPTERS.find((b) =>
        sub.chapter_title.trim().startsWith(b.prefix)
      );
      if (matchedBase) {
        const bucket = buckets.get(matchedBase.key)!;
        bucket.items.push(sub);
        const remainder = sub.chapter_title.replace(matchedBase.prefix, '').trim();
        if (remainder) bucket.subTitle = remainder;
      } else {
        const extraKey = `EXTRA:${sub.chapter_title}`;
        if (!buckets.has(extraKey)) {
          buckets.set(extraKey, {
            key: extraKey,
            shortLabel: sub.chapter_title,
            subTitle: 'หัวข้อเพิ่มเติม',
            items: [],
          });
        }
        buckets.get(extraKey)!.items.push(sub);
      }
    }

    const result = Array.from(buckets.values()).map((b) => {
      const sorted = [...b.items].sort((a, c) => c.version_number - a.version_number);
      return {
        ...b,
        items: sorted,
        latestDate: sorted[0]?.submitted_at ?? null,
      };
    });

    // หาบทที่อัปเดตล่าสุดเพื่อแสดงป้าย "ล่าสุด"
    let newestTime = 0;
    let newestKey: string | null = null;
    for (const f of result) {
      if (f.latestDate) {
        const t = new Date(f.latestDate).getTime();
        if (t > newestTime) {
          newestTime = t;
          newestKey = f.key;
        }
      }
    }

    return result.map((f) => ({
      ...f,
      isMostRecentFolder: f.key === newestKey,
    }));
  }, [chapterSubmissions]);

  const activeFolder = useMemo(
    () => chapterFolders.find((f) => f.key === selectedChapterKey) ?? null,
    [chapterFolders, selectedChapterKey]
  );

  // ตัวอ่าน PDF.js (รองรับทั้งโหมดปกติและโหมดขยายเต็มจอ)
  const inlineCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [pdfState, setPdfState] = useState<{
    key: string;
    doc: PDFDocumentProxy;
  } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [isLoadingDoc, setIsLoadingDoc] = useState(false);
  const [viewerError, setViewerError] = useState<string | null>(null);

  const sourceKey =
    viewerSource && !viewerSource.isImage
      ? viewerSource.kind === 'PROJECT_FILE'
        ? `project:${viewerSource.fileId}`
        : `chapter:${viewerSource.submissionId}:v${viewerSource.versionNumber}`
      : null;
  const pdfDoc =
    sourceKey !== null && pdfState?.key === sourceKey ? pdfState.doc : null;
  const isPdfReady = pdfDoc !== null;

  // กดปุ่ม ESC เพื่อย่อออกจากโหมดเต็มจอ
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // โหลดไฟล์ PDF เมื่อแหล่งเอกสารเปลี่ยน
  useEffect(() => {
    if (!sourceKey || !viewerSource || viewerSource.isImage) return;

    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;
    const activeKey = sourceKey;
    const previewUrl = viewerSource.previewUrl;

    async function loadPdf() {
      setIsLoadingDoc(true);
      setViewerError(null);
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const task = pdfjsLib.getDocument({
          url: previewUrl,
          withCredentials: true,
        });
        loadedDoc = await task.promise;
        if (cancelled) {
          void loadedDoc.loadingTask.destroy();
          return;
        }
        setPdfState({ key: activeKey, doc: loadedDoc });
        setTotalPages(loadedDoc.numPages);
        setCurrentPage(1);
      } catch {
        if (!cancelled) {
          setViewerError('ไม่สามารถเปิดแสดงผลไฟล์ PDF ฉบับนี้ได้');
        }
      } finally {
        if (!cancelled) setIsLoadingDoc(false);
      }
    }

    loadPdf();
    return () => {
      cancelled = true;
      if (loadedDoc) void loadedDoc.loadingTask.destroy();
    };
  }, [sourceKey, viewerSource]);

  // เรนเดอร์หน้า PDF ลง Canvas ที่กำลังแสดงอยู่ (โหมดปกติ หรือ โหมดเต็มจอ)
  useEffect(() => {
    if (
      !isPdfReady ||
      !pdfDoc ||
      viewerSource?.isImage ||
      currentPage < 1 ||
      currentPage > totalPages
    ) {
      return;
    }
    let cancelled = false;

    async function renderPage() {
      const targetCanvas = isFullscreen ? fullCanvasRef.current : inlineCanvasRef.current;
      if (!targetCanvas || !pdfDoc) return;
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }
        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const effectiveScale = isFullscreen ? zoom * 1.25 : zoom;
        const viewport = page.getViewport({ scale: effectiveScale });
        const dpr = window.devicePixelRatio || 1;
        targetCanvas.width = Math.floor(viewport.width * dpr);
        targetCanvas.height = Math.floor(viewport.height * dpr);
        targetCanvas.style.width = `${viewport.width}px`;
        targetCanvas.style.height = `${viewport.height}px`;

        const task = page.render({
          canvas: targetCanvas,
          viewport,
          transform: dpr === 1 ? undefined : [dpr, 0, 0, dpr, 0, 0],
        });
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
  }, [isPdfReady, pdfDoc, currentPage, totalPages, zoom, isFullscreen, viewerSource]);

  const openChapterVersion = (
    sub: ChapterHistoryItem,
    isLatestVersion: boolean
  ) => {
    setViewerSource({
      kind: 'CHAPTER_VERSION',
      submissionId: sub.submission_id,
      chapterTitle: sub.chapter_title,
      versionNumber: sub.version_number,
      isLatestVersion,
      fileName: sub.file_name,
      submittedAt: sub.submitted_at,
      previewUrl: `/api/reviews/submissions/${sub.submission_id}/file`,
      isImage: false,
    });
  };

  const handleOpenFolder = (folderKey: string) => {
    const folder = chapterFolders.find((f) => f.key === folderKey);
    if (!folder || folder.items.length === 0) return;
    setSelectedChapterKey(folderKey);
    // เปิดเวอร์ชันล่าสุดของบทนั้นบนตัวอ่านด้านซ้ายทันที (ตาม Figma หน้า 19)
    openChapterVersion(folder.items[0], true);
  };

  const handleBackToAllFolders = () => {
    setSelectedChapterKey(null);
    if (reportSource) setViewerSource(reportSource);
  };

  const docTabs = [
    { key: 'REPORT', label: 'เล่มรายงาน', source: reportSource },
    { key: 'POSTER', label: 'โปสเตอร์', source: posterSource },
    { key: 'PRESENTATION', label: 'สไลด์นำเสนอ', source: slidesSource },
  ];

  const isChapterMode = viewerSource?.kind === 'CHAPTER_VERSION';

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* ฝั่งซ้าย (7/12): ตัวอ่าน PDF.js + ปุ่มดาวน์โหลดเดียว + ปุ่มขยายเต็มจอ */}
        <section className="ui-card overflow-hidden lg:col-span-7">
          {isChapterMode && viewerSource ? (
            /* แถบหัวเมื่อกำลังเปิดอ่านไฟล์ประวัติรายบท (ตาม Figma หน้า 19–21) */
            <div className="space-y-2.5 border-b border-slate-200/80 bg-slate-50/90 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {viewerSource.fileName}
                    </p>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        viewerSource.isLatestVersion
                          ? 'bg-indigo-100 text-[#1e3a8a]'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {viewerSource.isLatestVersion ? 'ฉบับล่าสุด' : 'ฉบับก่อนหน้า'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {viewerSource.chapterTitle} (v{viewerSource.versionNumber}) •{' '}
                    {new Date(viewerSource.submittedAt).toLocaleDateString('th-TH', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleBackToAllFolders}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:border-indigo-300 hover:text-[#1e3a8a]"
                  >
                    กลับเล่มสมบูรณ์
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFullscreen(true)}
                    title="ขยายเต็มจอ"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#1e3a8a] text-white hover:bg-[#172e6e]"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {totalPages > 0 && (
                <div className="flex items-center justify-end gap-2">
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[56px] text-center font-mono text-[11px] font-bold">
                      {currentPage}/{totalPages}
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
                      onClick={() =>
                        setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))
                      }
                      className="rounded p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[42px] text-center font-mono text-[11px] font-bold">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))
                      }
                      className="rounded p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* แถบหัวปกติ: แท็บ 3 เอกสาร + ปุ่มดาวน์โหลดเดียว + ปุ่มขยายเต็มจอ (ตาม Figma หน้า 3 & 18) */
            <div className="space-y-3 border-b border-slate-200/80 bg-slate-50/90 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {docTabs.map((tab) => {
                    const isSelected =
                      viewerSource?.kind === 'PROJECT_FILE' &&
                      viewerSource.fileType === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        disabled={!tab.source}
                        onClick={() => {
                          setSelectedChapterKey(null);
                          if (tab.source) setViewerSource(tab.source);
                        }}
                        className={`h-9 rounded-xl px-3.5 text-xs font-bold transition disabled:opacity-35 ${
                          isSelected
                            ? 'bg-[#1e3a8a] text-white shadow-xs'
                            : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-[#1e3a8a]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* ปุ่มดาวน์โหลดปุ่มเดียว + ปุ่มขยายเต็มจอ */}
                <div className="flex items-center gap-2">
                  {viewerSource?.kind === 'PROJECT_FILE' &&
                    (isLoggedIn ? (
                      <a
                        href={viewerSource.downloadUrl}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1e3a8a] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#172e6e]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>ดาวน์โหลด</span>
                      </a>
                    ) : (
                      <Link
                        href={`/login?next=/projects/${projectId}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>ล็อกอินเพื่อดาวน์โหลด</span>
                      </Link>
                    ))}

                  {viewerSource && (
                    <button
                      type="button"
                      onClick={() => setIsFullscreen(true)}
                      title="ขยายเต็มจอ"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#1e3a8a] text-white shadow-xs hover:bg-[#172e6e]"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* แถวเปลี่ยนหน้า + ซูม ชิดขวา */}
              {viewerSource && !viewerSource.isImage && (
                <div className="flex items-center justify-end gap-2">
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="rounded p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[56px] text-center font-mono text-[11px] font-bold">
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
                      onClick={() =>
                        setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))
                      }
                      className="rounded p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[42px] text-center font-mono text-[11px] font-bold">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))
                      }
                      className="rounded p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* พื้นที่แสดง PDF.js / รูปโปสเตอร์ */}
          <div
            className="flex min-h-[540px] max-h-[760px] items-start justify-center overflow-auto bg-slate-200/70 p-4"
            onContextMenu={(e) => {
              if (!isLoggedIn) e.preventDefault();
            }}
          >
            {!viewerSource ? (
              <p className="my-auto text-sm text-slate-500">ยังไม่มีไฟล์เอกสารในโครงงานนี้</p>
            ) : viewerSource.isImage ? (
              <img
                src={viewerSource.previewUrl}
                alt={viewerSource.fileName}
                draggable={isLoggedIn}
                className="max-h-[700px] max-w-full rounded-lg bg-white shadow-md"
              />
            ) : isLoadingDoc || !isPdfReady ? (
              <div className="my-auto flex items-center gap-2 text-sm font-medium text-slate-600">
                <Loader2 className="h-5 w-5 animate-spin text-[#1e3a8a]" />
                <span>กำลังโหลดเอกสาร...</span>
              </div>
            ) : viewerError ? (
              <div className="my-auto flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-semibold text-rose-700 shadow-xs">
                <AlertCircle className="h-4 w-4" />
                <span>{viewerError}</span>
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg bg-white shadow-md ring-1 ring-slate-200">
                <canvas ref={inlineCanvasRef} className="block" />
              </div>
            )}
          </div>
        </section>

        {/* ฝั่งขวา (5/12): การ์ดข้อมูลโครงงาน + การ์ดแท็บ บทคัดย่อ | ประวัติการแก้ไข (แยก 5 บท) */}
        <aside className="space-y-5 lg:col-span-5">
          {/* การ์ดข้อมูลโครงงาน (แสดงวันเวลาอนุมัติเล่มฉบับสมบูรณ์ที่นี่ ไม่เอาไปปนในประวัติการแก้ไข) */}
          <section className="ui-card space-y-4 p-5">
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
                  <p className="font-medium text-slate-400">ผู้จัดทำ</p>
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

              {approvedAt && (
                <div className="flex items-start gap-2.5">
                  <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-medium text-slate-400">วันที่อนุมัติเผยแพร่ฉบับสมบูรณ์</p>
                    <p className="mt-0.5 font-semibold text-slate-700">
                      {new Date(approvedAt).toLocaleString('th-TH', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      น.
                    </p>
                  </div>
                </div>
              )}
            </div>

          </section>

          {/* การ์ด 2 แท็บ: บทคัดย่อ | ประวัติการแก้ไข (เฉพาะรายบท 5 บทพื้นฐาน) */}
          <section className="ui-card overflow-hidden">
            <div className="grid grid-cols-2 border-b border-slate-100 bg-slate-50/70">
              <button
                type="button"
                onClick={() => {
                  setRightTab('abstract');
                  setSelectedChapterKey(null);
                }}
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
                ประวัติการแก้ไข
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
                    <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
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
              ) : activeFolder ? (
                /* โหมดเจาะลึกรายเวอร์ชันในบทที่คลิกเข้ามา (ตาม Figma หน้า 19–21) */
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <button
                      type="button"
                      onClick={handleBackToAllFolders}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:border-indigo-300 hover:text-[#1e3a8a]"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>กลับทุกบท</span>
                    </button>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#1e3a8a]">
                      {activeFolder.items.length} ไฟล์
                    </span>
                  </div>

                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {activeFolder.shortLabel} {activeFolder.subTitle}
                    </p>
                  </div>

                  <div className="space-y-2">
                    {activeFolder.items.map((sub, idx) => {
                      const isLatest = idx === 0;
                      const isViewing =
                        viewerSource?.kind === 'CHAPTER_VERSION' &&
                        viewerSource.submissionId === sub.submission_id;

                      return (
                        <button
                          key={sub.submission_id}
                          type="button"
                          onClick={() => openChapterVersion(sub, isLatest)}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                            isViewing
                              ? 'border-[#1e3a8a] bg-indigo-50/50'
                              : 'border-slate-200/90 bg-white hover:border-indigo-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-slate-900">
                                {sub.file_name}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                                v{sub.version_number}
                              </span>
                              {isLatest && (
                                <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-[#1e3a8a]">
                                  ล่าสุด
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {new Date(sub.submitted_at).toLocaleDateString('th-TH', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </p>
                          </div>

                          <div className="shrink-0">
                            {isViewing ? (
                              <span className="rounded-md bg-[#1e3a8a] px-2 py-0.5 text-[10px] font-bold text-white">
                                กำลังดู
                              </span>
                            ) : (
                              <ChevronRight className="h-4 w-4 text-slate-400" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* โหมดรายการโฟลเดอร์ 5 บทพื้นฐาน + บทเพิ่มเติม (ตาม Figma หน้า 18) */
                <div className="divide-y divide-slate-100">
                  {chapterFolders.map((folder) => {
                    const hasFiles = folder.items.length > 0;
                    return (
                      <button
                        key={folder.key}
                        type="button"
                        disabled={!hasFiles}
                        onClick={() => handleOpenFolder(folder.key)}
                        className={`flex w-full items-center justify-between gap-3 py-3 text-left transition first:pt-0 last:pb-0 ${
                          hasFiles
                            ? 'hover:text-[#1e3a8a]'
                            : 'cursor-default opacity-50'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#1e3a8a]">
                            <Folder className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-900">
                                {folder.shortLabel}
                              </span>
                              {folder.isMostRecentFolder && (
                                <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-[#1e3a8a]">
                                  ล่าสุด
                                </span>
                              )}
                              {hasFiles && (
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                                  {folder.items.length} ครั้ง
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-slate-500">
                              {folder.subTitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5 text-xs text-slate-400">
                          {folder.latestDate ? (
                            <>
                              <Calendar className="h-3.5 w-3.5" />
                              <span>
                                {new Date(folder.latestDate).toLocaleDateString('th-TH', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </span>
                              <ChevronRight className="h-4 w-4 text-slate-400" />
                            </>
                          ) : (
                            <span className="text-[11px]">ไม่มีประวัติ</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* โหมดขยายเต็มจอ (Fullscreen Modal ตาม Figma หน้า 17, 23, 24) */}
      {isFullscreen && viewerSource && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-white">
                  {viewerSource.kind === 'PROJECT_FILE'
                    ? viewerSource.label
                    : `${viewerSource.chapterTitle} (v${viewerSource.versionNumber})`}
                </p>
                <p className="truncate text-[11px] text-slate-400">{titleTh}</p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!viewerSource.isImage && totalPages > 0 && (
                <>
                  <div className="inline-flex items-center rounded-lg bg-slate-800 p-0.5 text-xs">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="rounded p-1.5 hover:bg-slate-700 disabled:opacity-35"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="min-w-[58px] text-center font-mono font-bold">
                      {currentPage}/{totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="rounded p-1.5 hover:bg-slate-700 disabled:opacity-35"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="inline-flex items-center rounded-lg bg-slate-800 p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))
                      }
                      className="rounded p-1.5 hover:bg-slate-700"
                    >
                      <ZoomOut className="h-4 w-4" />
                    </button>
                    <span className="min-w-[44px] text-center font-mono font-bold">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => Math.min(2.0, Number((z + 0.15).toFixed(2))))
                      }
                      className="rounded p-1.5 hover:bg-slate-700"
                    >
                      <ZoomIn className="h-4 w-4" />
                    </button>
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                title="ปิด"
                aria-label="ปิดหน้าต่างเต็มจอ"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            className="flex flex-1 items-start justify-center overflow-auto bg-slate-900/90 p-6"
            onContextMenu={(e) => {
              if (!isLoggedIn) e.preventDefault();
            }}
          >
            {viewerSource.isImage ? (
              <img
                src={viewerSource.previewUrl}
                alt={viewerSource.fileName}
                draggable={isLoggedIn}
                className="max-h-[86vh] max-w-full rounded-lg bg-white shadow-2xl"
              />
            ) : isLoadingDoc || !isPdfReady ? (
              <div className="my-auto flex items-center gap-2 text-sm font-medium text-slate-200">
                <Loader2 className="h-5 w-5 animate-spin text-indigo-300" />
                <span>กำลังโหลดเอกสาร...</span>
              </div>
            ) : viewerError ? (
              <div className="my-auto flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-semibold text-rose-700 shadow-2xl">
                <AlertCircle className="h-4 w-4" />
                <span>{viewerError}</span>
              </div>
            ) : (
              <div className="overflow-hidden rounded-lg bg-white shadow-2xl">
                <canvas ref={fullCanvasRef} className="block" />
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
