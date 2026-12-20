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
      label: 'อนุมัติโครงงานขึ้นคลัง',
      icon: <CheckSquare className="h-4 w-4" />,
      badge: totalPending,
    },
    {
      href: '/admin/users',
      label: 'จัดการบัญชีผู้ใช้งาน',
      icon: <Users className="h-4 w-4" />,
    },
    {
      href: '/admin/master-data',
      label: 'จัดการข้อมูลพื้นฐาน',
      icon: <Database className="h-4 w-4" />,
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm transition ${
              active
                ? 'bg-blue-600 font-semibold text-white shadow-xs'
                : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {typeof tab.badge === 'number' && tab.badge > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
