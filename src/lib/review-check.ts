/**
 * ตัวช่วยตรวจสอบสถานะการผ่านการตรวจรายบทจากอาจารย์ที่ปรึกษา (BR-06, UC-08, AD-02 D5)
 * - หากโครงงานไม่เคยส่งตรวจรายบทเลย (Direct Upload) -> ผ่านเกณฑ์ (canApprove = true)
 * - หากเคยส่งตรวจรายบทในส่วนที่ 2 -> ตรวจสอบเวอร์ชันล่าสุดของทุกบทว่าต้องเป็น APPROVED ทั้งหมด
 */
import type { SubmissionStatus } from '@prisma/client';

export interface ChapterSubmissionLite {
  submission_id: string;
  chapter_title: string;
  version_number: number;
  status: SubmissionStatus;
}

export interface AdvisorApprovalCheck {
  hasChapterReview: boolean;
  canApprove: boolean;
  totalChapters: number;
  approvedChapters: number;
  pendingChapters: number;
  revisionChapters: number;
  blockingChapters: Array<{
    chapter_title: string;
    version_number: number;
    status: SubmissionStatus;
  }>;
  summaryText: string;
}

export function evaluateAdvisorApproval(
  submissions: ChapterSubmissionLite[]
): AdvisorApprovalCheck {
  if (submissions.length === 0) {
    return {
      hasChapterReview: false,
      canApprove: true,
      totalChapters: 0,
      approvedChapters: 0,
      pendingChapters: 0,
      revisionChapters: 0,
      blockingChapters: [],
      summaryText: 'ส่งขึ้นคลังโดยตรง (ไม่ผ่านระบบตรวจรายบท)',
    };
  }

  // เลือกเวอร์ชันล่าสุด (version_number สูงสุด) ของแต่ละหัวข้อบท (chapter_title)
  const latestMap = new Map<string, ChapterSubmissionLite>();
  for (const sub of submissions) {
    const existing = latestMap.get(sub.chapter_title);
    if (!existing || sub.version_number > existing.version_number) {
      latestMap.set(sub.chapter_title, sub);
    }
  }

  const latestList = Array.from(latestMap.values());
  const approvedChapters = latestList.filter((s) => s.status === 'APPROVED').length;
  const pendingChapters = latestList.filter((s) => s.status === 'PENDING').length;
  const revisionChapters = latestList.filter(
    (s) => s.status === 'REVISION_REQUIRED'
  ).length;

  const blockingChapters = latestList
    .filter((s) => s.status !== 'APPROVED')
    .map((s) => ({
      chapter_title: s.chapter_title,
      version_number: s.version_number,
      status: s.status,
    }));

  const canApprove = blockingChapters.length === 0;

  return {
    hasChapterReview: true,
    canApprove,
    totalChapters: latestList.length,
    approvedChapters,
    pendingChapters,
    revisionChapters,
    blockingChapters,
    summaryText: canApprove
      ? `ผ่านการตรวจแก้ไขและอนุมัติจากอาจารย์ที่ปรึกษาครบแล้ว (${approvedChapters}/${latestList.length} บท)`
      : `ยังไม่ผ่านอาจารย์ที่ปรึกษาครบทุกบท (ผ่าน ${approvedChapters}/${latestList.length} บท • ค้างตรวจ ${pendingChapters} บท • รอแก้ไข ${revisionChapters} บท)`,
  };
}
