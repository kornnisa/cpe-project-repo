'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Papa from 'papaparse';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  KeyRound,
  Loader2,
  Pencil,
  Search,
  Upload,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';

interface AdminUserItem {
  user_id: string;
  email: string;
  full_name: string;
  student_code: string | null;
  role: 'STUDENT' | 'ADVISOR' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  created_at: string;
}

interface CsvImportRow {
  email: string;
  password: string;
  full_name: string;
  student_code?: string;
  role: string;
}

interface RowError {
  rowNumber: number;
  email: string;
  reason: string;
}

interface AdminUsersClientProps {
  currentAdminId: string;
  initialUsers: AdminUserItem[];
}

const ROLE_THAI: Record<AdminUserItem['role'], string> = {
  ADMIN: 'ผู้ดูแลระบบ',
  ADVISOR: 'อาจารย์ที่ปรึกษา',
  STUDENT: 'นักศึกษา',
};

export default function AdminUsersClient({
  currentAdminId,
  initialUsers,
}: AdminUsersClientProps) {
  const [users, setUsers] = useState<AdminUserItem[]>(initialUsers);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    rowErrors?: RowError[];
  } | null>(null);

  // ฟอร์มเพิ่มบัญชีรายบุคคล
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newStudentCode, setNewStudentCode] = useState('');
  const [newRole, setNewRole] = useState<'STUDENT' | 'ADVISOR' | 'ADMIN'>('STUDENT');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // โหมดนำเข้า CSV (PapaParse)
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvPreviewRows, setCsvPreviewRows] = useState<CsvImportRow[]>([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  // โมดอลแก้ไขข้อมูล / รีเซ็ตรหัสผ่าน
  const [editingUser, setEditingUser] = useState<AdminUserItem | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editStudentCode, setEditStudentCode] = useState('');
  const [editRole, setEditRole] = useState<'STUDENT' | 'ADVISOR' | 'ADMIN'>('STUDENT');
  const [resetPassword, setResetPassword] = useState('');

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (roleFilter !== 'ALL') params.set('role', roleFilter);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const res = await fetch(`/api/admin/users?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok) {
        setUsers(data.users ?? []);
      }
    } finally {
      setIsLoading(false);
    }
  }, [search, roleFilter, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  // สร้างบัญชีรายบุคคล
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newEmail,
          password: newPassword,
          full_name: newFullName,
          student_code: newRole === 'STUDENT' ? newStudentCode : null,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'สร้างบัญชีไม่สำเร็จ');

      setFeedback({ type: 'success', text: data.message });
      setNewEmail('');
      setNewPassword('');
      setNewFullName('');
      setNewStudentCode('');
      setShowCreateForm(false);
      await fetchUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // ดาวน์โหลดไฟล์แม่แบบ CSV (ใส่ UTF-8 BOM เพื่อเปิดใน Excel ภาษาไทยไม่เพี้ยน)
  const handleDownloadCsvTemplate = () => {
    const template =
      '\uFEFFemail,password,full_name,student_code,role\n' +
      '6501002@cpe.ac.th,Student@1234,น.ส.ปภาดา ฉลาดล้ำ,65010002,STUDENT\n' +
      'wipawan@cpe.ac.th,Advisor@1234,อ.วิภาวรรณ เก่งมาก,,ADVISOR\n';
    const blob = new Blob([template], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_users_import.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // อ่านไฟล์ CSV ด้วย PapaParse
  const handleSelectCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setCsvFileName(file.name);

    Papa.parse<CsvImportRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = (results.data || []).map((r) => ({
          email: String(r.email ?? '').trim(),
          password: String(r.password ?? ''),
          full_name: String(r.full_name ?? '').trim(),
          student_code: String(r.student_code ?? '').trim(),
          role: String(r.role ?? '').trim(),
        }));
        setCsvPreviewRows(rows);
      },
      error: () => {
        setFeedback({
          type: 'error',
          text: 'ไม่สามารถอ่านไฟล์ CSV ได้ กรุณาตรวจสอบรูปแบบไฟล์',
        });
      },
    });
    e.target.value = '';
  };

  // ส่งข้อมูล CSV ไปตรวจสอบและนำเข้าที่เซิร์ฟเวอร์
  const handleConfirmCsvImport = async () => {
    if (csvPreviewRows.length === 0) return;
    setIsImporting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/users/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: csvPreviewRows }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: 'error',
          text: data.error || 'นำเข้าไฟล์ CSV ไม่สำเร็จ',
          rowErrors: data.rowErrors,
        });
        return;
      }

      setFeedback({ type: 'success', text: data.message });
      setCsvPreviewRows([]);
      setCsvFileName('');
      setShowCsvPanel(false);
      await fetchUsers();
    } finally {
      setIsImporting(false);
    }
  };

  // เปิดกล่องแก้ไข/รีเซ็ตรหัสผ่าน
  const openEditModal = (u: AdminUserItem) => {
    setEditingUser(u);
    setEditFullName(u.full_name);
    setEditStudentCode(u.student_code ?? '');
    setEditRole(u.role);
    setResetPassword('');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        full_name: editFullName,
        student_code: editRole === 'STUDENT' ? editStudentCode : null,
        role: editRole,
      };
      if (resetPassword.trim()) {
        payload.newPassword = resetPassword;
      }

      const res = await fetch(`/api/admin/users/${editingUser.user_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'แก้ไขข้อมูลไม่สำเร็จ');

      setFeedback({ type: 'success', text: data.message });
      setEditingUser(null);
      await fetchUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // สลับสถานะ ACTIVE / SUSPENDED
  const handleToggleStatus = async (u: AdminUserItem) => {
    const nextStatus = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${u.user_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'เปลี่ยนสถานะไม่สำเร็จ');

      setFeedback({
        type: 'success',
        text:
          nextStatus === 'SUSPENDED'
            ? `ระงับการใช้งานบัญชี ${u.email} เรียบร้อยแล้ว`
            : `เปิดใช้งานบัญชี ${u.email} เรียบร้อยแล้ว`,
      });
      await fetchUsers();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* แถบหัวข้อและปุ่มหลัก */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            จัดการบัญชีผู้ใช้งาน (UC-13)
          </h1>
          <p className="text-xs text-slate-500">
            สร้างบัญชีรายบุคคล นำเข้าแบบกลุ่มด้วย CSV รีเซ็ตรหัสผ่าน และระงับสิทธิ์การใช้งาน
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setShowCsvPanel((v) => !v);
              setShowCreateForm(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            <span>นำเข้ากลุ่ม (CSV)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowCreateForm((v) => !v);
              setShowCsvPanel(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <UserPlus className="h-4 w-4" />
            <span>เพิ่มบัญชีผู้ใช้งาน</span>
          </button>
        </div>
      </div>

      {/* กล่องแจ้งเตือนผลการทำงาน / รายงานข้อผิดพลาด CSV รายแถว */}
      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div className="flex-1">
              <p className="font-semibold">{feedback.text}</p>
              {feedback.rowErrors && feedback.rowErrors.length > 0 && (
                <ul className="mt-2 list-inside list-disc space-y-0.5 text-xs">
                  {feedback.rowErrors.map((err, i) => (
                    <li key={i}>
                      <strong>แถวที่ {err.rowNumber}</strong> ({err.email || 'ไม่ระบุอีเมล'}):{' '}
                      {err.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ฟอร์มเพิ่มบัญชีรายบุคคล */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateUser}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <h2 className="text-sm font-bold text-slate-900">เพิ่มบัญชีผู้ใช้งานใหม่</h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                บทบาท (Role) *
              </label>
              <select
                value={newRole}
                onChange={(e) =>
                  setNewRole(e.target.value as 'STUDENT' | 'ADVISOR' | 'ADMIN')
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="STUDENT">นักศึกษา (STUDENT)</option>
                <option value="ADVISOR">อาจารย์ที่ปรึกษา (ADVISOR)</option>
                <option value="ADMIN">ผู้ดูแลระบบ (ADMIN)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                อีเมลเข้าสู่ระบบ *
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                required
                placeholder="name@cpe.ac.th"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                รหัสผ่านเริ่มต้น (อย่างน้อย 8 ตัว) *
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ชื่อ-นามสกุล *
              </label>
              <input
                type="text"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                required
                placeholder="นายสมชาย ใจดี"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {newRole === 'STUDENT' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  รหัสนักศึกษา *
                </label>
                <input
                  type="text"
                  value={newStudentCode}
                  onChange={(e) => setNewStudentCode(e.target.value)}
                  required
                  placeholder="65010002"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>บันทึกบัญชีใหม่</span>
            </button>
          </div>
        </form>
      )}

      {/* แผงนำเข้าไฟล์ CSV แบบกลุ่ม (PapaParse) */}
      {showCsvPanel && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                นำเข้าบัญชีผู้ใช้งานแบบกลุ่มด้วยไฟล์ CSV (PapaParse)
              </h2>
              <p className="text-xs text-slate-500">
                คอลัมน์ที่ต้องมี: <code>email, password, full_name, student_code, role</code>
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadCsvTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>โหลดไฟล์แม่แบบ .csv</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-400 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              <Upload className="h-4 w-4" />
              <span>{csvFileName || 'เลือกไฟล์ .csv จากเครื่อง'}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleSelectCsvFile}
                className="hidden"
              />
            </label>

            {csvPreviewRows.length > 0 && (
              <button
                type="button"
                onClick={handleConfirmCsvImport}
                disabled={isImporting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>ยืนยันนำเข้า {csvPreviewRows.length} รายการ</span>
              </button>
            )}
          </div>

          {csvPreviewRows.length > 0 && (
            <div className="max-h-56 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">แถว</th>
                    <th className="px-3 py-2">อีเมล</th>
                    <th className="px-3 py-2">ชื่อ-นามสกุล</th>
                    <th className="px-3 py-2">รหัสนักศึกษา</th>
                    <th className="px-3 py-2">บทบาท</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {csvPreviewRows.map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-1.5 font-mono text-slate-400">{i + 2}</td>
                      <td className="px-3 py-1.5 font-mono">{r.email}</td>
                      <td className="px-3 py-1.5">{r.full_name}</td>
                      <td className="px-3 py-1.5 font-mono">{r.student_code || '—'}</td>
                      <td className="px-3 py-1.5 font-semibold">{r.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* แถบค้นหาและตัวกรอง */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อ-นามสกุล, อีเมล หรือรหัสนักศึกษา..."
            className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-slate-900"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="ALL">ทุกบทบาท</option>
          <option value="STUDENT">นักศึกษา</option>
          <option value="ADVISOR">อาจารย์ที่ปรึกษา</option>
          <option value="ADMIN">ผู้ดูแลระบบ</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="ALL">ทุกสถานะ</option>
          <option value="ACTIVE">ใช้งานปกติ</option>
          <option value="SUSPENDED">ระงับสิทธิ์</option>
        </select>
      </div>

      {/* ตารางรายชื่อผู้ใช้งาน */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
              <tr>
                <th className="px-4 py-3">ชื่อ-นามสกุล</th>
                <th className="px-4 py-3">อีเมล</th>
                <th className="px-4 py-3">รหัสนักศึกษา</th>
                <th className="px-4 py-3">บทบาท</th>
                <th className="px-4 py-3">สถานะ</th>
                <th className="px-4 py-3 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    กำลังโหลดข้อมูล...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    ไม่พบข้อมูลบัญชีผู้ใช้งานที่ตรงกับเงื่อนไข
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = u.user_id === currentAdminId;
                  return (
                    <tr key={u.user_id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {u.full_name}
                        {isSelf && (
                          <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                            คุณ
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {u.email}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {u.student_code ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {ROLE_THAI[u.role]}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            u.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {u.status === 'ACTIVE' ? 'ใช้งานปกติ' : 'ระงับสิทธิ์'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>แก้ไข/รีเซ็ต</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u)}
                            disabled={isSelf}
                            title={
                              isSelf
                                ? 'ไม่สามารถระงับบัญชีตนเองได้'
                                : u.status === 'ACTIVE'
                                  ? 'ระงับการใช้งาน'
                                  : 'เปิดใช้งานอีกครั้ง'
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                              u.status === 'ACTIVE'
                                ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {u.status === 'ACTIVE' ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                <span>ระงับ</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                <span>เปิดใช้</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* โมดอลแก้ไขข้อมูลและรีเซ็ตรหัสผ่าน */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  แก้ไขข้อมูล / รีเซ็ตรหัสผ่าน
                </h2>
                <p className="font-mono text-xs text-slate-500">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ชื่อ-นามสกุล
              </label>
              <input
                type="text"
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                บทบาท (Role)
              </label>
              <select
                value={editRole}
                disabled={editingUser.user_id === currentAdminId}
                onChange={(e) =>
                  setEditRole(e.target.value as 'STUDENT' | 'ADVISOR' | 'ADMIN')
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                <option value="STUDENT">นักศึกษา (STUDENT)</option>
                <option value="ADVISOR">อาจารย์ที่ปรึกษา (ADVISOR)</option>
                <option value="ADMIN">ผู้ดูแลระบบ (ADMIN)</option>
              </select>
            </div>

            {editRole === 'STUDENT' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  รหัสนักศึกษา
                </label>
                <input
                  type="text"
                  value={editStudentCode}
                  onChange={(e) => setEditStudentCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div className="border-t border-slate-100 pt-3">
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                <span>ตั้งรหัสผ่านใหม่ (เว้นว่างไว้หากไม่ต้องการรีเซ็ต)</span>
              </label>
              <input
                type="password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                minLength={8}
                placeholder="กรอกอย่างน้อย 8 ตัวอักษรเพื่อรีเซ็ตรหัสผ่าน"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>บันทึกการเปลี่ยนแปลง</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
