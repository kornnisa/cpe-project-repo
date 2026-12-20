'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { getCategoryVisualMeta } from '@/lib/category-meta';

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
  layout: 'grid' | 'list';
}

export default function ProjectCard({ project, layout }: ProjectCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const visual = getCategoryVisualMeta(project.category_name);
  const showPosterImg = Boolean(project.poster_image_url) && !imgFailed;
  const isListView = layout === 'list';
  const uniqueMembers = Array.from(
    new Set(project.members.map((m) => m.member_name.trim()).filter(Boolean))
  );

  return (
    <Link
      href={`/projects/${project.project_id}`}
      className={`group flex overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md ${
        isListView ? 'flex-col sm:flex-row' : 'flex-col'
      }`}
    >
      <div
        className={`relative w-full overflow-hidden bg-gradient-to-br ${visual.gradientClass} ${
          isListView ? 'aspect-[16/10] sm:aspect-auto sm:h-40 sm:w-56 sm:shrink-0' : 'aspect-[16/10]'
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
          <div className="flex h-full w-full items-center justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/95 font-mono text-sm font-bold text-[#1e3a8a] shadow-sm transition duration-300 group-hover:scale-105">
              PDF
            </div>
          </div>
        )}

      </div>

      {/* เนื้อหาการ์ดเป็นสัดส่วนตาม Figma หน้า 2 */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div className="space-y-2.5">
          <div>
            <h3 className="line-clamp-2 text-[15px] font-bold leading-snug text-slate-900 group-hover:text-[#1e3a8a]">
              {project.title_th}
            </h3>
            <p className="mt-1 line-clamp-1 text-xs text-slate-400">
              {project.title_en}
            </p>
          </div>

          {project.keywords.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {project.keywords.slice(0, 3).map((kw) => (
                <span
                  key={kw}
                  className="rounded-lg border border-slate-200/90 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                >
                  {kw}
                </span>
              ))}
            </div>
          )}

          <div className="space-y-0.5 border-t border-slate-100 pt-2.5 text-[11.5px] text-slate-500">
            <p className="truncate">ผู้จัดทำ: {uniqueMembers.join(' • ')}</p>
            <p className="truncate">ที่ปรึกษา: {project.advisor_name}</p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-indigo-50/80 py-2.5 text-xs font-bold text-[#1e3a8a] transition group-hover:bg-[#1e3a8a] group-hover:text-white">
          <span>เปิดอ่านเล่มและรายละเอียด</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </div>
      </div>
    </Link>
  );
}
