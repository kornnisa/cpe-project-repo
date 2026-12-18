/**
 * หน้าหลักของระบบคลังข้อมูลโครงงานวิศวกรรมคอมพิวเตอร์
 * แสดงสถิติข้อมูลจริงจาก MySQL และปุ่มลัดเข้าถึงฟังก์ชันตามสิทธิ์ 4 บทบาท
 */
import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import {
  ArrowRight,
  BookOpen,
  FilePenLine,
  FolderKanban,
  FolderOpen,
  Layers,
  ShieldCheck,
  UploadCloud,
  Users,
} from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, ROLE_LABELS } from '@/lib/auth';

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
          <div className="h-64 animate-pulse rounded-3xl border border-slate-200 bg-white" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  await connection();

  const [user, publishedCount, totalProjects, userCount, programCount, categoryCount] =
    await Promise.all([
      getCurrentUser(),
      prisma.project.count({ where: { status: 'PUBLISHED' } }),
      prisma.project.count(),
      prisma.user.count(),
      prisma.program.count({ where: { is_active: true } }),
      prisma.category.count({ where: { is_active: true } }),
    ]);

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="max-w-3xl space-y-3">
          <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            สาขาวิชาวิศวกรรมคอมพิวเตอร์ • ระบบคลังโครงงานและตรวจรายบทออนไลน์
          </span>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {user
              ? `สวัสดี, ${user.full_name} (${ROLE_LABELS[user.role]})`
              : 'คลังข้อมูลโครงงานวิศวกรรมคอมพิวเตอร์'}
          </h1>

          <p className="text-sm leading-relaxed text-slate-600">
            สืบค้นเล่มรายงานฉบับสมบูรณ์ โปสเตอร์ และไฟล์นำเสนอของโครงงานรุ่นพี่
            พร้อมระบบส่งตรวจเอกสารรายบทและขีดเขียนข้อเสนอแนะบนไฟล์ PDF แบบออนไลน์
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/projects"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <BookOpen className="h-4 w-4" />
              <span>เข้าสู่คลังโครงงาน</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            {!user && (
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <span>เข้าสู่ระบบเพื่อใช้งาน</span>
              </Link>
            )}

            {user?.role === 'STUDENT' && (
              <>
                <Link
                  href="/reviews"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <FilePenLine className="h-4 w-4" />
                  <span>ตรวจเอกสารรายบท</span>
                </Link>
                <Link
                  href="/projects/submit"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>ส่งโครงงานขึ้นคลัง</span>
                </Link>
                <Link
                  href="/my-projects"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>โครงงานของฉัน</span>
                </Link>
              </>
            )}

            {user?.role === 'ADVISOR' && (
              <Link
                href="/reviews"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                <FilePenLine className="h-4 w-4" />
                <span>เปิดรายการตรวจเอกสารรายบท</span>
              </Link>
            )}

            {user?.role === 'ADMIN' && (
              <>
                <Link
                  href="/admin/approvals"
                  className="inline-flex items-center gap-2 rounded-xl border border-violet-300 bg-violet-50 px-5 py-2.5 text-sm font-semibold text-violet-800 hover:bg-violet-100"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>อนุมัติโครงงานขึ้นคลัง</span>
                </Link>
                <Link
                  href="/projects/submit"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>นำเข้าโครงงานรุ่นพี่</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">โครงงานที่เผยแพร่</span>
            <BookOpen className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{publishedCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            ทั้งหมดในฐานข้อมูล {totalProjects} เรื่อง
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">บัญชีผู้ใช้งาน</span>
            <Users className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{userCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Student / Advisor / Admin</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">หมวดหมู่โครงงาน</span>
            <FolderKanban className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{categoryCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">เปิดใช้งานในระบบ</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">หลักสูตร / ภาคเรียน</span>
            <Layers className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{programCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">รองรับครบทั้ง 3 หลักสูตร</p>
        </div>
      </section>
    </main>
  );
}
