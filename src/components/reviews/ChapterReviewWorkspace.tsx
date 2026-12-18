'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  FileWarning,
  Loader2,
  MessageSquareText,
  PenTool,
  Redo2,
  Save,
  Send,
  Trash2,
  Undo2,
  XCircle,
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

export interface SiblingVersionItem {
  submission_id: string;
  version_number: number;
  status: 'PENDING' | 'REVISION_REQUIRED' | 'APPROVED';
  submitted_at: string;
}

interface ChapterReviewWorkspaceProps {
  mode: 'advisor' | 'student';
  submission: {
    submission_id: string;
    project_id: string;
    project_title_th: string;
    chapter_title: string;
    version_number: number;
    file_name: string;
    file_exists: boolean;
    student_note: string | null;
    status: 'PENDING' | 'REVISION_REQUIRED' | 'APPROVED';
    advisor_comment: string | null;
    submitter_name: string;
    reviewer_name: string | null;
    submitted_at: string;
    reviewed_at: string | null;
  };
  siblingVersions: SiblingVersionItem[];
}

const PEN_COLORS = [
  { label: 'แดง (จุดแก้ไข)', value: '#ef4444' },
  { label: 'น้ำเงิน (ข้อเสนอแนะ)', value: '#2563eb' },
  { label: 'เขียว (จุดที่ผ่าน)', value: '#16a34a' },
  { label: 'ส้ม (เน้นย้ำ)', value: '#f97316' },
];

const PEN_SIZES = [
  { label: 'บาง', px: 2, dotClass: 'h-1.5 w-1.5' },
  { label: 'กลาง', px: 4, dotClass: 'h-2.5 w-2.5' },
  { label: 'หนา', px: 7, dotClass: 'h-3.5 w-3.5' },
];

const STATUS_BADGE: Record<
  'PENDING' | 'REVISION_REQUIRED' | 'APPROVED',
  { label: string; className: string }
> = {
  PENDING: { label: 'รออาจารย์ตรวจ', className: 'bg-amber-100 text-amber-800' },
  REVISION_REQUIRED: {
    label: 'ให้แก้ไขส่งใหม่',
    className: 'bg-rose-100 text-rose-700',
  },
  APPROVED: { label: 'อนุมัติผ่านแล้ว', className: 'bg-emerald-100 text-emerald-700' },
};

