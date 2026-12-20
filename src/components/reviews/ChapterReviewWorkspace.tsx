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
  MoreHorizontal,
  PenTool,
  Redo2,
  Send,
  Trash2,
  Undo2,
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
];

const PEN_SIZES = [
  { label: 'บาง', px: 2 },
  { label: 'กลาง', px: 4 },
  { label: 'หนา', px: 7 },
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
  const pdfContainerRef = useRef<HTMLElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const activeStrokeRef = useRef<AnnotationStroke | null>(null);
  const isPointerDownRef = useRef<boolean>(false);

  // สถานะเอกสาร PDF
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [zoom, setZoom] = useState(1.2);
  const [pdfContainerWidth, setPdfContainerWidth] = useState(0);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);

  // สถานะเครื่องมือขีดเขียน (เฉพาะ Advisor)
  const [tool, setTool] = useState<'pen' | 'eraser' | null>('pen');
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

  useEffect(() => {
    const container = pdfContainerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      setPdfContainerWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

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

        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale =
          pdfContainerWidth > 0
            ? Math.min(1, pdfContainerWidth / baseViewport.width)
            : 1;
        const viewport = page.getViewport({ scale: zoom * fitScale });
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
  }, [pdfDoc, currentPage, totalPages, zoom, pdfContainerWidth]);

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
    if (!isAdvisor || !tool) return;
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

  const submissionDetails = (
    <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-lg border border-slate-200 bg-white p-3 text-[10px] font-normal text-slate-600 shadow-lg">
      {siblingVersions.length > 1 && (
        <label className="flex items-center justify-between gap-2">
          <span>เวอร์ชันเอกสาร</span>
          <select
            value={submission.submission_id}
            onChange={(event) => router.push(`/reviews/${event.target.value}`)}
            className="max-w-[150px] rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px]"
            title="สลับดูประวัติเวอร์ชันของบทนี้"
          >
            {siblingVersions.map((version) => (
              <option key={version.submission_id} value={version.submission_id}>
                v{version.version_number} — {STATUS_BADGE[version.status].label}
              </option>
            ))}
          </select>
        </label>
      )}
      {!isAdvisor && (
        <>
          <p>
            ผู้ส่ง: <strong className="text-slate-800">{submission.submitter_name}</strong>
          </p>
          <p className="mt-1">โครงงาน: {submission.project_title_th}</p>
          <p className="mt-1">
            ส่งเมื่อ: {new Date(submission.submitted_at).toLocaleString('th-TH')}
          </p>
        </>
      )}
      {submission.student_note && (
        <p className="mt-2 whitespace-pre-line rounded-md bg-slate-50 p-2">
          {submission.student_note}
        </p>
      )}
      <div className="mt-2 border-t border-slate-100 pt-2">
        <p className="mb-1 font-semibold text-slate-700">
          หน้าที่มีรอยขีดเขียน ({annotatedPageNumbers.length})
        </p>
        {annotatedPageNumbers.length === 0 ? (
          <p>ยังไม่มีรอยขีดเขียนบนเอกสารฉบับนี้</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {annotatedPageNumbers.map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                onClick={() => setCurrentPage(pageNum)}
                className={`rounded-md px-2 py-1 font-semibold transition ${
                  currentPage === pageNum
                    ? 'bg-[#1e3a8a] text-white'
                    : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                }`}
              >
                หน้า {pageNum}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100vh-3rem)] flex-col bg-[#eaf0f8] text-slate-900">
      <div className="relative mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 items-start gap-3 px-3 py-4 md:h-[calc(100vh_-_5rem)] md:min-h-0 md:grid-cols-[minmax(0,6fr)_minmax(280px,4fr)] md:grid-rows-[auto_minmax(0,1fr)] md:items-stretch md:gap-x-6 md:gap-y-2 md:px-7">
        <div className="flex min-w-0 flex-col gap-2 md:contents">
          <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 md:col-span-2 md:row-start-1 md:flex-nowrap">
            <div className="flex min-w-0 flex-1 items-center gap-2 lg:max-w-[520px]">
              <Link
                href="/reviews"
                className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 md:px-2 lg:px-2.5"
              >
                <ArrowLeft className="h-3 w-3" />
                <span className="md:hidden lg:inline">ย้อนกลับ</span>
              </Link>

              <div className="min-w-0 flex-1 border-l border-slate-200 pl-2.5">
                <div className="flex items-center gap-1.5">
                  <h1 className="truncate text-[13px] font-bold text-slate-900">
                    {submission.chapter_title} (v{submission.version_number})
                  </h1>
                  {!isAdvisor && (
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-bold ${
                        STATUS_BADGE[currentStatus].className
                      }`}
                    >
                      {STATUS_BADGE[currentStatus].label}
                    </span>
                  )}
                </div>
                <p className="truncate text-[10px] text-slate-500">
                  ตรวจเอกสารรายบท / {submission.file_name}
                </p>
              </div>
            </div>

            {submission.file_exists && (
              <div className="flex shrink-0 items-center gap-0.5 border-l border-slate-200 pl-1.5">
                {totalPages > 1 && (
                  <div className="flex items-center">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      title="หน้าก่อนหน้า"
                      aria-label="หน้าก่อนหน้า"
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-7 text-center text-[10px] font-semibold text-slate-600">
                      {currentPage}/{totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      title="หน้าถัดไป"
                      aria-label="หน้าถัดไป"
                      className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex items-center border-l border-slate-200 pl-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))
                    }
                    title="ย่อเอกสาร"
                    aria-label="ย่อเอกสาร"
                    className="rounded p-1 text-slate-500 hover:bg-slate-100"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    title="พอดีกับความกว้าง"
                    className="min-w-8 text-center font-mono text-[10px] font-bold"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))
                    }
                    title="ขยายเอกสาร"
                    aria-label="ขยายเอกสาร"
                    className="rounded p-1 text-slate-500 hover:bg-slate-100"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>

              </div>
            )}
          {isAdvisor && submission.file_exists && (
            <div
              role="toolbar"
              aria-label="เครื่องมือขีดเขียน"
              className="flex w-fit max-w-full flex-wrap items-center justify-start gap-1.5 bg-transparent p-0 md:shrink-0 md:flex-nowrap md:border-l md:border-slate-200 md:pl-2"
            >
              <div className="inline-flex shrink-0 rounded-lg bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setTool((current) => (current === 'pen' ? null : 'pen'))}
                  aria-pressed={tool === 'pen'}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
                    tool === 'pen'
                      ? 'bg-[#1e3a8a] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>ปากกา</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTool((current) => (current === 'eraser' ? null : 'eraser'))
                  }
                  aria-pressed={tool === 'eraser'}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-md px-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
                    tool === 'eraser'
                      ? 'bg-[#1e3a8a] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-white hover:text-slate-900'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>ยางลบ</span>
                </button>
              </div>

              <div
                role="group"
                aria-label="สีปากกา"
                className="flex shrink-0 items-center gap-1 border-l border-slate-200 pl-2"
              >
                {PEN_COLORS.map((color) => (
                  <button
                    key={color.value}
                    type="button"
                    title={color.label}
                    aria-label={color.label}
                    aria-pressed={penColor === color.value}
                    onClick={() => {
                      setTool('pen');
                      setPenColor(color.value);
                    }}
                    className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-1 ${
                      penColor === color.value ? 'bg-slate-100' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`h-3.5 w-3.5 rounded-full ${
                        penColor === color.value ? 'ring-2 ring-slate-800 ring-offset-1' : ''
                      }`}
                      style={{ backgroundColor: color.value }}
                    />
                  </button>
                ))}
              </div>

              <div
                role="group"
                aria-label="ความหนาของเส้น"
                className="flex shrink-0 items-center gap-1 border-l border-slate-200 pl-2"
              >
                {PEN_SIZES.map((size) => (
                  <button
                    key={size.px}
                    type="button"
                    onClick={() => {
                      setTool('pen');
                      setPenSizePx(size.px);
                    }}
                    title={`ความหนา${size.label}`}
                    aria-label={`ความหนาของปากกา${size.label}`}
                    aria-pressed={penSizePx === size.px}
                    className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
                      penSizePx === size.px
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3.5 rounded-full bg-current"
                      style={{ height: `${size.px}px` }}
                    />
                  </button>
                ))}
              </div>

              <div
                role="group"
                aria-label="การจัดการรอยขีดเขียน"
                className="flex shrink-0 items-center gap-0.5 border-l border-slate-200 pl-1.5"
              >
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={currentUndoStack.length === 0}
                  title="ย้อนกลับ (Ctrl+Z)"
                  aria-label="ย้อนกลับ"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={currentRedoStack.length === 0}
                  title="ทำซ้ำ (Ctrl+Y)"
                  aria-label="ทำซ้ำ"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                >
                  <Redo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => currentStrokes.length > 0 && pushPageStrokes([])}
                  disabled={currentStrokes.length === 0}
                  title="ล้างรอยขีดเขียนหน้านี้"
                  aria-label="ล้างรอยขีดเขียนหน้านี้"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
          </header>

          {/* พื้นที่แสดง PDF.js + Canvas Overlay */}
          <section
            ref={pdfContainerRef}
            className="relative flex min-h-0 flex-1 items-start justify-start overflow-auto rounded-lg px-1 md:col-start-1 md:row-start-2 md:min-h-0 md:max-h-[calc(100vh_-_8rem)]"
          >
          {!submission.file_exists ? (
            <div className="my-auto max-w-md rounded-xl border border-amber-200 bg-white p-8 text-center shadow-sm space-y-2">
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
            <div className="relative mx-auto inline-block w-max shrink-0 rounded-[2px] bg-white shadow-md ring-1 ring-slate-200">
              {isLoadingPdf && (
                <div className="flex h-[min(70vh,420px)] w-[min(100%,420px)] items-center justify-center gap-2 text-xs text-slate-500">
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
                    isAdvisor && tool
                      ? `touch-none ${tool === 'pen' ? 'cursor-crosshair' : 'cursor-cell'}`
                      : 'pointer-events-none'
                  }`}
                />
              )}
            </div>
          )}
          </section>
        </div>

        {/* แผงด้านขวา: ข้อมูลการส่ง + หน้าที่มีรอยขีดเขียน + ฟอร์มประเมินผล (Advisor) / ผลตรวจ (Student) */}
        <aside
          className={`flex flex-col gap-3.5 ${
            isAdvisor && submission.file_exists ? 'md:pt-0' : 'md:pt-6'
          }`}
        >
          {/* แผงประเมินผลสำหรับอาจารย์ที่ปรึกษา (UC-10) */}
          {isAdvisor ? (
            <form
              onSubmit={handleEvaluateSubmit}
              className="order-1 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 md:min-h-[340px]"
            >
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    ประเมินผลการตรวจรายบท
                  </h2>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {submission.chapter_title} / ฉบับที่ {submission.version_number}
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-700">
                  ข้อเสนอแนะถึงนักศึกษา
                </label>
                <textarea
                  value={advisorComment}
                  onChange={(e) => setAdvisorComment(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  placeholder="พิมพ์ข้อเสนอแนะ จุดที่ต้องปรับปรุง หรือคำชมเชย..."
                  className="min-h-[96px] w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs leading-relaxed focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  ผลการประเมิน *
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDecision('APPROVED')}
                    aria-pressed={decision === 'APPROVED'}
                    className={`flex min-h-10 min-w-0 items-center justify-start gap-2 rounded-md border px-2.5 py-1.5 text-left text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-1 ${
                      decision === 'APPROVED'
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                        decision === 'APPROVED' ? 'border-blue-700' : 'border-slate-400'
                      }`}
                    >
                      {decision === 'APPROVED' && (
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-700" />
                      )}
                    </span>
                    <span>อนุมัติผ่าน</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDecision('REVISION_REQUIRED')}
                    aria-pressed={decision === 'REVISION_REQUIRED'}
                    className={`flex min-h-10 min-w-0 items-center justify-start gap-2 rounded-md border px-2.5 py-1.5 text-left text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:ring-offset-1 ${
                      decision === 'REVISION_REQUIRED'
                        ? 'border-rose-500 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                        decision === 'REVISION_REQUIRED'
                          ? 'border-rose-500'
                          : 'border-slate-400'
                      }`}
                    >
                      {decision === 'REVISION_REQUIRED' && (
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                      )}
                    </span>
                    <span>ให้แก้ไข</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[9px] text-slate-400">
                  ระบบจะแจ้งผลตรวจให้นักศึกษาหลังบันทึก
                </p>

                <button
                  type="submit"
                  disabled={isEvaluating || !decision}
                  className="flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-[#1e3a8a] py-2 text-xs font-semibold text-white hover:bg-[#172e6e] disabled:opacity-45"
                >
                  {isEvaluating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>บันทึกผลและแจ้งนักศึกษา</span>
                </button>
              </div>
            </form>
          ) : (
            /* แผงแสดงผลการตรวจสำหรับนักศึกษา (UC-12 Read-Only) */
            <div className="order-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="flex items-center gap-1.5">
                  <MessageSquareText className="h-4 w-4 text-slate-600" />
                  <h2 className="text-sm font-bold text-slate-900">
                    ผลการตรวจจากอาจารย์ที่ปรึกษา (UC-12)
                  </h2>
                </div>
                <details className="relative shrink-0">
                  <summary
                    className="list-none cursor-pointer rounded-md p-1 text-slate-500 hover:bg-slate-100"
                    aria-label="รายละเอียดการส่งและหน้าที่มีหมายเหตุ"
                    title="รายละเอียดเพิ่มเติม"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </summary>
                  {submissionDetails}
                </details>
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
