'use client';

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  FileText,
  FolderCheck,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import type { UserRole } from '@prisma/client';

interface NotificationItem {
  notification_id: string;
  project_id: string | null;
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

const NOTI_STYLE: Record<
  NotificationItem['noti_type'],
  { icon: React.ReactNode; bg: string }
> = {
  CHAPTER_SUBMITTED: {
    icon: <FileText className="h-4 w-4 text-sky-600" />,
    bg: 'bg-sky-50',
  },
  CHAPTER_REVIEWED: {
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
    bg: 'bg-emerald-50',
  },
  PROJECT_SUBMITTED: {
    icon: <UploadCloud className="h-4 w-4 text-indigo-600" />,
    bg: 'bg-indigo-50',
  },
  PROJECT_APPROVED: {
    icon: <FolderCheck className="h-4 w-4 text-emerald-600" />,
    bg: 'bg-emerald-50',
  },
  REVISION_REQUIRED: {
    icon: <AlertTriangle className="h-4 w-4 text-rose-600" />,
    bg: 'bg-rose-50',
  },
};

function getTargetHref(item: NotificationItem, role: UserRole): string {
  if (item.noti_type === 'CHAPTER_SUBMITTED' || item.noti_type === 'CHAPTER_REVIEWED') {
    return '/reviews';
  }
  if (item.noti_type === 'PROJECT_SUBMITTED') {
    return role === 'ADMIN' ? '/admin/approvals' : '/my-projects';
  }
  if (item.noti_type === 'PROJECT_APPROVED') {
    return item.project_id ? `/projects/${item.project_id}` : '/my-projects';
  }
  // REVISION_REQUIRED: แยกปลายทางระหว่างระบบตรวจรายบทกับคลังโครงงาน
  if (item.title.includes('บท') || item.message.includes('อาจารย์')) {
    return '/reviews';
  }
  return '/my-projects';
}

export default function NotificationBell({ userId, role }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const storageKey = `cpe_noti_seen_${userId}`;

  const subscribeSeenTime = useCallback((onStoreChange: () => void) => {
    window.addEventListener('cpe-noti-seen', onStoreChange);
    window.addEventListener('storage', onStoreChange);
    return () => {
      window.removeEventListener('cpe-noti-seen', onStoreChange);
      window.removeEventListener('storage', onStoreChange);
    };
  }, []);

  const getSeenTimeSnapshot = useCallback(() => {
    const saved = window.localStorage.getItem(storageKey);
    return saved ? Number(saved) || 0 : 0;
  }, [storageKey]);

  const lastSeenTime = useSyncExternalStore(
    subscribeSeenTime,
    getSeenTimeSnapshot,
    () => 0
  );

  const fetchNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.notifications ?? []);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      fetchNotifications();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [fetchNotifications]);

  // ปิดป๊อปอัปเมื่อคลิกพื้นที่อื่น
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
      window.localStorage.setItem(storageKey, String(Date.now()));
      window.dispatchEvent(new Event('cpe-noti-seen'));
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        title="การแจ้งเตือนในระบบ"
        className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl z-50">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-xs font-bold text-slate-900">
              การแจ้งเตือนในระบบ ({items.length})
            </p>
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
          </div>

          <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                ยังไม่มีรายการแจ้งเตือน
              </p>
            ) : (
              items.map((item) => {
                const style = NOTI_STYLE[item.noti_type];
                return (
                  <Link
                    key={item.notification_id}
                    href={getTargetHref(item, role)}
                    onClick={() => setOpen(false)}
                    className="flex items-start gap-3 px-4 py-3 transition hover:bg-slate-50"
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.bg}`}
                    >
                      {style.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {item.message}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {new Date(item.created_at).toLocaleString('th-TH')}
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
