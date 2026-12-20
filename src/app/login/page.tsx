'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, BookOpen, Clock, Cpu, FilePenLine, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isExpired = searchParams.get('expired') === '1';
  const nextPath = searchParams.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'เข้าสู่ระบบไม่สำเร็จ');

      const safeNext =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')
          ? nextPath
          : '/';

      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-5xl items-center justify-center px-4 py-10 sm:px-6">
      <div className="grid w-full overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-lg md:grid-cols-12">
        {/* ซ้าย (5/12): แผงแบรนด์สาขา Deep Navy */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-[#172554] via-[#1e3a8a] to-[#312e81] p-8 text-white md:col-span-5">
          <div className="space-y-4">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
              <Cpu className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="font-mono text-xs font-semibold tracking-widest text-indigo-200">
                CPE PROJECT HUB
              </p>
              <h2 className="mt-1 text-2xl font-bold leading-snug">
                คลังโครงงานวิศวกรรมคอมพิวเตอร์
              </h2>
            </div>
          </div>

          <ul className="my-8 space-y-3 text-xs text-indigo-100">
            <li className="flex items-center gap-2.5">
              <BookOpen className="h-4 w-4 shrink-0 text-indigo-300" />
              <span>ดาวน์โหลดเล่มรายงาน โปสเตอร์ และสไลด์</span>
            </li>
            <li className="flex items-center gap-2.5">
              <FilePenLine className="h-4 w-4 shrink-0 text-indigo-300" />
              <span>ส่งตรวจรายบทและขีดเขียนบน PDF ออนไลน์</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-300" />
              <span>ควบคุมสิทธิ์ 4 บทบาท (อายุเซสชัน 24 ชม.)</span>
            </li>
          </ul>

          <p className="font-mono text-[11px] text-indigo-200/80">
            4YR • 2YR • 2YS
          </p>
        </div>

        {/* ขวา (7/12): ฟอร์มเข้าสู่ระบบกระชับ สะอาดตา */}
        <div className="flex flex-col justify-center p-8 sm:p-10 md:col-span-7">
          <div className="mx-auto w-full max-w-sm space-y-6">
            <div>
              <h1 className="text-xl font-bold text-slate-900">เข้าสู่ระบบ</h1>
              <p className="mt-1 text-xs text-slate-500">
                ใช้อีเมลและรหัสผ่านที่ได้รับจากผู้ดูแลระบบสาขาฯ
              </p>
            </div>

            {isExpired && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                <span>เซสชันหมดอายุแล้ว (ครบ 24 ชม.) กรุณาเข้าสู่ระบบใหม่</span>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  อีเมล
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@cpe.ac.th"
                    autoComplete="email"
                    className="ui-input pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  รหัสผ่าน
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="ui-input pl-10"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="ui-btn-primary h-11 w-full"
              >
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>เข้าสู่ระบบ</span>
              </button>
            </form>

            {/* ปุ่มกรอกบัญชีทดสอบแบบกะทัดรัด */}
            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-[11px] font-semibold text-slate-400">
                ทดสอบด่วน (คลิกเพื่อกรอก):
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Admin', email: 'admin@cpe.ac.th', pass: 'Admin@1234' },
                  { label: 'Advisor', email: 'somchai@cpe.ac.th', pass: 'Advisor@1234' },
                  { label: 'Student', email: '6501001@cpe.ac.th', pass: 'Student@1234' },
                ].map((acc) => (
                  <button
                    key={acc.label}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-[#1e3a8a]"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center text-sm text-slate-500">
          กำลังโหลด...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
