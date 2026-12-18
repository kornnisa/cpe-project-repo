'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  FilePenLine,
  FolderOpen,
  LogIn,
  LogOut,
  ShieldCheck,
  UploadCloud,
  UserCircle2,
} from 'lucide-react';
import type { SessionUser } from '@/lib/auth';
import NotificationBell from '@/components/NotificationBell';

interface NavbarProps {
  user: SessionUser | null;
}

const ROLE_BADGE_STYLE: Record<SessionUser['role'], { label: string; className: string }> = {
  ADMIN: {
    label: 'ผู้ดูแลระบบ',
    className: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  ADVISOR: {
    label: 'อาจารย์ที่ปรึกษา',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  STUDENT: {
    label: 'นักศึกษา',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
};

export default function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/');
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const navLinkClass = (href: string, exact = false) => {
    const active = exact
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);
    return `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      active
        ? 'bg-slate-900 text-white'
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;
  };

  return (
    <nav className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-5">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900">CPE Project Repo</p>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                คลังข้อมูลโครงงานวิศวกรรมคอมพิวเตอร์
              </p>
            </div>
          </Link>

          <div className="hidden items-center gap-1 lg:flex">
            <Link href="/projects" className={navLinkClass('/projects', true)}>
              <BookOpen className="h-4 w-4" />
              <span>คลังโครงงาน</span>
            </Link>

            {(user?.role === 'STUDENT' || user?.role === 'ADMIN') && (
              <Link href="/projects/submit" className={navLinkClass('/projects/submit')}>
                <UploadCloud className="h-4 w-4" />
                <span>{user.role === 'ADMIN' ? 'นำเข้าโครงงาน' : 'ส่งโครงงานขึ้นคลัง'}</span>
              </Link>
            )}

            {user?.role === 'STUDENT' && (
              <Link href="/my-projects" className={navLinkClass('/my-projects')}>
                <FolderOpen className="h-4 w-4" />
                <span>โครงงานของฉัน</span>
              </Link>
            )}

            {(user?.role === 'ADVISOR' || user?.role === 'STUDENT') && (
              <Link href="/reviews" className={navLinkClass('/reviews')}>
                <FilePenLine className="h-4 w-4" />
                <span>ตรวจเอกสารรายบท</span>
              </Link>
            )}

            {user?.role === 'ADMIN' && (
              <Link href="/admin/approvals" className={navLinkClass('/admin')}>
                <ShieldCheck className="h-4 w-4" />
                <span>จัดการระบบ</span>
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!user ? (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800"
            >
              <LogIn className="h-4 w-4" />
              <span>เข้าสู่ระบบ</span>
            </Link>
          ) : (
            <>
              <NotificationBell userId={user.user_id} role={user.role} />

              <Link
                href="/account"
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-1.5 transition-colors hover:bg-slate-100"
              >
                <UserCircle2 className="h-5 w-5 text-slate-500" />
                <div className="hidden text-left leading-tight sm:block">
                  <p className="max-w-[140px] truncate text-xs font-semibold text-slate-900">
                    {user.full_name}
                  </p>
                  <p className="text-[10px] text-slate-500">{user.email}</p>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                    ROLE_BADGE_STYLE[user.role].className
                  }`}
                >
                  {ROLE_BADGE_STYLE[user.role].label}
                </span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                title="ออกจากระบบ"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">ออกจากระบบ</span>
              </button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
