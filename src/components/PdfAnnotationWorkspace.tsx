'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Code2,
  Eraser,
  FileText,
  FileUp,
  Loader2,
  PenTool,
  Redo2,
  Save,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AnnotationStroke,
  NormalizedPoint,
  PageAnnotationData,
  denormalizePoint,
  distanceToSegment,
  normalizePoint,
} from '@/lib/annotation-types';

interface PdfAnnotationWorkspaceProps {
  submissionId: string;
  projectTitle: string;
  chapterTitle: string;
  initialFileName: string;
  initialFileExists: boolean;
}

const PEN_COLORS = [
  { label: 'แดง (แก้ไข)', value: '#ef4444' },
  { label: 'น้ำเงิน (ข้อเสนอแนะ)', value: '#2563eb' },
  { label: 'เขียว (ผ่าน)', value: '#16a34a' },
  { label: 'ส้ม (เน้นย้ำ)', value: '#f97316' },
];

const PEN_SIZES = [
  { label: 'เส้นบาง', px: 2, dotClass: 'h-1.5 w-1.5' },
  { label: 'เส้นกลาง', px: 4, dotClass: 'h-2.5 w-2.5' },
  { label: 'เส้นหนา', px: 7, dotClass: 'h-3.5 w-3.5' },
];

export default function PdfAnnotationWorkspace({
  submissionId,
  projectTitle,
  chapterTitle,
  initialFileName,
  initialFileExists,
}: PdfAnnotationWorkspaceProps) {
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const activeStrokeRef = useRef<AnnotationStroke | null>(null);
  const isPointerDownRef = useRef<boolean>(false);

  // สถานะเอกสาร PDF
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileExists, setFileExists] = useState<boolean>(initialFileExists);
  const [fileName, setFileName] = useState<string>(initialFileName);
  const [fileVersion, setFileVersion] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(1.2);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // สถานะเครื่องมือขีดเขียน (UC-11)
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [penColor, setPenColor] = useState<string>('#ef4444');
  const [penSizePx, setPenSizePx] = useState<number>(4);

  // ข้อมูลรอยขีดเขียนและประวัติ Undo/Redo แยกตามหน้า
  const [pagesData, setPagesData] = useState<Record<number, PageAnnotationData>>({});
  const [undoStacks, setUndoStacks] = useState<Record<number, AnnotationStroke[][]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<number, AnnotationStroke[][]>>({});
  const [dirtyPages, setDirtyPages] = useState<Record<number, boolean>>({});

  // สถานะ UI
  const [isLoadingPdf, setIsLoadingPdf] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [showJsonDrawer, setShowJsonDrawer] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const currentStrokes = React.useMemo(
    () => pagesData[currentPage]?.strokes ?? [],
    [pagesData, currentPage]
  );
  const currentUndoStack = React.useMemo(
    () => undoStacks[currentPage] ?? [],
    [undoStacks, currentPage]
  );
  const currentRedoStack = React.useMemo(
    () => redoStacks[currentPage] ?? [],
    [redoStacks, currentPage]
  );
  const isCurrentPageDirty = Boolean(dirtyPages[currentPage]);
  const hasAnyUnsavedChanges = Object.values(dirtyPages).some(Boolean);

  // ซ่อน Toast อัตโนมัติหลัง 3.2 วินาที
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // แจ้งเตือนก่อนปิดหน้าต่างหากยังมีเส้นที่ยังไม่บันทึก (UC-11 Exceptional Flow 1)
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasAnyUnsavedChanges) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasAnyUnsavedChanges]);

  // ---------------------------------------------------------------------------
  // 1. โหลดข้อมูลรอยขีดเขียน JSON จาก MySQL
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;

    async function loadAnnotationsFromDb() {
      try {
        const res = await fetch(`/api/poc/submissions/${submissionId}/annotations`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        setPagesData(data.pages ?? {});
        setDirtyPages({});
      } catch {
        if (cancelled) return;
        setToast({
          type: 'error',
          text: 'ไม่สามารถโหลดข้อมูลรอยขีดเขียนจากฐานข้อมูลได้',
        });
      }
    }

    void loadAnnotationsFromDb();

    return () => {
      cancelled = true;
    };
  }, [submissionId]);

  // ---------------------------------------------------------------------------
  // 2. สตรีมและโหลดไฟล์ PDF ด้วย PDF.js
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!fileExists) return;
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    async function loadPdfDocument() {
      setIsLoadingPdf(true);
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const loadingTask = pdfjsLib.getDocument({
          url: `/api/poc/submissions/${submissionId}/file?v=${fileVersion}`,
          withCredentials: true,
        });

        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          await loadedDoc.cleanup();
          return;
        }

        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        setCurrentPage(1);
      } catch (err) {
        if (!cancelled) {
          setPdfDoc(null);
          setToast({
            type: 'error',
            text: `โหลดไฟล์ PDF ไม่สำเร็จ: ${err instanceof Error ? err.message : 'ไม่พบไฟล์'}`,
          });
        }
      } finally {
        if (!cancelled) setIsLoadingPdf(false);
      }
    }

    loadPdfDocument();

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.cleanup();
      }
    };
  }, [submissionId, fileExists, fileVersion]);

  // ---------------------------------------------------------------------------
  // 3. วาดเส้นขีดเขียนแบบโค้งเนียน (Quadratic Bézier) จากพิกัดสัดส่วน [0, 1]
  // ---------------------------------------------------------------------------
  const redrawAnnotationCanvas = useCallback(
    (
      strokes: AnnotationStroke[],
      cssWidth: number,
      cssHeight: number,
      previewStroke?: AnnotationStroke | null
    ) => {
      const canvas = drawCanvasRef.current;
      if (!canvas || cssWidth <= 0 || cssHeight <= 0) return;

      const dpr = window.devicePixelRatio || 1;
      const targetW = Math.floor(cssWidth * dpr);
      const targetH = Math.floor(cssHeight * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const allStrokes = previewStroke ? [...strokes, previewStroke] : strokes;

      for (const stroke of allStrokes) {
        if (stroke.points.length === 0) continue;

        ctx.strokeStyle = stroke.color;
        ctx.fillStyle = stroke.color;
        ctx.lineWidth = Math.max(1, stroke.widthNorm * cssWidth);

        if (stroke.points.length === 1) {
          const p = denormalizePoint(stroke.points[0], cssWidth, cssHeight);
          ctx.beginPath();
          ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        const pts = stroke.points.map((pt) => denormalizePoint(pt, cssWidth, cssHeight));
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);

        if (pts.length === 2) {
          ctx.lineTo(pts[1].x, pts[1].y);
        } else {
          // เชื่อมเส้นด้วย Quadratic Bézier ผ่านจุดกึ่งกลางให้ลายมือโค้งเนียนไม่หักเหลี่ยม
          for (let i = 1; i < pts.length - 1; i++) {
            const midX = (pts[i].x + pts[i + 1].x) / 2;
            const midY = (pts[i].y + pts[i + 1].y) / 2;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
          }
          const last = pts[pts.length - 1];
          ctx.lineTo(last.x, last.y);
        }
        ctx.stroke();
      }
    },
    []
  );

  // ---------------------------------------------------------------------------
  // 4. เรนเดอร์หน้า PDF ปัจจุบันด้วย PDF.js
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!pdfDoc || currentPage < 1 || currentPage > totalPages) return;
    let cancelled = false;

    async function renderCurrentPage() {
      const pdfCanvas = pdfCanvasRef.current;
      if (!pdfCanvas || !pdfDoc) return;

      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }

        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const viewport = page.getViewport({ scale: zoom });
        const dpr = window.devicePixelRatio || 1;

        pdfCanvas.width = Math.floor(viewport.width * dpr);
        pdfCanvas.height = Math.floor(viewport.height * dpr);
        pdfCanvas.style.width = `${viewport.width}px`;
        pdfCanvas.style.height = `${viewport.height}px`;

        const ctx = pdfCanvas.getContext('2d');
        if (!ctx) return;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const renderTask = page.render({
          canvas: pdfCanvas,
          canvasContext: ctx,
          viewport,
        });
        renderTaskRef.current = renderTask;

        await renderTask.promise;
        if (cancelled) return;

        setViewportSize({ width: viewport.width, height: viewport.height });
      } catch (err) {
        if (err instanceof Error && err.name === 'RenderingCancelledException') return;
        if (!cancelled) {
          setToast({ type: 'error', text: 'เกิดข้อผิดพลาดระหว่างเรนเดอร์หน้าเอกสาร PDF' });
        }
      }
    }

    renderCurrentPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, currentPage, totalPages, zoom]);

  useEffect(() => {
    redrawAnnotationCanvas(currentStrokes, viewportSize.width, viewportSize.height);
  }, [currentStrokes, viewportSize.width, viewportSize.height, redrawAnnotationCanvas]);

  // ---------------------------------------------------------------------------
  // 5. จัดการการวาดและลบด้วย Pointer Events (เมาส์ / สัมผัส / Apple Pencil)
  // ---------------------------------------------------------------------------
  const pushPageStrokes = useCallback(
    (nextStrokes: AnnotationStroke[]) => {
      setUndoStacks((prev) => ({
        ...prev,
        [currentPage]: [...(prev[currentPage] ?? []), currentStrokes],
      }));
      setRedoStacks((prev) => ({
        ...prev,
        [currentPage]: [],
      }));
      setPagesData((prev) => ({
        ...prev,
        [currentPage]: { strokes: nextStrokes },
      }));
      setDirtyPages((prev) => ({
        ...prev,
        [currentPage]: true,
      }));
    },
    [currentPage, currentStrokes]
  );

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      xLocal: e.clientX - rect.left,
      yLocal: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
  };

  const eraseStrokeAtPoint = (xLocal: number, yLocal: number, width: number, height: number) => {
    const hitRadiusPx = 12;
    const remaining = currentStrokes.filter((stroke) => {
      if (stroke.points.length === 1) {
        const p = denormalizePoint(stroke.points[0], width, height);
        return Math.hypot(xLocal - p.x, yLocal - p.y) > hitRadiusPx;
      }
      for (let i = 0; i < stroke.points.length - 1; i++) {
        const p1 = denormalizePoint(stroke.points[i], width, height);
        const p2 = denormalizePoint(stroke.points[i + 1], width, height);
        if (distanceToSegment(xLocal, yLocal, p1.x, p1.y, p2.x, p2.y) <= hitRadiusPx) {
          return false;
        }
      }
      return true;
    });

    if (remaining.length !== currentStrokes.length) {
      pushPageStrokes(remaining);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const coords = getLocalCoords(e);
    if (!coords) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;

    if (tool === 'eraser') {
      eraseStrokeAtPoint(coords.xLocal, coords.yLocal, coords.width, coords.height);
      return;
    }

    const firstPoint: NormalizedPoint = normalizePoint(
      coords.xLocal,
      coords.yLocal,
      coords.width,
      coords.height
    );

    const newStroke: AnnotationStroke = {
      id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tool: 'pen',
      color: penColor,
      widthNorm: Number((penSizePx / coords.width).toFixed(5)),
      points: [firstPoint],
    };

    activeStrokeRef.current = newStroke;
    redrawAnnotationCanvas(currentStrokes, coords.width, coords.height, newStroke);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPointerDownRef.current) return;
    const coords = getLocalCoords(e);
    if (!coords) return;

    if (tool === 'eraser') {
      eraseStrokeAtPoint(coords.xLocal, coords.yLocal, coords.width, coords.height);
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;

    const nextPoint = normalizePoint(coords.xLocal, coords.yLocal, coords.width, coords.height);
    const last = active.points[active.points.length - 1];
    if (Math.hypot(nextPoint[0] - last[0], nextPoint[1] - last[1]) < 0.002) {
      return;
    }

    active.points.push(nextPoint);
    redrawAnnotationCanvas(currentStrokes, coords.width, coords.height, active);
  };

  const handlePointerUp = () => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;

    if (finished && finished.points.length > 0) {
      pushPageStrokes([...currentStrokes, finished]);
    }
  };

  // ---------------------------------------------------------------------------
  // 6. Undo / Redo / Clear / Save / Upload + คีย์ลัด Ctrl+Z, Ctrl+Y, Ctrl+S
  // ---------------------------------------------------------------------------
  const handleUndo = useCallback(() => {
    if (currentUndoStack.length === 0) return;
    const previous = currentUndoStack[currentUndoStack.length - 1];
    setUndoStacks((prev) => ({
      ...prev,
      [currentPage]: currentUndoStack.slice(0, -1),
    }));
    setRedoStacks((prev) => ({
      ...prev,
      [currentPage]: [...currentRedoStack, currentStrokes],
    }));
    setPagesData((prev) => ({
      ...prev,
      [currentPage]: { strokes: previous },
    }));
    setDirtyPages((prev) => ({ ...prev, [currentPage]: true }));
  }, [currentPage, currentRedoStack, currentStrokes, currentUndoStack]);

  const handleRedo = useCallback(() => {
    if (currentRedoStack.length === 0) return;
    const next = currentRedoStack[currentRedoStack.length - 1];
    setRedoStacks((prev) => ({
      ...prev,
      [currentPage]: currentRedoStack.slice(0, -1),
    }));
    setUndoStacks((prev) => ({
      ...prev,
      [currentPage]: [...currentUndoStack, currentStrokes],
    }));
    setPagesData((prev) => ({
      ...prev,
      [currentPage]: { strokes: next },
    }));
    setDirtyPages((prev) => ({ ...prev, [currentPage]: true }));
  }, [currentPage, currentRedoStack, currentStrokes, currentUndoStack]);

  const handleClearPage = () => {
    if (currentStrokes.length === 0) return;
    pushPageStrokes([]);
  };

  const handleSaveCurrentPage = useCallback(async () => {
    if (!fileExists || isSaving) return;
    setIsSaving(true);
    try {
      const res = await fetch(`/api/poc/submissions/${submissionId}/annotations`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageNumber: currentPage,
          annotationData: { strokes: currentStrokes },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'บันทึกไม่สำเร็จ');

      setDirtyPages((prev) => ({ ...prev, [currentPage]: false }));
      setToast({ type: 'success', text: data.message });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาดขณะบันทึกข้อมูล',
      });
    } finally {
      setIsSaving(false);
    }
  }, [currentPage, currentStrokes, fileExists, isSaving, submissionId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      } else if (key === 's') {
        e.preventDefault();
        handleSaveCurrentPage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleSaveCurrentPage]);

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch(`/api/poc/submissions/${submissionId}/upload`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'อัปโหลดไฟล์ไม่สำเร็จ');

      setFileName(data.submission.file_name);
      setFileExists(true);
      setFileVersion((v) => v + 1);
      setToast({
        type: 'success',
        text: `อัปโหลด "${data.submission.file_name}" สำเร็จ`,
      });
    } catch (err) {
      setToast({
        type: 'error',
        text: err instanceof Error ? err.message : 'อัปโหลดไม่สำเร็จ',
      });
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900">
      {/* แถบด้านบนแบบมินิมอล สะอาดตา */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4">
          {/* ซ้าย: ชื่อโครงงาน + บทที่ตรวจ */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold text-slate-900">
                  {projectTitle}
                </h1>
                <span className="hidden shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 sm:inline-block">
                  {chapterTitle}
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-500">{fileName}</p>
            </div>
          </div>

          {/* กลาง: ควบคุมหน้าและระดับซูม */}
          {fileExists && (
            <div className="hidden items-center gap-2 md:flex">
              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded-md p-1 text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35"
                  title="หน้าก่อนหน้า"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[68px] text-center text-xs font-semibold text-slate-700">
                  {totalPages > 0 ? `${currentPage} / ${totalPages}` : '—'}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-md p-1 text-slate-600 hover:bg-white hover:text-slate-900 disabled:opacity-35"
                  title="หน้าถัดไป"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                  className="rounded-md p-1 text-slate-600 hover:bg-white hover:text-slate-900"
                  title="ซูมออก"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1.2)}
                  className="min-w-[46px] text-center font-mono text-xs font-semibold text-slate-700 hover:text-slate-950"
                  title="รีเซ็ตซูมเป็น 120%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.2).toFixed(2))))}
                  className="rounded-md p-1 text-slate-600 hover:bg-white hover:text-slate-900"
                  title="ซูมเข้า"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* ขวา: สถานะ + อัปโหลด + ดู JSON (ตัวเลือก) + บันทึก */}
          <div className="flex shrink-0 items-center gap-2">
            {fileExists && (
              <span
                className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium lg:inline-flex ${
                  isCurrentPageDirty
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isCurrentPageDirty ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                />
                {isCurrentPageDirty ? 'มีการแก้ไขยังไม่บันทึก' : 'บันทึกแล้ว'}
              </span>
            )}

            <label
              title="อัปโหลดหรือเปลี่ยนไฟล์ PDF"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {isUploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileUp className="h-3.5 w-3.5 text-slate-500" />
              )}
              <span className="hidden sm:inline">{fileExists ? 'เปลี่ยนไฟล์' : 'อัปโหลด PDF'}</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleUploadPdf}
                disabled={isUploading}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowJsonDrawer((s) => !s)}
              title="ดูข้อมูลพิกัด JSON (สำหรับตรวจสอบ)"
              className={`rounded-lg border p-1.5 transition-colors ${
                showJsonDrawer
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Code2 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleSaveCurrentPage}
              disabled={!fileExists || isSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>บันทึก</span>
            </button>
          </div>
        </div>
      </header>

      {/* พื้นที่แสดงเอกสาร PDF แบบเต็มหน้าจอ */}
      <main className="relative flex flex-1 flex-col items-center overflow-auto px-4 pb-28 pt-6">
        {!fileExists ? (
          <div className="my-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <FileUp className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">ยังไม่มีไฟล์ PDF ในรายการนี้</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              เลือกไฟล์ PDF จากเครื่องเพื่อทดสอบสตรีมจาก Private Storage และขีดเขียนบนหน้าเอกสาร
            </p>
            <label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800">
              {isUploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileUp className="h-4 w-4" />
              )}
              <span>เลือกไฟล์ PDF</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={handleUploadPdf}
                disabled={isUploading}
                className="hidden"
              />
            </label>
          </div>
        ) : (
          <div className="relative inline-block overflow-hidden rounded-lg bg-white shadow-[0_12px_36px_-12px_rgba(15,23,42,0.22)] ring-1 ring-slate-200/80">
            {isLoadingPdf && (
              <div className="flex h-[600px] w-[440px] items-center justify-center gap-2 text-sm font-medium text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin text-slate-700" />
                กำลังโหลดเอกสาร PDF...
              </div>
            )}

            {/* ชั้นที่ 1: เอกสาร PDF จาก PDF.js */}
            <canvas ref={pdfCanvasRef} className="block" />

            {/* ชั้นที่ 2: HTML5 Canvas Overlay โปร่งใสสำหรับขีดเขียน */}
            {viewportSize.width > 0 && (
              <canvas
                ref={drawCanvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{
                  width: `${viewportSize.width}px`,
                  height: `${viewportSize.height}px`,
                }}
                className={`absolute left-0 top-0 touch-none ${
                  tool === 'pen' ? 'cursor-crosshair' : 'cursor-cell'
                }`}
              />
            )}
          </div>
        )}
      </main>

      {/* แถบเครื่องมือลอยด้านล่างแบบมินิมอล (Floating Pill Dock) */}
      {fileExists && (
        <div className="fixed bottom-5 left-1/2 z-30 -translate-x-1/2 px-3">
          <div className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3 py-2 shadow-[0_10px_30px_-8px_rgba(15,23,42,0.22)] backdrop-blur">
            {/* ปากกา / ยางลบ */}
            <div className="inline-flex rounded-full bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setTool('pen')}
                title="ปากกา"
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tool === 'pen'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PenTool className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">ปากกา</span>
              </button>
              <button
                type="button"
                onClick={() => setTool('eraser')}
                title="ยางลบ (แตะหรือลากผ่านเส้น)"
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tool === 'eraser'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">ยางลบ</span>
              </button>
            </div>

            <div className="h-5 w-px bg-slate-200" />

            {/* จุดเลือกสี */}
            <div className="flex items-center gap-1.5">
              {PEN_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => {
                    setTool('pen');
                    setPenColor(c.value);
                  }}
                  className={`h-5 w-5 rounded-full transition-transform ${
                    penColor === c.value && tool === 'pen'
                      ? 'scale-115 ring-2 ring-slate-900 ring-offset-2'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
            </div>

            <div className="h-5 w-px bg-slate-200" />

            {/* จุดเลือกความหนาเส้นแบบ Visual */}
            <div className="flex items-center gap-1">
              {PEN_SIZES.map((s) => (
                <button
                  key={s.px}
                  type="button"
                  title={s.label}
                  onClick={() => {
                    setTool('pen');
                    setPenSizePx(s.px);
                  }}
                  className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                    penSizePx === s.px && tool === 'pen'
                      ? 'bg-slate-200 text-slate-900'
                      : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <span className={`rounded-full bg-current ${s.dotClass}`} />
                </button>
              ))}
            </div>

            <div className="h-5 w-px bg-slate-200" />

            {/* Undo / Redo / ล้างหน้านี้ */}
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={handleUndo}
                disabled={currentUndoStack.length === 0}
                title="ย้อนกลับ (Ctrl+Z)"
                className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
              >
                <Undo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={currentRedoStack.length === 0}
                title="ทำซ้ำ (Ctrl+Y)"
                className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30"
              >
                <Redo2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleClearPage}
                disabled={currentStrokes.length === 0}
                title="ล้างรอยขีดเขียนหน้านี้"
                className="rounded-full p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ลิ้นชักดู JSON พิกัด (ซ่อนไว้เป็นค่าเริ่มต้น กดปุ่ม </> ด้านบนเพื่อเปิด) */}
      {showJsonDrawer && (
        <aside className="fixed bottom-4 right-4 top-18 z-40 flex w-80 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="text-xs font-bold text-slate-900">
                JSON พิกัดสัดส่วน — หน้า {currentPage}
              </h2>
              <p className="text-[11px] text-slate-500">
                {Math.round(viewportSize.width)} × {Math.round(viewportSize.height)} px •{' '}
                {currentStrokes.length} เส้น
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowJsonDrawer(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <pre className="mt-3 flex-1 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
            {JSON.stringify({ strokes: currentStrokes }, null, 2)}
          </pre>
        </aside>
      )}

      {/* Toast แจ้งเตือนแบบไม่รบกวนสายตา */}
      {toast && (
        <div className="fixed right-4 top-18 z-50 flex items-center gap-2 rounded-xl border bg-white px-3.5 py-2.5 text-xs font-semibold shadow-lg">
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 text-rose-600" />
          )}
          <span className="text-slate-800">{toast.text}</span>
        </div>
      )}
    </div>
  );
}
