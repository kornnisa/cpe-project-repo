'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BrainCircuit,
  Calendar,
  Cpu,
  Globe,
  Layers,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { formatCpeProjectCode } from '@/lib/project-code';

export interface ProjectCardData {
  project_id: string;
  title_th: string;
  title_en: string;
  abstract: string;
  advisor_name: string;
  category_name: string;
  year_label: string;
  program_id: string;
  program_name: string;
  members: Array<{ member_name: string; student_code: string | null }>;
  keywords: string[];
  poster_image_url: string | null;
}

interface ProjectCardProps {
  project: ProjectCardData;
  viewMode?: 'grid' | 'list';
}

function getCategoryIcon(categoryName: string) {
  const lower = categoryName.toLowerCase();
  if (lower.includes('ai') || lower.includes('data')) {
    return <BrainCircuit className="h-9 w-9 stroke-[1.5]" />;
  }
  if (lower.includes('iot') || lower.includes('embed') || lower.includes('hard')) {
    return <Cpu className="h-9 w-9 stroke-[1.5]" />;
  }
  if (lower.includes('net') || lower.includes('cyber') || lower.includes('sec')) {
    return <ShieldCheck className="h-9 w-9 stroke-[1.5]" />;
  }
  if (lower.includes('web') || lower.includes('mobile') || lower.includes('app')) {
    return <Globe className="h-9 w-9 stroke-[1.5]" />;
  }
  return <Layers className="h-9 w-9 stroke-[1.5]" />;
}

export default function ProjectCard({
  project,
  viewMode = 'grid',
}: ProjectCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const cpeCode = formatCpeProjectCode({
    yearLabel: project.year_label,
    programName: project.program_name,
    programId: project.program_id,
  });

  const showPosterImg = Boolean(project.poster_image_url) && !imgFailed;
  const uniqueMembers = Array.from(
    new Set(project.members.map((m) => m.member_name.trim()).filter(Boolean))
  );

  const coverNode = (
    <div
      className={`relative overflow-hidden bg-slate-200/70 ${
        viewMode === 'list'
          ? 'h-40 w-full shrink-0 sm:h-auto sm:w-56'
          : 'aspect-[16/10] w-full'
      }`}
    >
      {showPosterImg ? (
        <img
          src={project.poster_image_url!}
          alt={project.title_th}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1e3a8a]/12 via-indigo-100/70 to-sky-100/70 p-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/95 text-[#1e3a8a] shadow-sm transition duration-300 group-hover:scale-105">
            {getCategoryIcon(project.category_name)}
          </div>
        </div>
      )}

      {/* ป้ายปีการศึกษาแบบโปร่งมุมซ้ายบน (สไตล์ภาพตัวอย่าง) */}
      <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 font-mono text-[11px] font-bold text-[#1e3a8a] shadow-xs">
        <Calendar className="h-3 w-3" />
        ปี {project.year_label}
      </span>
    </div>
  );

  return (
    <Link
      href={`/projects/${project.project_id}`}
      className={`group overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md ${
        viewMode === 'list' ? 'flex flex-col sm:flex-row' : 'flex flex-col'
      }`}
    >
      {coverNode}

      <div className="flex flex-1 flex-col justify-between p-4">
        <div className="space-y-2.5">
          {/* แถวหมวดหมู่ + รหัส CPE */}
          <div className="flex items-center justify-between gap-2">
            <span className="truncate rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
              {project.category_name}
            </span>
            <span className="shrink-0 font-mono text-[11px] font-bold text-[#1e3a8a]">
              {cpeCode}
            </span>
          </div>

          {/* ชื่อไทย 2 บรรทัด + ชื่ออังกฤษ 1 บรรทัด */}
          <div>
            <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-slate-900 group-hover:text-[#1e3a8a]">
              {project.title_th}
            </h3>
            <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">
              {project.title_en}
            </p>
          </div>

          {/* แท็กคำสำคัญสูงสุด 3 คำ ไม่รกตา */}
          {project.keywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {project.keywords.slice(0, 3).map((kw) => (
                <span
                  key={kw}
                  className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}

          {/* ผู้จัดทำ + ที่ปรึกษา (2 บรรทัดกระชับ) */}
          <div className="space-y-1 border-t border-slate-100 pt-2.5 text-[11.5px] text-slate-500">
            <p className="flex items-center gap-1.5 truncate">
              <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{uniqueMembers.join(' • ')}</span>
            </p>
            <p className="flex items-center gap-1.5 truncate">
              <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{project.advisor_name}</span>
            </p>
          </div>
        </div>

        {/* ปุ่มท้ายการ์ดสีฟ้า-ครามอ่อน (ช่วยตัดความขาวและชัดเจนว่ากดเปิดได้) */}
        <div className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-indigo-50/80 py-2 text-xs font-bold text-[#1e3a8a] transition group-hover:bg-[#1e3a8a] group-hover:text-white">
          <span>เปิดอ่านเล่มและรายละเอียด</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </div>
      </div>
    </Link>
  );
}
