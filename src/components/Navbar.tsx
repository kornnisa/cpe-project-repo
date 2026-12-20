'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  KeyRound,
  LogIn,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import type { SessionUser } from '@/lib/auth';
import NotificationBell from '@/components/NotificationBell';

interface NavbarProps {
  user: SessionUser | null;
}

const ROLE_LABEL: Record<SessionUser['role'], string> = {
  ADMIN: 'ผู้ดูแลระบบ',
  ADVISOR: 'อาจารย์ที่ปรึกษา',
  STUDENT: 'นักศึกษา CPE',
};

function getInitials(fullName: string): string {
  const cleaned = fullName
    .replace(/^(นาย|นางสาว|น\.ส\.|นาง|ผศ\.ดร\.|รศ\.ดร\.|ศ\.ดร\.|ดร\.|อ\.)\s*/i, '')
    .trim();
  return cleaned.slice(0, 2) || 'CP';
}

export default function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const isChapterReviewDetail =
    pathname.startsWith('/reviews/') && !pathname.startsWith('/reviews/project/');
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setProfileMenuOpen(false);
      setMobileMenuOpen(false);
      router.push('/');
      router.refresh();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const navItems: Array<{ href: string; label: string; match: (p: string) => boolean }> = [
    {
      href: '/',
      label: 'คลังโครงงาน',
      match: (p) =>
        p === '/' || (p.startsWith('/projects') && !p.startsWith('/projects/submit')),
    },
  ];

  if (user?.role === 'STUDENT') {
    navItems.push(
      {
        href: '/reviews',
        label: 'ตรวจรายบท',
        match: (p) => p.startsWith('/reviews'),
      },
      {
        href: '/projects/submit',
        label: 'ส่งโครงงาน',
        match: (p) => p.startsWith('/projects/submit'),
      },
      {
        href: '/my-projects',
        label: 'โครงงานของฉัน',
        match: (p) => p.startsWith('/my-projects'),
      }
    );
  } else if (user?.role === 'ADVISOR') {
    navItems.push({
      href: '/reviews',
      label: 'ตรวจเอกสารรายบท',
      match: (p) => p.startsWith('/reviews'),
    });
  } else if (user?.role === 'ADMIN') {
    navItems.push(
      {
        href: '/projects/submit',
        label: 'นำเข้าโครงงาน',
        match: (p) => p.startsWith('/projects/submit'),
      },
      {
        href: '/admin/approvals',
        label: 'จัดการระบบ',
        match: (p) => p.startsWith('/admin'),
      }
    );
  }

  if (pathname === '/login') return null;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur">
      <div
        className={`mx-auto flex ${
          isChapterReviewDetail ? 'h-12' : 'h-16'
        } max-w-6xl items-center justify-between gap-4 px-4 sm:px-6`}
      >
        {/* ซ้าย: โลโก้กล่อง CPE ตาม Figma */}
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <div
            className={`flex items-center justify-center rounded-lg bg-[#1e3a8a] font-mono font-bold text-white shadow-xs ${
              isChapterReviewDetail ? 'h-7 w-7 text-[9px]' : 'h-9 w-9 text-xs'
            }`}
          >
            CPE
          </div>
          <div className="leading-tight">
            <span
              className={`block font-bold tracking-tight text-slate-900 ${
                isChapterReviewDetail ? 'text-[10px]' : 'text-sm'
              }`}
            >
              CPE Project Hub
            </span>
            <span
              className={`hidden text-slate-500 sm:block ${
                isChapterReviewDetail ? 'text-[8px]' : 'text-[11px]'
              }`}
            >
              วิศวกรรมคอมพิวเตอร์
            </span>
          </div>
        </Link>

        {/* กลาง: เมนูนำทางแบบมีเส้นขีดใต้ Active */}
        <nav className="hidden h-full items-center gap-1 md:flex">
          {navItems.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex h-full items-center transition-colors ${
                  isChapterReviewDetail
                    ? 'px-3 text-[10px]'
                    : 'px-3.5 text-sm'
                } ${
                  active
                    ? 'font-bold text-[#1e3a8a]'
                    : 'font-medium text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2.5px] rounded-full bg-[#1e3a8a]" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* ขวา: กระดิ่งแจ้งเตือน + บัญชีผู้ใช้ Pill Dropdown (หรือปุ่มเข้าสู่ระบบ) */}
        <div className="flex items-center gap-2.5">
          {!user ? (
            <Link
              href="/login"
              className={`inline-flex items-center gap-1.5 rounded-xl bg-[#1e3a8a] font-semibold text-white shadow-xs transition hover:bg-[#172e6e] ${
                isChapterReviewDetail ? 'h-8 px-3 text-xs' : 'h-9 px-4 text-sm'
              }`}
            >
              <LogIn className="h-4 w-4" />
              <span>เข้าสู่ระบบ</span>
            </Link>
          ) : (
            <>
              <NotificationBell userId={user.user_id} role={user.role} />

              <div ref={profileRef} className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className={`flex items-center gap-2.5 rounded-full border border-slate-200/90 bg-white pl-1.5 transition hover:border-indigo-300 hover:bg-slate-50 ${
                    isChapterReviewDetail ? 'h-8 pr-2.5' : 'h-10 pr-3'
                  }`}
                >
                  <span
                    className={`flex items-center justify-center rounded-full bg-indigo-100 font-bold text-[#1e3a8a] ${
                      isChapterReviewDetail ? 'h-6 w-6 text-[10px]' : 'h-7 w-7 text-xs'
                    }`}
                  >
                    {getInitials(user.full_name)}
                  </span>
                  <div className="text-left leading-tight">
                    <p
                      className={`max-w-[130px] truncate font-bold text-slate-900 ${
                        isChapterReviewDetail ? 'text-[9px]' : 'text-xs'
                      }`}
                    >
                      {user.full_name}
                    </p>
                    <p
                      className={`text-slate-500 ${
                        isChapterReviewDetail ? 'text-[8px]' : 'text-[10px]'
                      }`}
                    >
                      {ROLE_LABEL[user.role]}
                    </p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {profileMenuOpen && (
                  <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                    <Link
                      href="/account"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                      <span>ข้อมูลบัญชี / เปลี่ยนรหัสผ่าน</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>ออกจากระบบ</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className={`inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 md:hidden ${
              isChapterReviewDetail ? 'h-8 w-8' : 'h-9 w-9'
            }`}
            aria-label="เปิดเมนู"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* เมนูมือถือ */}
      {mobileMenuOpen && (
        <div className="border-t border-slate-100 bg-white px-4 py-3 md:hidden">
          <div className="mx-auto flex max-w-6xl flex-col gap-1">
            {navItems.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`rounded-xl px-3.5 py-2.5 text-sm ${
                    active
                      ? 'bg-indigo-50 font-bold text-[#1e3a8a]'
                      : 'font-medium text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            {user && (
              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-3">
                <Link
                  href="/account"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-xs font-semibold text-slate-700"
                >
                  {user.full_name} ({ROLE_LABEL[user.role]})
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"
                >
                  ออกจากระบบ
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
