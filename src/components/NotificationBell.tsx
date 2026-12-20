'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  FilePenLine,
  FolderCheck,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import type { UserRole } from '@prisma/client';

interface NotificationItem {
  notification_id: string;
  project_id: string | null;
  project_title: string | null;
  project_status: string | null;
  title: string;
  message: string;
  noti_type:
    | 'CHAPTER_SUBMITTED'
    | 'CHAPTER_REVIEWED'
    | 'PROJECT_SUBMITTED'
    | 'PROJECT_APPROVED'
    | 'REVISION_REQUIRED';
  created_at: string;
}

interface NotificationBellProps {
  userId: string;
  role: UserRole;
}

const NOTI_META: Record<
  NotificationItem['noti_type'],
  { label: string; icon: React.ReactNode; badgeClass: string; iconBg: string }
> = {
  CHAPTER_SUBMITTED: {
    label: 'เอกสารตรวจรายบท',
    icon: <FilePenLine className="h-4 w-4 text-[#1e3a8a]" />,
    badgeClass: 'bg-indigo-50 text-[#1e3a8a]',
    iconBg: 'bg-indigo-50',
  },
  CHAPTER_REVIEWED: {
    label: 'ผ่านการตรวจรายบท',
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
    badgeClass: 'bg-emerald-50 text-emerald-700',
    iconBg: 'bg-emerald-50',
  },
  PROJECT_SUBMITTED: {
    label: 'คำขออนุมัติขึ้นคลัง',
    icon: <UploadCloud className="h-4 w-4 text-blue-600" />,
    badgeClass: 'bg-blue-50 text-blue-700',
    iconBg: 'bg-blue-50',
  },
  PROJECT_APPROVED: {
    label: 'เผยแพร่ขึ้นคลังแล้ว',
    icon: <FolderCheck className="h-4 w-4 text-emerald-600" />,
    badgeClass: 'bg-emerald-50 text-emerald-700',
    iconBg: 'bg-emerald-50',
  },
  REVISION_REQUIRED: {
    label: 'ต้องแก้ไขส่งใหม่',
    icon: <AlertTriangle className="h-4 w-4 text-rose-600" />,
    badgeClass: 'bg-rose-50 text-rose-700',
    iconBg: 'bg-rose-50',
  },
};

function getTargetHref(item: NotificationItem, role: UserRole): string {
  if (item.noti_type === 'CHAPTER_SUBMITTED' || item.noti_type === 'CHAPTER_REVIEWED') {
    return item.project_id ? `/reviews/project/${item.project_id}` : '/reviews';
  }
  if (item.noti_type === 'PROJECT_SUBMITTED') {
    return role === 'ADMIN' ? '/admin/approvals' : '/my-projects';
  }
  if (item.noti_type === 'PROJECT_APPROVED') {
    return item.project_id ? `/projects/${item.project_id}` : '/my-projects';
  }
  if (item.title.includes('บท') || item.message.includes('อาจารย์')) {
    return item.project_id ? `/reviews/project/${item.project_id}` : '/reviews';
  }
  return '/my-projects';
}

export default function NotificationBell({ userId, role }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [lastSeenTime, setLastSeenTime] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const storageKey = `cpe_noti_seen_${userId}`;

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      setIsLoading(true);
      const saved = window.localStorage.getItem(storageKey);
      if (saved) setLastSeenTime(Number(saved) || 0);
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.notifications ?? []);
    } finally {
      setIsLoading(false);
    }
  }, [storageKey]);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const unreadCount = items.filter(
    (n) => new Date(n.created_at).getTime() > lastSeenTime
  ).length;

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      fetchNotifications();
      const now = Date.now();
      setLastSeenTime(now);
      window.localStorage.setItem(storageKey, String(now));
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        title="การแจ้งเตือน"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-slate-50 text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-[#1e3a8a]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
            <span className="text-xs font-bold text-slate-800">
              การแจ้งเตือน ({items.length})
            </span>
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
          </div>

          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-10 text-center text-xs text-slate-400">
                ยังไม่มีรายการแจ้งเตือน
              </p>
            ) : (
              items.map((item) => {
                const meta = NOTI_META[item.noti_type];
                return (
                  <Link
                    key={item.notification_id}
                    href={getTargetHref(item, role)}
                    onClick={() => setOpen(false)}
                    className="flex items-start gap-3 px-4 py-3 transition hover:bg-indigo-50/40"
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${meta.iconBg}`}
                    >
                      {meta.icon}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10.5px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-400">
                          {new Date(item.created_at).toLocaleDateString('th-TH')}
                        </span>
                      </div>

                      {item.project_title && (
                        <p className="truncate text-xs font-bold text-slate-900">
                          {item.project_title}
                        </p>
                      )}

                      <p className="line-clamp-2 text-[11.5px] text-slate-500">
                        {item.title}
                      </p>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
