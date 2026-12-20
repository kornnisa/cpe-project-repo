export interface ProgramMeta {
  shortCode: string;
  shortThai: string;
  badgeClass: string;
}

export function getProgramMeta(programName: string, programId?: string): ProgramMeta {
  const name = programName.trim();

  if (name.includes('4 ปี') || programId === 'PRG01') {
    return {
      shortCode: '4YR',
      shortThai: '4 ปี ปกติ',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    };
  }

  if (name.includes('สมทบ') || programId === 'PRG03') {
    return {
      shortCode: '2YS',
      shortThai: '2 ปี สมทบ',
      badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    };
  }

  if (name.includes('2 ปี') || name.includes('ต่อเนื่อง') || programId === 'PRG02') {
    return {
      shortCode: '2YR',
      shortThai: '2 ปี ปกติ',
      badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    };
  }

  const fallback = programId
    ? programId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'CPE'
    : 'GEN';

  return {
    shortCode: fallback,
    shortThai: name,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

export function formatCpeProjectCode(params: {
  yearLabel: string;
  programName: string;
  programId?: string;
}): string {
  const { shortCode } = getProgramMeta(params.programName, params.programId);
  return `CPE-${params.yearLabel}-${shortCode}`;
}

export function buildThaiCitation(params: {
  members: string[];
  yearLabel: string;
  titleTh: string;
  programName: string;
  cpeCode: string;
}): string {
  const authors = params.members.length > 0 ? params.members.join(', ') : 'คณะผู้จัดทำโครงงาน';
  return `${authors}. (${params.yearLabel}). ${params.titleTh} [${params.cpeCode} • ${params.programName}]. ปริญญานิพนธ์วิศวกรรมศาสตรบัณฑิต สาขาวิชาวิศวกรรมคอมพิวเตอร์.`;
}
