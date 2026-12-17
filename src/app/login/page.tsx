'use client';

import React, { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, BookOpen, Clock, Loader2, Lock, Mail } from 'lucide-react';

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
      if (!res.ok) {
        throw new Error(data.error || 'เข้าสู่ระบบไม่สำเร็จ');
      }

      // ป้องกัน Open Redirect: อนุญาตเฉพาะ path ภายในระบบที่ขึ้นต้นด้วย /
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
    <main className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          {/* หัวการ์ด */}
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
              <BookOpen className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">เข้าสู่ระบบ</h1>
            <p className="mt-1 text-xs text-slate-500">
              เว็บแอปพลิเคชันคลังข้อมูลโครงงานวิศวกรรมคอมพิวเตอร์
            </p>
          </div>

          {/* แจ้งเตือนกรณีเซสชันครบ 24 ชั่วโมง (UC-01 Exceptional Flow 4) */}
          {isExpired && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                เซสชันการใช้งานของท่านหมดอายุแล้ว (ครบ 24 ชั่วโมง) กรุณาเข้าสู่ระบบใหม่อีกครั้ง
              </span>
            </div>
          )}

          {/* แจ้งเตือนข้อผิดพลาดจากเซิร์ฟเวอร์ */}
          {errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                อีเมลผู้ใช้งาน
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@cpe.ac.th"
                  autoComplete="email"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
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
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
            >
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>เข้าสู่ระบบ</span>
            </button>
          </form>

          <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-400">
            ระบบไม่มีการสมัครสมาชิกด้วยตนเอง • หากยังไม่มีบัญชีหรือลืมรหัสผ่าน
            กรุณาติดต่อผู้ดูแลระบบของสาขาวิชาฯ (อายุเซสชัน 24 ชั่วโมง)
          </p>
        </div>

        {/* กล่องช่วยทดสอบบัญชีทั้ง 3 บทบาท (สำหรับช่วงพัฒนา) */}
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-4 text-xs text-slate-600">
          <p className="mb-2 font-semibold text-slate-800">
            บัญชีทดสอบจาก Seed (คลิกเพื่อกรอกอัตโนมัติ):
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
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
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition hover:border-slate-400 hover:bg-slate-50"
              >
                <span className="block font-bold text-slate-900">{acc.label}</span>
                <span className="block truncate text-[10px] text-slate-500">
                  {acc.email}
                </span>
              </button>
            ))}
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
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center text-sm text-slate-500">
          กำลังโหลดหน้าเข้าสู่ระบบ...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
