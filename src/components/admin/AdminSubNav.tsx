'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CheckSquare, Database, Users } from 'lucide-react';

interface AdminSubNavProps {
  totalPending: number;
}

export default function AdminSubNav({ totalPending }: AdminSubNavProps) {
  const pathname = usePathname();

  const tabs = [
    {
      href: '/admin/approvals',
      label: 'อนุมัติโครงงาน',
      icon: <CheckSquare className="h-4 w-4" />,
      badge: totalPending,
    },
    {
      href: '/admin/users',
      label: 'บัญชีผู้ใช้งาน',
      icon: <Users className="h-4 w-4" />,
    },
    {
      href: '/admin/master-data',
      label: 'ข้อมูลพื้นฐานระบบ',
      icon: <Database className="h-4 w-4" />,
    },
  ];

  return (
    <nav aria-label="เมนูจัดการระบบ" className="flex flex-col gap-1 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs max-md:flex-row">
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 py-2 text-sm transition ${
              active
                ? 'bg-[#1e3a8a] font-semibold text-white shadow-xs'
                : 'font-medium text-slate-600 hover:bg-indigo-50 hover:text-[#1e3a8a]'
            }`}
          >
            {tab.icon}
            <span className="flex-1">{tab.label}</span>
            {typeof tab.badge === 'number' && tab.badge > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