export default function ChapterReviewWorkspace({
  mode,
  submission,
  siblingVersions,
}: ChapterReviewWorkspaceProps) {
  const router = useRouter();
  const isAdvisor = mode === 'advisor';

  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const activeStrokeRef = useRef<AnnotationStroke | null>(null);
  const isPointerDownRef = useRef<boolean>(false);

  // สถานะเอกสาร PDF
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [zoom, setZoom] = useState(1.15);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);

  // สถานะเครื่องมือขีดเขียน (เฉพาะ Advisor)
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [penColor, setPenColor] = useState('#ef4444');
  const [penSizePx, setPenSizePx] = useState(4);

  // ข้อมูลรอยขีดเขียนและ Undo/Redo แยกตามหน้า
  const [pagesData, setPagesData] = useState<Record<number, PageAnnotationData>>({});
  const [undoStacks, setUndoStacks] = useState<Record<number, AnnotationStroke[][]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<number, AnnotationStroke[][]>>({});
  const [dirtyPages, setDirtyPages] = useState<Record<number, boolean>>({});
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  // สถานะการประเมินผล (UC-10)
  const [currentStatus, setCurrentStatus] = useState(submission.status);
  const [decision, setDecision] = useState<'APPROVED' | 'REVISION_REQUIRED' | ''>(
    submission.status === 'PENDING' ? '' : submission.status
  );
  const [advisorComment, setAdvisorComment] = useState(submission.advisor_comment ?? '');
  const [isEvaluating, setIsEvaluating] = useState(false);

  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const currentStrokes = useMemo(
    () => pagesData[currentPage]?.strokes ?? [],
    [pagesData, currentPage]
  );
  const currentUndoStack = useMemo(
    () => undoStacks[currentPage] ?? [],
    [undoStacks, currentPage]
  );
  const currentRedoStack = useMemo(
    () => redoStacks[currentPage] ?? [],
    [redoStacks, currentPage]
  );
  const dirtyPageNumbers = useMemo(
    () =>
      Object.entries(dirtyPages)
        .filter(([, isDirty]) => isDirty)
        .map(([p]) => Number(p)),
    [dirtyPages]
  );
  const hasUnsavedChanges = dirtyPageNumbers.length > 0;

  // รายการเลขหน้าทั้งหมดที่มีรอยขีดเขียน (สำหรับปุ่มลัดกระโดดไปหน้านั้น)
  const annotatedPageNumbers = useMemo(
    () =>
      Object.entries(pagesData)
        .filter(([, data]) => (data?.strokes?.length ?? 0) > 0)
        .map(([p]) => Number(p))
        .sort((a, b) => a - b),
    [pagesData]
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // UC-11 Exceptional Flow 1: แจ้งเตือนก่อนปิดหน้าต่างหากยังมีเส้นที่ยังไม่บันทึก
  useEffect(() => {
    if (!isAdvisor) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isAdvisor, hasUnsavedChanges]);

  // ---------------------------------------------------------------------------
  // 1. โหลดข้อมูลรอยขีดเขียน JSON จาก API ที่มี RBAC
  // ---------------------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    async function loadAnnotations() {
      try {
        const res = await fetch(
          `/api/reviews/submissions/${submission.submission_id}/annotations`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setPagesData(data.pages ?? {});
          setDirtyPages({});
        }
      } catch {
        if (!cancelled) {
          setToast({
            type: 'error',
            text: 'ไม่สามารถโหลดข้อมูลรอยขีดเขียนได้ กรุณารีเฟรชหน้าจอ',
          });
        }
      }
    }
    loadAnnotations();
    return () => {
      cancelled = true;
    };
  }, [submission.submission_id]);

  // ---------------------------------------------------------------------------
  // 2. สตรีมและโหลดไฟล์ PDF ด้วย PDF.js ผ่าน API ที่ตรวจสิทธิ์ RBAC
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!submission.file_exists) return;
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    async function loadPdf() {
      setIsLoadingPdf(true);
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const task = pdfjsLib.getDocument({
          url: `/api/reviews/submissions/${submission.submission_id}/file`,
          withCredentials: true,
        });
        loadedDoc = await task.promise;
        if (cancelled) {
          await loadedDoc.cleanup();
          return;
        }
        setPdfDoc(loadedDoc);
        setTotalPages(loadedDoc.numPages);
        setCurrentPage(1);
      } catch {
        if (!cancelled) {
          setPdfDoc(null);
          setToast({
            type: 'error',
            text: 'ไม่สามารถเปิดแสดงผลไฟล์ PDF นี้ได้ กรุณาตรวจสอบไฟล์หรือแจ้งนักศึกษาอัปโหลดใหม่',
          });
        }
      } finally {
        if (!cancelled) setIsLoadingPdf(false);
      }
    }

    loadPdf();
    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      if (loadedDoc) void loadedDoc.cleanup();
    };
  }, [submission.submission_id, submission.file_exists]);

  // ---------------------------------------------------------------------------
  // 3. วาดเส้นขีดเขียนแบบ Quadratic Bézier จากพิกัดสัดส่วน [0, 1]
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

    async function renderPage() {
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

        const task = page.render({ canvas: pdfCanvas, canvasContext: ctx, viewport });
        renderTaskRef.current = task;
        await task.promise;
        if (cancelled) return;

        setViewportSize({ width: viewport.width, height: viewport.height });
      } catch (err) {
        if (err instanceof Error && err.name === 'RenderingCancelledException') return;
        if (!cancelled) {
          setToast({ type: 'error', text: 'เกิดข้อผิดพลาดระหว่างเรนเดอร์หน้าเอกสาร PDF' });
        }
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
  }, [pdfDoc, currentPage, totalPages, zoom]);

  useEffect(() => {
    redrawAnnotationCanvas(currentStrokes, viewportSize.width, viewportSize.height);
  }, [currentStrokes, viewportSize.width, viewportSize.height, redrawAnnotationCanvas]);

  // ---------------------------------------------------------------------------
  // 5. Pointer Events ขีดเขียน/ลบ (ทำงานเฉพาะโหมด Advisor เท่านั้น)
  // ---------------------------------------------------------------------------
  const pushPageStrokes = useCallback(
    (nextStrokes: AnnotationStroke[]) => {
      setUndoStacks((prev) => ({
        ...prev,
        [currentPage]: [...(prev[currentPage] ?? []), currentStrokes],
      }));
      setRedoStacks((prev) => ({ ...prev, [currentPage]: [] }));
      setPagesData((prev) => ({ ...prev, [currentPage]: { strokes: nextStrokes } }));
      setDirtyPages((prev) => ({ ...prev, [currentPage]: true }));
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

  const eraseAt = (xLocal: number, yLocal: number, width: number, height: number) => {
    const hitRadius = 12;
    const remaining = currentStrokes.filter((stroke) => {
      if (stroke.points.length === 1) {
        const p = denormalizePoint(stroke.points[0], width, height);
        return Math.hypot(xLocal - p.x, yLocal - p.y) > hitRadius;
      }
      for (let i = 0; i < stroke.points.length - 1; i++) {
        const p1 = denormalizePoint(stroke.points[i], width, height);
        const p2 = denormalizePoint(stroke.points[i + 1], width, height);
        if (distanceToSegment(xLocal, yLocal, p1.x, p1.y, p2.x, p2.y) <= hitRadius) {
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
    if (!isAdvisor) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const coords = getLocalCoords(e);
    if (!coords) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    isPointerDownRef.current = true;

    if (tool === 'eraser') {
      eraseAt(coords.xLocal, coords.yLocal, coords.width, coords.height);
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
    if (!isAdvisor || !isPointerDownRef.current) return;
    const coords = getLocalCoords(e);
    if (!coords) return;

    if (tool === 'eraser') {
      eraseAt(coords.xLocal, coords.yLocal, coords.width, coords.height);
      return;
    }

    const active = activeStrokeRef.current;
    if (!active) return;

    const nextPoint = normalizePoint(coords.xLocal, coords.yLocal, coords.width, coords.height);
    const last = active.points[active.points.length - 1];
    if (Math.hypot(nextPoint[0] - last[0], nextPoint[1] - last[1]) < 0.002) return;

    active.points.push(nextPoint);
    redrawAnnotationCanvas(currentStrokes, coords.width, coords.height, active);
  };

  const handlePointerUp = () => {
    if (!isAdvisor || !isPointerDownRef.current) return;
    isPointerDownRef.current = false;

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished && finished.points.length > 0) {
      pushPageStrokes([...currentStrokes, finished]);
    }
  };

  // ---------------------------------------------------------------------------
  // 6. Undo / Redo / บันทึกรอยขีดเขียนแบบร่าง / บันทึกผลการตรวจประเมิน (UC-10)
  // ---------------------------------------------------------------------------
  const handleUndo = useCallback(() => {
    if (!isAdvisor || currentUndoStack.length === 0) return;
    const previous = currentUndoStack[currentUndoStack.length - 1];
    setUndoStacks((prev) => ({
      ...prev,
      [currentPage]: currentUndoStack.slice(0, -1),
    }));
    setRedoStacks((prev) => ({
      ...prev,
      [currentPage]: [...currentRedoStack, currentStrokes],
    }));
    setPagesData((prev) => ({ ...prev, [currentPage]: { strokes: previous } }));
    setDirtyPages((prev) => ({ ...prev, [currentPage]: true }));
  }, [isAdvisor, currentPage, currentRedoStack, currentStrokes, currentUndoStack]);

  const handleRedo = useCallback(() => {
    if (!isAdvisor || currentRedoStack.length === 0) return;
    const next = currentRedoStack[currentRedoStack.length - 1];
    setRedoStacks((prev) => ({
      ...prev,
      [currentPage]: currentRedoStack.slice(0, -1),
    }));
    setUndoStacks((prev) => ({
      ...prev,
      [currentPage]: [...currentUndoStack, currentStrokes],
    }));
    setPagesData((prev) => ({ ...prev, [currentPage]: { strokes: next } }));
    setDirtyPages((prev) => ({ ...prev, [currentPage]: true }));
  }, [isAdvisor, currentPage, currentRedoStack, currentStrokes, currentUndoStack]);

  // บันทึกทุกหน้าที่มีการแก้ไขลง MySQL (ใช้ทั้งตอนกด "บันทึกรอยขีดเขียน" และตอนกด "บันทึกผลการตรวจ")
  const saveAllDirtyAnnotations = useCallback(async (): Promise<boolean> => {
    if (!isAdvisor || dirtyPageNumbers.length === 0) return true;

    const payloadPages = dirtyPageNumbers.map((pageNum) => ({
      pageNumber: pageNum,
      annotationData: { strokes: pagesData[pageNum]?.strokes ?? [] },
    }));

    const res = await fetch(
      `/api/reviews/submissions/${submission.submission_id}/annotations`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pages: payloadPages }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      setToast({
        type: 'error',
        text: data.error || 'ไม่สามารถบันทึกรอยขีดเขียนได้ กรุณาลองใหม่',
      });
      return false;
    }

    setDirtyPages({});
    return true;
  }, [isAdvisor, dirtyPageNumbers, pagesData, submission.submission_id]);

  const handleSaveDraftClick = useCallback(async () => {
    if (!isAdvisor || isSavingDraft) return;
    if (!hasUnsavedChanges) {
      setToast({ type: 'success', text: 'รอยขีดเขียนทุกหน้าถูกบันทึกไว้แล้ว' });
      return;
    }
    setIsSavingDraft(true);
    try {
      const ok = await saveAllDirtyAnnotations();
      if (ok) {
        setToast({ type: 'success', text: 'บันทึกรอยขีดเขียนลงฐานข้อมูลเรียบร้อยแล้ว' });
      }
    } finally {
      setIsSavingDraft(false);
    }
  }, [isAdvisor, isSavingDraft, hasUnsavedChanges, saveAllDirtyAnnotations]);

  // คีย์ลัด Ctrl+Z, Ctrl+Y, Ctrl+S สำหรับอาจารย์
  useEffect(() => {
    if (!isAdvisor) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const targetTag = (e.target as HTMLElement)?.tagName;
      if (targetTag === 'TEXTAREA' || targetTag === 'INPUT') return;

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        handleRedo();
      } else if (key === 's') {
        e.preventDefault();
        handleSaveDraftClick();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAdvisor, handleUndo, handleRedo, handleSaveDraftClick]);

  // บันทึกผลการตรวจประเมิน (UC-10): บันทึกรอยขีดเขียนที่ค้างอยู่ก่อน -> แล้วส่งผลประเมิน + แจ้งเตือน นศ.
  const handleEvaluateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdvisor) return;

    if (!decision) {
      setToast({
        type: 'error',
        text: 'กรุณาเลือกผลการตรวจประเมิน (อนุมัติผ่าน หรือ ให้แก้ไขส่งใหม่)',
      });
      return;
    }

    setIsEvaluating(true);
    try {
      const annotationsOk = await saveAllDirtyAnnotations();
      if (!annotationsOk) return;

      const res = await fetch(
        `/api/reviews/submissions/${submission.submission_id}/evaluate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: decision,
            advisor_comment: advisorComment,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setToast({
          type: 'error',
          text: data.error || 'บันทึกผลการตรวจไม่สำเร็จ',
        });
        return;
      }

      setCurrentStatus(data.submission.status);
      setToast({ type: 'success', text: data.message });
      router.refresh();
    } catch {
      setToast({
        type: 'error',
        text: 'การเชื่อมต่อขัดข้อง ไม่สามารถบันทึกผลการตรวจได้',
      });
    } finally {
      setIsEvaluating(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col bg-slate-100 text-slate-900">
      {/* แถบหัวเรื่องและควบคุมหน้า PDF */}
      <header className="sticky top-16 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 max-w-[1600px]">
          {/* ซ้าย: ปุ่มกลับ + ชื่อบท + สลับเวอร์ชัน */}
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/reviews"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>กลับ</span>
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-sm font-bold text-slate-900">
                  {submission.chapter_title} (v{submission.version_number})
                </h1>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    STATUS_BADGE[currentStatus].className
                  }`}
                >
                  {STATUS_BADGE[currentStatus].label}
                </span>
                {!isAdvisor && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    โหมดอ่านอย่างเดียว (Read-Only)
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-slate-500">
                {submission.project_title_th} • ไฟล์: {submission.file_name}
              </p>
            </div>
          </div>

          {/* กลาง: สลับเวอร์ชัน + เปลี่ยนหน้า + ซูม */}
          <div className="flex flex-wrap items-center gap-2">
            {siblingVersions.length > 1 && (
              <select
                value={submission.submission_id}
                onChange={(e) => router.push(`/reviews/${e.target.value}`)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700"
                title="สลับดูประวัติเวอร์ชันของบทนี้"
              >
                {siblingVersions.map((v) => (
                  <option key={v.submission_id} value={v.submission_id}>
                    เวอร์ชัน v{v.version_number} ({STATUS_BADGE[v.status].label})
                  </option>
                ))}
              </select>
            )}

            {submission.file_exists && (
              <>
                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="rounded p-1 text-slate-600 hover:bg-white disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="min-w-[66px] text-center text-xs font-bold">
                    {totalPages > 0 ? `${currentPage} / ${totalPages}` : '—'}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded p-1 text-slate-600 hover:bg-white disabled:opacity-35"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))
                    }
                    className="rounded p-1 text-slate-600 hover:bg-white"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1.15)}
                    className="min-w-[44px] text-center font-mono text-xs font-bold"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))
                    }
                    className="rounded p-1 text-slate-600 hover:bg-white"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                </div>
              </>
            )}

            {isAdvisor && submission.file_exists && (
              <button
                type="button"
                onClick={handleSaveDraftClick}
                disabled={isSavingDraft}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {isSavingDraft ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>
                  {hasUnsavedChanges
                    ? `บันทึกรอยขีดเขียน (${dirtyPageNumbers.length} หน้า)*`
                    : 'บันทึกรอยขีดเขียนแล้ว'}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* โครงสร้างหลัก 2 คอลัมน์: ซ้ายแสดง PDF + Canvas Overlay / ขวาแสดงแผงประเมินและข้อเสนอแนะ */}
      <div className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
        {/* พื้นที่แสดง PDF.js + Canvas Overlay */}
        <section className="relative flex flex-col items-center overflow-auto rounded-2xl border border-slate-200 bg-slate-200/70 px-4 pb-24 pt-5 lg:col-span-8 xl:col-span-9">
          {!submission.file_exists ? (
            <div className="my-auto max-w-md rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm space-y-2">
              <FileWarning className="mx-auto h-10 w-10 text-amber-600" />
              <h2 className="text-base font-bold text-slate-900">
                ไม่พบไฟล์ PDF ต้นฉบับใน Private Storage
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                ไฟล์ <code>{submission.file_name}</code> อาจเป็นข้อมูลตัวอย่างจากการ Seed
                ที่ยังไม่ได้อัปโหลดไฟล์จริง กรุณาให้นักศึกษาส่งไฟล์ PDF ใหม่ผ่านเมนู{' '}
                <strong>ส่งเอกสารรายบท (UC-09)</strong> ครับ
              </p>
            </div>
          ) : (
            <div className="relative inline-block overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-slate-200">
              {isLoadingPdf && (
                <div className="flex h-[560px] w-[420px] items-center justify-center gap-2 text-sm text-slate-500">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>กำลังสตรีมและแสดงผลไฟล์ PDF...</span>
                </div>
              )}

              <canvas ref={pdfCanvasRef} className="block" />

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
                  className={`absolute left-0 top-0 ${
                    isAdvisor
                      ? `touch-none ${tool === 'pen' ? 'cursor-crosshair' : 'cursor-cell'}`
                      : 'pointer-events-none'
                  }`}
                />
              )}
            </div>
          )}

          {/* แถบเครื่องมือขีดเขียนลอยด้านล่าง (เฉพาะโหมด Advisor — UC-11) */}
          {isAdvisor && submission.file_exists && (
            <div className="fixed bottom-5 left-1/2 z-30 -translate-x-1/2 lg:left-[38%]">
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-3 py-2 shadow-xl backdrop-blur">
                <div className="inline-flex rounded-full bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setTool('pen')}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                      tool === 'pen'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">ปากกา</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTool('eraser')}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${
                      tool === 'eraser'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">ยางลบ</span>
                  </button>
                </div>

                <div className="h-5 w-px bg-slate-200" />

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
                      className={`flex h-7 w-7 items-center justify-center rounded-full ${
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

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={currentUndoStack.length === 0}
                    title="ย้อนกลับ (Ctrl+Z)"
                    className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <Undo2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={currentRedoStack.length === 0}
                    title="ทำซ้ำ (Ctrl+Y)"
                    className="rounded-full p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                  >
                    <Redo2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => currentStrokes.length > 0 && pushPageStrokes([])}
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
        </section>

        {/* แผงด้านขวา: ข้อมูลการส่ง + หน้าที่มีรอยขีดเขียน + ฟอร์มประเมินผล (Advisor) / ผลตรวจ (Student) */}
        <aside className="space-y-4 lg:col-span-4 xl:col-span-3">
          {/* ข้อมูลจากนักศึกษา */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2 text-xs">
            <p className="font-bold text-slate-900">ข้อมูลการส่งตรวจ</p>
            <p className="text-slate-600">
              ผู้ส่ง: <strong className="text-slate-800">{submission.submitter_name}</strong>
            </p>
            <p className="text-slate-500">
              ส่งเมื่อ: {new Date(submission.submitted_at).toLocaleString('th-TH')}
            </p>
            {submission.student_note && (
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700">
                <p className="font-semibold text-slate-800">ข้อความจากนักศึกษา:</p>
                <p className="mt-0.5">{submission.student_note}</p>
              </div>
            )}
          </div>

          {/* ปุ่มลัดกระโดดไปยังหน้าที่มีรอยขีดเขียน */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            <p className="text-xs font-bold text-slate-900">
              หน้าที่มีรอยขีดเขียน ({annotatedPageNumbers.length} หน้า)
            </p>
            {annotatedPageNumbers.length === 0 ? (
              <p className="text-xs text-slate-500">ยังไม่มีรอยขีดเขียนบนเอกสารฉบับนี้</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {annotatedPageNumbers.map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      currentPage === pageNum
                        ? 'bg-indigo-600 text-white'
                        : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                    }`}
                  >
                    หน้า {pageNum}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* แผงประเมินผลสำหรับอาจารย์ที่ปรึกษา (UC-10) */}
          {isAdvisor ? (
            <form
              onSubmit={handleEvaluateSubmit}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <MessageSquareText className="h-4 w-4 text-slate-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  ประเมินผลการตรวจรายบท (UC-10)
                </h2>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  ข้อเสนอแนะภาพรวมถึงนักศึกษา
                </label>
                <textarea
                  value={advisorComment}
                  onChange={(e) => setAdvisorComment(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="พิมพ์ข้อเสนอแนะ จุดที่ต้องปรับปรุง หรือคำชมเชย..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs leading-relaxed"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  เลือกผลการตรวจประเมิน *
                </p>

                <button
                  type="button"
                  onClick={() => setDecision('APPROVED')}
                  className={`flex w-full items-center gap-2 rounded-xl border p-3 text-left text-xs font-semibold transition ${
                    decision === 'APPROVED'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <div>
                    <p>อนุมัติผ่าน (Approved)</p>
                    <p className="text-[11px] font-normal text-slate-500">
                      บทนี้ผ่านแล้ว นักศึกษาสามารถทำบทต่อไปได้
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setDecision('REVISION_REQUIRED')}
                  className={`flex w-full items-center gap-2 rounded-xl border p-3 text-left text-xs font-semibold transition ${
                    decision === 'REVISION_REQUIRED'
                      ? 'border-rose-600 bg-rose-50 text-rose-900 ring-1 ring-rose-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <XCircle className="h-4 w-4 text-rose-600" />
                  <div>
                    <p>ให้แก้ไขส่งใหม่ (Revision Required)</p>
                    <p className="text-[11px] font-normal text-slate-500">
                      ส่งกลับให้นักศึกษาปรับปรุงแล้วส่งเป็นเวอร์ชันถัดไป
                    </p>
                  </div>
                </button>
              </div>

              <button
                type="submit"
                disabled={isEvaluating || !decision}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-45"
              >
                {isEvaluating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>บันทึกผลการตรวจและแจ้งเตือนนักศึกษา</span>
              </button>
            </form>
          ) : (
            /* แผงแสดงผลการตรวจสำหรับนักศึกษา (UC-12 Read-Only) */
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <MessageSquareText className="h-4 w-4 text-slate-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  ผลการตรวจจากอาจารย์ที่ปรึกษา (UC-12)
                </h2>
              </div>

              <div
                className={`flex items-center gap-2 rounded-xl p-3 text-xs font-bold ${
                  STATUS_BADGE[currentStatus].className
                }`}
              >
                {currentStatus === 'APPROVED' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : currentStatus === 'REVISION_REQUIRED' ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : (
                  <Clock className="h-4 w-4" />
                )}
                <span>สถานะ: {STATUS_BADGE[currentStatus].label}</span>
              </div>

              {submission.reviewer_name && (
                <p className="text-xs text-slate-600">
                  ตรวจโดย: <strong>{submission.reviewer_name}</strong>
                  {submission.reviewed_at && (
                    <span className="block text-[11px] text-slate-400">
                      เมื่อ {new Date(submission.reviewed_at).toLocaleString('th-TH')}
                    </span>
                  )}
                </p>
              )}

              <div className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                <p className="mb-1 font-bold text-slate-900">ข้อเสนอแนะภาพรวม:</p>
                <p className="whitespace-pre-line">
                  {submission.advisor_comment || 'ยังไม่มีข้อความข้อเสนอแนะในรอบนี้'}
                </p>
              </div>

              {currentStatus === 'REVISION_REQUIRED' && (
                <Link
                  href="/reviews"
                  className="block w-full rounded-xl bg-rose-600 py-2 text-center text-xs font-semibold text-white hover:bg-rose-700"
                >
                  กลับไปส่งฉบับแก้ไข (เวอร์ชันถัดไป)
                </Link>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Toast แจ้งเตือน */}
      {toast && (
        <div className="fixed right-4 top-20 z-50 flex max-w-md items-center gap-2 rounded-xl border bg-white px-4 py-3 text-xs font-semibold shadow-xl">
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span className="text-slate-800">{toast.text}</span>
        </div>
      )}
    </div>
  );
}
