'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookOpen, LoaderCircle, Search } from 'lucide-react';
import { formatCpeProjectCode } from '@/lib/project-code';

interface SearchProjectHit {
  project_id: string;
  title_th: string;
  academicYear: { year_label: string };
  category: { category_name: string };
  program: { program_id: string; program_name: string };
}

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export default function CommandSearchModal({ open, onClose }: CommandSearchModalProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchProjectHit[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    if (!open) return;

    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        setIsSearching(true);
        try {
          const params = new URLSearchParams();
          if (query.trim()) params.set('q', query.trim());
          const response = await fetch(`/api/projects?${params.toString()}`, {
            cache: 'no-store',
          });
          if (!response.ok) throw new Error('search failed');
          const data: unknown = await response.json();
          const projects =
            typeof data === 'object' && data !== null && 'projects' in data
              ? (data as { projects?: unknown }).projects
              : [];
          if (!cancelled) setResults(Array.isArray(projects) ? projects.slice(0, 7) : []);
        } catch {
          if (!cancelled) setResults([]);
        } finally {
          if (!cancelled) setIsSearching(false);
        }
      })();
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const handleGoProject = (projectId: string) => {
    onClose();
    router.push(`/projects/${projectId}`);
  };

  const handleGoAll = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onClose();
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    router.push(`/projects${qs}`);
  };

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="ค้นหาโครงงานด่วน">
      <button
        type="button"
        aria-label="ปิดการค้นหา"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-slate-900/50 backdrop-blur-sm"
      />

      <div className="relative mx-auto mt-20 w-full max-w-xl px-4">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <form onSubmit={handleGoAll} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5">
            <Search className="h-4 w-4 shrink-0 text-blue-600" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ค้นหาชื่อโครงงาน, รหัส CPE, ผู้จัดทำ หรือคำสำคัญ..."
              className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
            {isSearching && <LoaderCircle className="h-4 w-4 animate-spin text-slate-400" />}
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-200 px-2 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100"
            >
              ESC
            </button>
          </form>

          <div className="max-h-80 overflow-y-auto p-2">
            {results.length === 0 && !isSearching ? (
              <div className="py-10 text-center text-xs text-slate-400">
                <BookOpen className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                ไม่พบโครงงานที่ตรงกับคำค้นหา
              </div>
            ) : (
              results.map((project) => {
                const cpeCode = formatCpeProjectCode({
                  yearLabel: project.academicYear.year_label,
                  programName: project.program.program_name,
                  programId: project.program.program_id,
                });

                return (
                  <button
                    key={project.project_id}
                    type="button"
                    onClick={() => handleGoProject(project.project_id)}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-blue-50/60"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-600">{cpeCode}</span>
                        <span className="text-[11px] text-slate-400">{project.category.category_name}</span>
                      </div>
                      <p className="mt-0.5 truncate text-sm font-medium text-slate-800 group-hover:text-blue-700">
                        {project.title_th}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-blue-600" />
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
