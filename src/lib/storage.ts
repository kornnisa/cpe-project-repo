/**
 * Storage Adapter สำหรับจัดการไฟล์ใน Private Local Directory (อยู่นอก /public)
 * รองรับ:
 * 1. ตรวจสอบขนาดไฟล์ตามข้อกำหนด UC-05 / UC-07 / UC-09 (50 / 100 / 200 MB)
 * 2. ตรวจสอบ Magic Bytes (ไบต์หัวไฟล์จริง) ป้องกันการปลอมนามสกุลไฟล์
 * 3. ตั้งชื่อไฟล์จัดเก็บจริงด้วย UUID และป้องกันช่องโหว่ Path Traversal
 */
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

// เพดานขนาดไฟล์หน่วยเป็นไบต์ตาม Baseline v1.0 (Use Case.docx)
export const FILE_LIMITS = {
  REPORT: 100 * 1024 * 1024,       // เล่มรายงาน (.pdf) สูงสุด 100 MB
  POSTER: 50 * 1024 * 1024,        // โปสเตอร์ (.pdf, .png, .jpg, .jpeg) สูงสุด 50 MB
  PRESENTATION: 200 * 1024 * 1024, // ไฟล์นำเสนอ (.pdf) สูงสุด 200 MB
  CHAPTER: 50 * 1024 * 1024,       // เอกสารส่งตรวจรายบท (.pdf) สูงสุด 50 MB
} as const;

export type StorageCategory = 'projects' | 'reviews';
export type AllowedMimeType = 'application/pdf' | 'image/png' | 'image/jpeg';

const STORAGE_ROOT = path.resolve(process.cwd(), process.env.STORAGE_ROOT || './storage');
/**
 * ตรวจสอบชนิดไฟล์จริงจากโครงสร้างไบต์เริ่มต้น (Magic Bytes)
 * ป้องกันกรณีผู้ใช้นำไฟล์ชนิดอื่นมาเปลี่ยนนามสกุลเป็น .pdf หรือ .png
 */
export function detectMagicMimeType(buffer: Buffer): AllowedMimeType | null {
  if (buffer.length < 4) return null;

  // PDF: เริ่มต้นด้วย "%PDF" (0x25 0x50 0x44 0x46)
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return 'application/pdf';
  }

  // PNG: เริ่มต้นด้วย 0x89 0x50 0x4E 0x47
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }

  // JPEG/JPG: เริ่มต้นด้วย 0xFF 0xD8 0xFF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  return null;
}

/**
 * แปลง relative path ให้เป็น absolute path อย่างปลอดภัย (ป้องกัน Path Traversal เช่น ../../)
 */
export function resolveSafeStoragePath(relativePath: string): string {
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.resolve(STORAGE_ROOT, normalized);

  if (!fullPath.startsWith(STORAGE_ROOT + path.sep)) {
    throw new Error('เส้นทางไฟล์ไม่ปลอดภัย (ไม่อนุญาตให้เข้าถึงนอกพื้นที่ Private Storage)');
  }
  return fullPath;
}
/**
 * บันทึกไฟล์ลง Private Local Directory พร้อมสร้างชื่อไฟล์ด้วย UUID
 */
export async function savePrivateFile(params: {
  category: StorageCategory;
  buffer: Buffer;
  allowedMimes: AllowedMimeType[];
  maxSizeBytes: number;
}): Promise<{ relativePath: string; detectedMime: AllowedMimeType; fileSize: number }> {
  const { category, buffer, allowedMimes, maxSizeBytes } = params;

  if (buffer.length === 0) {
    throw new Error('ไฟล์มีขนาด 0 ไบต์ ไม่สามารถบันทึกได้');
  }

  if (buffer.length > maxSizeBytes) {
    const maxMB = Math.round(maxSizeBytes / (1024 * 1024));
    throw new Error(`ขนาดไฟล์เกินเกณฑ์ที่กำหนด (สูงสุดไม่เกิน ${maxMB} MB)`);
  }

  const detectedMime = detectMagicMimeType(buffer);
  if (!detectedMime || !allowedMimes.includes(detectedMime)) {
    throw new Error('โครงสร้างไฟล์จริง (Magic Bytes) ไม่ตรงกับชนิดไฟล์ที่ระบบอนุญาต');
  }

  const extMap: Record<AllowedMimeType, string> = {
    'application/pdf': '.pdf',
    'image/png': '.png',
    'image/jpeg': '.jpg',
  };

  const uuidFilename = `${crypto.randomUUID()}${extMap[detectedMime]}`;
  const relativePath = `${category}/${uuidFilename}`;
  const targetDir = resolveSafeStoragePath(category);
  const fullPath = resolveSafeStoragePath(relativePath);

  try {
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(fullPath, buffer);
    return {
      relativePath,
      detectedMime,
      fileSize: buffer.length,
    };
  } catch (err) {
    throw new Error(
      `ไม่สามารถบันทึกไฟล์ลงพื้นที่จัดเก็บได้: ${err instanceof Error ? err.message : 'Unknown error'}`
    );
  }
}
/**
 * อ่านไฟล์จาก Private Local Directory เพื่อส่งสตรีมผ่าน Next.js Route Handler
 */
export async function readPrivateFile(relativePath: string): Promise<Buffer> {
  try {
    const fullPath = resolveSafeStoragePath(relativePath);
    return await fs.readFile(fullPath);
  } catch {
    throw new Error('ไม่พบไฟล์เอกสารในระบบ Private Storage');
  }
}

/**
 * ลบไฟล์ออกจาก Private Local Directory (ใช้สำหรับ Rollback กรณีอัปโหลดหรือบันทึก DB ล้มเหลว)
 */
export async function deletePrivateFile(relativePath: string): Promise<void> {
  try {
    const fullPath = resolveSafeStoragePath(relativePath);
    await fs.unlink(fullPath);
  } catch {
    // ข้ามหากไฟล์ถูกลบไปแล้วหรือไม่มีอยู่จริง
  }
}
