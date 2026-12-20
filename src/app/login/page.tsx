'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Clock, Loader2, Lock, Mail } from 'lucide-react';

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
    <main className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <div className="grid w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg sm:grid-cols-[0.9fr_1.1fr]">
        <section className="flex min-h-48 flex-col justify-center bg-gradient-to-br from-[#172554] via-[#1e3a8a] to-[#3157ae] p-7 text-white sm:p-9">
          <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 font-mono text-[10px] font-bold text-white/80">
            CPE
          </span>
          <h1 className="text-lg font-bold leading-relaxed sm:text-xl">
            คลังโครงงานวิศวกรรม
            <br />
            คอมพิวเตอร์
          </h1>
          <p className="mt-2 text-xs text-blue-100/80">CPE Project Hub</p>
        </section>

        <section className="space-y-5 p-7 sm:p-9">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">เข้าสู่ระบบ</h2>
            <p className="text-xs text-slate-500">ใช้บัญชี CPE เพื่อเข้าสู่ระบบ</p>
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

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">อีเมล</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@cpe.ac.th"
                  autoComplete="email"
                  required
                  className="ui-input h-9 pl-9 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">รหัสผ่าน</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  className="ui-input h-9 pl-9 text-xs"
                />
              </div>
            </div>

            <button type="submit" disabled={isLoading} className="ui-btn-primary h-9 w-full rounded-lg text-xs">
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>เข้าสู่ระบบ</span>
            </button>
          </form>

          <details className="border-t border-slate-100 pt-3">
            <summary className="cursor-pointer text-center text-[10px] font-semibold text-slate-400">
              บัญชีสำหรับทดสอบ
            </summary>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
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
                  className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-[10px] font-semibold text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-[#1e3a8a]"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </details>
        </section>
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
