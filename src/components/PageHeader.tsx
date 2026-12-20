import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  backHref?: string;
  backLabel?: string;
  actions?: React.ReactNode;
}

/**
 * แถบหัวหน้ามาตรฐานสีขาว (Page Header Band)
 * ใช้แนวขอบ max-w-6xl ตรงกับ Navbar และเนื้อหาด้านล่างทุกหน้า เพื่อให้ทั้งเว็บเป็นสัดส่วนเดียวกัน
 */
export default function PageHeader({
  title,
  description,
  eyebrow,
  backHref,
  backLabel = 'ย้อนกลับ',
  actions,
}: PageHeaderProps) {
  return (
    <div className="border-b border-slate-200/80 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {backHref && (
          <Link
            href={backHref}
            className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-blue-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </Link>
        )}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1">
            {eyebrow && (
              <p className="font-mono text-xs font-semibold tracking-wider text-blue-600">
                {eyebrow}
              </p>
            )}
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {title}
            </h1>
            {description && (
              <p className="text-sm text-slate-500">{description}</p>
            )}
          </div>

          {actions && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {actions}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
