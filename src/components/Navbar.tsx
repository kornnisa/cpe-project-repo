'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  Cpu,
  KeyRound,
  LogIn,
  LogOut,
  Menu,
  Search,
  X,
} from 'lucide-react';
import type { SessionUser } from '@/lib/auth';
import NotificationBell from '@/components/NotificationBell';
import CommandSearchModal from '@/components/CommandSearchModal';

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
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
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

  // เมนูกระชับตามสิทธิ์จริง ไม่มี "หน้าแรก" ซ้ำกับ "คลังโครงงาน"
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

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* ซ้าย: โลโก้สาขา CPE โทน Deep Navy */}
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1e3a8a] text-white shadow-xs">
              <Cpu className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight text-slate-900">
                CPE Project Hub
              </span>
              <span className="hidden text-[11px] text-slate-500 sm:block">
                วิศวกรรมคอมพิวเตอร์
              </span>
            </div>
          </Link>

          {/* กลาง: เมนูนำทางแบบมีเส้นขีดใต้ Active (สะอาดตาแบบภาพตัวอย่าง) */}
          <nav className="hidden h-full items-center gap-1 lg:flex">
            {navItems.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative flex h-full items-center px-3.5 text-sm transition-colors ${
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

          {/* ขวา: ปุ่มค้นหาด่วน + แจ้งเตือน + บัญชีผู้ใช้แบบ Dropdown เดียว */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title="ค้นหาด่วน (Ctrl+K)"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/90 bg-slate-50 text-slate-500 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-[#1e3a8a]"
            >
              <Search className="h-4 w-4" />
            </button>

            {!user ? (
              <Link
                href="/login"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1e3a8a] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[#172e6e]"
              >
                <LogIn className="h-4 w-4" />
                <span>เข้าสู่ระบบ</span>
              </Link>
            ) : (
              <>
                <NotificationBell userId={user.user_id} role={user.role} />

                {/* ปุ่มบัญชีผู้ใช้ Dropdown (รวมตั้งค่าบัญชี + ออกจากระบบในจุดเดียว) */}
                <div ref={profileRef} className="relative hidden sm:block">
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((v) => !v)}
                    className="flex h-10 items-center gap-2.5 rounded-full border border-slate-200/90 bg-white pl-1.5 pr-3 transition hover:border-indigo-300 hover:bg-slate-50"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-[#1e3a8a]">
                      {getInitials(user.full_name)}
                    </span>
                    <div className="text-left leading-tight">
                      <p className="max-w-[115px] truncate text-xs font-bold text-slate-900">
                        {user.full_name}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {ROLE_LABEL[user.role]}
                      </p>
                    </div>
                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                  </button>

                  {profileMenuOpen && (
                    <div className="absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                      <Link
                        href="/account"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                        <span>ข้อมูลบัญชี / เปลี่ยนรหัสผ่าน</span>
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        disabled={isLoggingOut}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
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
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 lg:hidden"
              aria-label="เปิดเมนู"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* เมนูมือถือ */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-3 lg:hidden">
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

      <CommandSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
