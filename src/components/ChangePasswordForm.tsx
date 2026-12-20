'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';

export default function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    if (newPassword !== confirmPassword) {
      setError('รหัสผ่านใหม่และการยืนยันไม่ตรงกัน');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
        return;
      }
      setMessage('เปลี่ยนรหัสผ่านสำเร็จแล้ว');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      setError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      <Field
        id="currentPassword"
        label="รหัสผ่านปัจจุบัน"
        value={currentPassword}
        onChange={setCurrentPassword}
        show={show}
      />
      <Field
        id="newPassword"
        label="รหัสผ่านใหม่"
        value={newPassword}
        onChange={setNewPassword}
        show={show}
        hint="อย่างน้อย 8 ตัวอักษร และต้องมีทั้งตัวอักษรและตัวเลข"
      />
      <Field
        id="confirmPassword"
        label="ยืนยันรหัสผ่านใหม่"
        value={confirmPassword}
        onChange={setConfirmPassword}
        show={show}
      />

      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
        >
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span>{show ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}</span>
        </button>
        <button type="submit" disabled={loading} className="ui-btn-primary">
          <KeyRound className="h-4 w-4" />
          <span>{loading ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}</span>
        </button>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  show,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  hint?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-bold text-slate-700">
        {label}
      </label>
      <input
        id={id}
        type={show ? 'text' : 'password'}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="ui-input"
      />
      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}
