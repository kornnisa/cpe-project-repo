/**
 * หน้าจัดการข้อมูลพื้นฐานระบบ (UC-14): หมวดหมู่, ปีการศึกษา, หลักสูตร 3 แบบ
 */
import { connection } from 'next/server';
import { Suspense } from 'react';
import { prisma } from '@/lib/prisma';
import AdminMasterDataClient from '@/components/admin/AdminMasterDataClient';

async function AdminMasterDataContent() {
  await connection();

  const [categories, academicYears, programs] = await Promise.all([
    prisma.category.findMany({
      orderBy: { category_name: 'asc' },
      include: { _count: { select: { projects: true } } },
    }),
    prisma.academicYear.findMany({
      orderBy: { year_label: 'desc' },
      include: { _count: { select: { projects: true } } },
    }),
    prisma.program.findMany({
      orderBy: { program_id: 'asc' },
      include: { _count: { select: { projects: true } } },
    }),
  ]);

  return (
    <AdminMasterDataClient
      initialCategories={categories}
      initialAcademicYears={academicYears}
      initialPrograms={programs}
    />
  );
}

export default function AdminMasterDataPage() {
  return (
    <Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      }
    >
      <AdminMasterDataContent />
    </Suspense>
  );
}
