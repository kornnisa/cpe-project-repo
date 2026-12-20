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
    { label: string; placeholder: string; icon: React.ReactNode }
  > = {
    category: {
      label: 'หมวดหมู่โครงงาน',
      placeholder: 'เช่น Game Development, Cloud Computing...',
      icon: <FolderKanban className="h-4 w-4" />,
    },
    year: {
      label: 'ปีการศึกษา',
      placeholder: 'กรอก พ.ศ. 4 หลัก เช่น 2570',
      icon: <Calendar className="h-4 w-4" />,
    },
    program: {
      label: 'หลักสูตร / ภาคเรียน',
      placeholder: 'ระบุชื่อหลักสูตร',
      icon: <GraduationCap className="h-4 w-4" />,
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
    <div className="space-y-3">
      {/* แท็บสลับ 3 ประเภทข้อมูลพื้นฐาน */}
      <div className="inline-flex max-w-full flex-wrap gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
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
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#1e3a8a] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-indigo-50 hover:text-[#1e3a8a]'
              }`}
            >
              <span className="hidden sm:inline-flex">{item.icon}</span>
              <span>{item.label}</span>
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
        className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-xs"
      >
        <input
          type="text"
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          placeholder={tabConfig[activeTab].placeholder}
          maxLength={activeTab === 'year' ? 4 : 100}
          className="ui-input h-9 min-w-[180px] flex-1 text-xs"
        />
        <button
          type="submit"
          disabled={isBusy || !newValue.trim()}
          className="ui-btn-primary h-9 rounded-lg px-3 text-xs"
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
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold text-slate-500">
            <tr>
              <th className="px-3 py-2.5">รหัสอ้างอิง</th>
              <th className="px-3 py-2.5">ชื่อรายการ</th>
              <th className="px-3 py-2.5 text-center">โครงงานที่อ้างอิง</th>
              {activeTab !== 'year' && <th className="px-3 py-2.5">สถานะ</th>}
              <th className="px-3 py-2.5 text-right">
                <span className="sr-only">การดำเนินการ</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {currentRows.map((row) => {
              const isEditing = editingId === row.id;
              return (
                <tr key={row.id} className="hover:bg-slate-50/60">
                  <td className="px-3 py-2.5 font-mono text-[10px] text-slate-400">
                    {row.id}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-slate-800">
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
                  <td className="px-3 py-2.5 text-center text-[10px] font-medium text-slate-500">
                    {row.projectCount} โครงงาน
                  </td>

                  {activeTab !== 'year' && (
                    <td className="px-3 py-2.5">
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

                  <td className="px-3 py-2.5 text-right">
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
