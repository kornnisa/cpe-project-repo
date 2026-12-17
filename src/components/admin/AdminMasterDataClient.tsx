'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  FolderKanban,
  GraduationCap,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';

interface CategoryItem {
  category_id: string;
  category_name: string;
  is_active: boolean;
  _count: { projects: number };
}

interface AcademicYearItem {
  year_id: string;
  year_label: string;
  _count: { projects: number };
}

interface ProgramItem {
  program_id: string;
  program_name: string;
  is_active: boolean;
  _count: { projects: number };
}

interface AdminMasterDataClientProps {
  initialCategories: CategoryItem[];
  initialAcademicYears: AcademicYearItem[];
  initialPrograms: ProgramItem[];
}

type TabKey = 'category' | 'year' | 'program';

export default function AdminMasterDataClient({
  initialCategories,
  initialAcademicYears,
  initialPrograms,
}: AdminMasterDataClientProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('category');
  const [categories, setCategories] = useState(initialCategories);
  const [academicYears, setAcademicYears] = useState(initialAcademicYears);
  const [programs, setPrograms] = useState(initialPrograms);

  const [newValue, setNewValue] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const reloadAll = async () => {
    const res = await fetch('/api/admin/master-data', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    setCategories(data.categories ?? []);
    setAcademicYears(data.academicYears ?? []);
    setPrograms(data.programs ?? []);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newValue.trim()) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const body =
        activeTab === 'year'
          ? { type: 'year', label: newValue.trim() }
          : { type: activeTab, name: newValue.trim() };

      const res = await fetch('/api/admin/master-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'เพิ่มข้อมูลไม่สำเร็จ');

      setNewValue('');
      setFeedback({ type: 'success', text: data.message });
      await reloadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveRename = async (id: string) => {
    if (!editingValue.trim()) return;
    setIsBusy(true);
    setFeedback(null);
    try {
      const body =
        activeTab === 'year'
          ? { label: editingValue.trim() }
          : { name: editingValue.trim() };

      const res = await fetch(`/api/admin/master-data/${activeTab}/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'แก้ไขไม่สำเร็จ');

      setEditingId(null);
      setEditingValue('');
      setFeedback({ type: 'success', text: data.message });
      await reloadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleActive = async (id: string, current: boolean) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/master-data/${activeTab}/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !current }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'เปลี่ยนสถานะไม่สำเร็จ');

      setFeedback({ type: 'success', text: data.message });
      await reloadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setIsBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/master-data/${activeTab}/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ลบไม่สำเร็จ');

      setFeedback({ type: 'success', text: data.message });
      await reloadAll();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'เกิดข้อผิดพลาด',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const tabConfig: Record<
    TabKey,
    { label: string; placeholder: string; icon: React.ReactNode; count: number }
  > = {
    category: {
      label: 'หมวดหมู่โครงงาน',
      placeholder: 'เช่น Game Development, Cloud Computing...',
      icon: <FolderKanban className="h-4 w-4" />,
      count: categories.length,
    },
    year: {
      label: 'ปีการศึกษา',
      placeholder: 'กรอก พ.ศ. 4 หลัก เช่น 2570',
      icon: <Calendar className="h-4 w-4" />,
      count: academicYears.length,
    },
    program: {
      label: 'หลักสูตร / ภาคเรียน',
      placeholder: 'เช่น ปริญญาตรี 4 ปี (ภาคสมทบ)',
      icon: <GraduationCap className="h-4 w-4" />,
      count: programs.length,
    },
  };

  const currentRows =
    activeTab === 'category'
      ? categories.map((c) => ({
          id: c.category_id,
          label: c.category_name,
          isActive: c.is_active,
          projectCount: c._count.projects,
          supportsToggle: true,
        }))
      : activeTab === 'year'
        ? academicYears.map((y) => ({
            id: y.year_id,
            label: y.year_label,
            isActive: true,
            projectCount: y._count.projects,
            supportsToggle: false,
          }))
        : programs.map((p) => ({
            id: p.program_id,
            label: p.program_name,
            isActive: p.is_active,
            projectCount: p._count.projects,
            supportsToggle: true,
          }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          จัดการข้อมูลพื้นฐานระบบ (UC-14)
        </h1>
        <p className="text-xs text-slate-500">
          จัดการหมวดหมู่โครงงาน ปีการศึกษา และหลักสูตร/ภาคเรียน 3 แบบ พร้อมป้องกันการลบรายการที่มีโครงงานอ้างอิงอยู่
        </p>
      </div>

      {/* แท็บสลับ 3 ประเภทข้อมูลพื้นฐาน */}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(tabConfig) as TabKey[]).map((key) => {
          const item = tabConfig[key];
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActiveTab(key);
                setNewValue('');
                setEditingId(null);
                setFeedback(null);
              }}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* กล่องแจ้งเตือน */}
      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* ฟอร์มเพิ่มรายการใหม่ */}
      <form
        onSubmit={handleAdd}
        className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <input
          type="text"
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          placeholder={tabConfig[activeTab].placeholder}
          maxLength={activeTab === 'year' ? 4 : 100}
          className="flex-1 min-w-[220px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-slate-900"
        />
        <button
          type="submit"
          disabled={isBusy || !newValue.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {isBusy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          <span>เพิ่ม{tabConfig[activeTab].label}</span>
        </button>
      </form>

      {/* ตารางรายการข้อมูลพื้นฐาน */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
            <tr>
              <th className="px-4 py-3">รหัสอ้างอิง</th>
              <th className="px-4 py-3">ชื่อรายการ</th>
              <th className="px-4 py-3 text-center">โครงงานที่อ้างอิง</th>
              {activeTab !== 'year' && <th className="px-4 py-3">สถานะ</th>}
              <th className="px-4 py-3 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {currentRows.map((row) => {
              const isEditing = editingId === row.id;
              return (
                <tr key={row.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">
                    {row.id}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value)}
                          maxLength={activeTab === 'year' ? 4 : 100}
                          className="w-full max-w-xs rounded-lg border border-slate-400 px-2.5 py-1 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveRename(row.id)}
                          disabled={isBusy}
                          className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                          title="บันทึก"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="ยกเลิก"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      row.label
                    )}
                  </td>
                  <td className="px-4 py-3 text-center font-mono text-xs font-semibold text-slate-700">
                    {row.projectCount} โครงงาน
                  </td>

                  {activeTab !== 'year' && (
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          row.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {row.isActive ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                      </span>
                    </td>
                  )}

                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(row.id);
                          setEditingValue(row.label);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>แก้ไข</span>
                      </button>

                      {row.supportsToggle && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggleActive(row.id, row.isActive)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {row.isActive ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(row.id)}
                        title="ลบรายการ (หากมีโครงงานอ้างอิงอยู่ระบบจะป้องกันการลบ)"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>ลบ</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
