'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Download,
  Eye,
  FileImage,
  FileText,
  History,
  Lock,
  Presentation,
} from 'lucide-react';
import SimplePdfPreview from '@/components/projects/SimplePdfPreview';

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

interface ProjectDetailClientProps {
  projectId: string;
  isLoggedIn: boolean;
  files: ProjectFileView[];
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export default function ProjectDetailClient({
  projectId,
  isLoggedIn,
  files,
}: ProjectDetailClientProps) {
  const [previewFile, setPreviewFile] = useState<ProjectFileView | null>(null);

  const reportVersions = files
    .filter((f) => f.file_type === 'REPORT')
    .sort((a, b) => b.version_number - a.version_number);

  const latestReport = reportVersions.find((f) => f.is_latest) ?? reportVersions[0] ?? null;
  const latestPoster = files.find((f) => f.file_type === 'POSTER') ?? null;
  const latestPresentation = files.find((f) => f.file_type === 'PRESENTATION') ?? null;

  const mainDocs = [
    {
      title: 'เล่มรายงานฉบับสมบูรณ์',
      subtitle: latestReport ? `เวอร์ชันล่าสุด (v${latestReport.version_number})` : 'ไม่มีไฟล์',
      icon: <FileText className="h-5 w-5 text-indigo-600" />,
      file: latestReport,
    },
    {
      title: 'โปสเตอร์โครงงาน',
      subtitle: 'Poster',
      icon: <FileImage className="h-5 w-5 text-emerald-600" />,
      file: latestPoster,
    },
    {
      title: 'ไฟล์นำเสนอ (สไลด์)',
      subtitle: 'Presentation',
      icon: <Presentation className="h-5 w-5 text-amber-600" />,
      file: latestPresentation,
    },
  ];

  const isImageFile = (fileName: string) => {
    const lower = fileName.toLowerCase();
    return lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg');
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">
            ไฟล์เอกสารโครงงาน (ครบทั้ง 3 ประเภท)
          </h2>
          {!isLoggedIn && (
            <Link
              href={`/login?next=/projects/${projectId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>เข้าสู่ระบบเพื่อดาวน์โหลดไฟล์</span>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {mainDocs.map((doc) => (
            <div
              key={doc.title}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  {doc.icon}
                  <div>
                    <p className="text-sm font-bold text-slate-900">{doc.title}</p>
                    <p className="text-[11px] text-slate-500">{doc.subtitle}</p>
                  </div>
                </div>
                {doc.file && (
                  <p className="mt-2 truncate text-xs text-slate-600">
                    {doc.file.file_name} ({formatSize(doc.file.file_size)})
                  </p>
                )}
              </div>

              {doc.file ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewFile(doc.file)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>ดูตัวอย่าง</span>
                  </button>

                  {isLoggedIn ? (
                    <a
                      href={`/api/projects/files/${doc.file.file_id}?mode=download`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>ดาวน์โหลด</span>
                    </a>
                  ) : (
                    <span
                      title="กรุณาเข้าสู่ระบบก่อนดาวน์โหลด"
                      className="inline-flex flex-1 cursor-not-allowed items-center justify-center gap-1 rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>สงวนสิทธิ์</span>
                    </span>
                  )}
                </div>
              ) : (
                <p className="mt-4 text-xs text-slate-400">ยังไม่มีไฟล์ที่เผยแพร่</p>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <History className="h-4 w-4 text-slate-500" />
          <h2 className="text-base font-bold text-slate-900">
            ประวัติการแก้ไขเล่มรายงาน (Revision History)
          </h2>
        </div>

        {reportVersions.length === 0 ? (
          <p className="text-sm text-slate-500">ยังไม่มีประวัติเล่มรายงาน</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">เวอร์ชัน</th>
                  <th className="px-3 py-2.5">ชื่อไฟล์</th>
                  <th className="px-3 py-2.5">หมายเหตุการแก้ไข</th>
                  <th className="px-3 py-2.5">วันที่อัปโหลด</th>
                  <th className="px-3 py-2.5 text-right">การดำเนินการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportVersions.map((ver) => (
                  <tr key={ver.file_id}>
                    <td className="px-3 py-2.5 font-mono text-xs font-bold">
                      v{ver.version_number}
                      {ver.is_latest && (
                        <span className="ml-1.5 rounded-full bg-emerald-50 px-2 py-0.5 font-sans text-[10px] text-emerald-700">
                          ล่าสุด
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-700">
                      {ver.file_name} ({formatSize(ver.file_size)})
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">
                      {ver.change_note || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500">
                      {new Date(ver.uploaded_at).toLocaleString('th-TH')}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(ver)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Preview</span>
                        </button>
                        {isLoggedIn && (
                          <a
                            href={`/api/projects/files/${ver.file_id}?mode=download`}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>โหลด</span>
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {previewFile && (
        <SimplePdfPreview
          fileUrl={`/api/projects/files/${previewFile.file_id}?mode=preview`}
          fileName={previewFile.file_name}
          isImage={isImageFile(previewFile.file_name)}
          isGuest={!isLoggedIn}
          onClose={() => setPreviewFile(null)}
        />
      )}
    </div>
  );
}
