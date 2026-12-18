'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface SimplePdfPreviewProps {
  fileUrl: string;
  fileName: string;
  isImage: boolean;
  isGuest: boolean;
  onClose: () => void;
}

export default function SimplePdfPreview({
  fileUrl,
  fileName,
  isImage,
  isGuest,
  onClose,
}: SimplePdfPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [zoom, setZoom] = useState(1.1);
  const [isLoading, setIsLoading] = useState(!isImage);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isImage) return;
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;

    async function loadPdf() {
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

        const task = pdfjsLib.getDocument({ url: fileUrl, withCredentials: true });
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
          setErrorMsg('ไม่สามารถแสดงตัวอย่างไฟล์ PDF นี้บนเบราว์เซอร์ได้');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    loadPdf();
    return () => {
      cancelled = true;
      if (loadedDoc) void loadedDoc.cleanup();
    };
  }, [fileUrl, isImage]);

  useEffect(() => {
    if (isImage || !pdfDoc || currentPage < 1 || currentPage > totalPages) return;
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
        if (!cancelled) setErrorMsg('เกิดข้อผิดพลาดระหว่างเรนเดอร์หน้าเอกสาร');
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
  }, [pdfDoc, currentPage, totalPages, zoom, isImage]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/80 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{fileName}</p>
          <p className="text-[11px] text-slate-400">
            โหมดดูตัวอย่างออนไลน์ (Preview Only){' '}
            {isGuest ? '• บุคคลทั่วไปไม่สามารถดาวน์โหลดไฟล์ได้' : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isImage && totalPages > 0 && (
            <>
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-1.5 py-1">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded p-1 hover:bg-slate-700 disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[66px] text-center text-xs font-semibold">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded p-1 hover:bg-slate-700 disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                  className="rounded p-1 hover:bg-slate-700"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-[42px] text-center font-mono text-xs">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
                  className="rounded p-1 hover:bg-slate-700"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
            title="ปิดหน้าต่างตัวอย่าง"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        className="flex flex-1 items-start justify-center overflow-auto p-6"
        onContextMenu={(e) => {
          if (isGuest) e.preventDefault();
        }}
      >
        {isLoading ? (
          <div className="my-auto flex items-center gap-2 text-sm text-white">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>กำลังโหลดตัวอย่างเอกสาร...</span>
          </div>
        ) : errorMsg ? (
          <div className="my-auto flex items-center gap-2 rounded-xl bg-rose-950/90 px-4 py-3 text-sm text-rose-200">
            <AlertCircle className="h-5 w-5" />
            <span>{errorMsg}</span>
          </div>
        ) : isImage ? (
          <img
            src={fileUrl}
            alt={fileName}
            draggable={!isGuest}
            className="max-h-[82vh] max-w-full rounded-lg bg-white shadow-2xl"
          />
        ) : (
          <div className="rounded-lg bg-white shadow-2xl">
            <canvas ref={canvasRef} className="block" />
          </div>
        )}
      </div>
    </div>
  );
}
