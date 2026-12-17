/**
 * โครงสร้างข้อมูลรอยขีดเขียน PDF (Normalized Coordinates 0.0 - 1.0)
 * อ้างอิงสมการการแปลงพิกัด (Normalization / Denormalization) ในบทที่ 2
 */
import { z } from 'zod';

// กฎตรวจสอบพิกัดแต่ละจุด [x_norm, y_norm] ต้องอยู่ในช่วง [0, 1] เท่านั้น
export const normalizedPointSchema = z.tuple([
  z.number().min(0).max(1),
  z.number().min(0).max(1),
]);

// กฎตรวจสอบเส้นขีดเขียน 1 เส้น
export const annotationStrokeSchema = z.object({
  id: z.string().min(1).max(64),
  tool: z.enum(['pen']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'รูปแบบสีต้องเป็น Hex เช่น #ef4444'),
  widthNorm: z.number().gt(0).lte(0.05),
  points: z.array(normalizedPointSchema).min(1).max(10000),
});

// โครงสร้าง JSON ที่เก็บลงคอลัมน์ annotation_data ของตาราง pdf_annotations
export const pageAnnotationDataSchema = z.object({
  strokes: z.array(annotationStrokeSchema).max(2000),
});

// กฎตรวจสอบ Request Body ของ API บันทึกรอยขีดเขียน
export const saveAnnotationRequestSchema = z.object({
  pageNumber: z.number().int().min(1).max(65535),
  annotationData: pageAnnotationDataSchema,
});

export type NormalizedPoint = z.infer<typeof normalizedPointSchema>;
export type AnnotationStroke = z.infer<typeof annotationStrokeSchema>;
export type PageAnnotationData = z.infer<typeof pageAnnotationDataSchema>;

/** จำกัดค่าให้อยู่ในช่วง [0, 1] ป้องกันจุดวาดหลุดออกนอกขอบกระดาษ PDF */
export function clamp01(value: number): number {
  if (value < 0) return 0;
  if (value > 1) return 1;
  return Number(value.toFixed(4));
}

/**
 * สมการ (2.1) และ (2.2): แปลงพิกัดท้องถิ่น (CSS px) เป็นพิกัดสัดส่วน [0, 1]
 */
export function normalizePoint(
  xLocal: number,
  yLocal: number,
  width: number,
  height: number
): NormalizedPoint {
  if (width <= 0 || height <= 0) return [0, 0];
  return [clamp01(xLocal / width), clamp01(yLocal / height)];
}

/**
 * สมการ (2.3): แปลงพิกัดสัดส่วน [0, 1] กลับเป็นพิกัดพิกเซลจริงของหน้าจอปลายทาง
 */
export function denormalizePoint(
  point: NormalizedPoint,
  width: number,
  height: number
): { x: number; y: number } {
  return {
    x: point[0] * width,
    y: point[1] * height,
  };
}

/**
 * คำนวณระยะห่างจากจุดที่แตะยางลบ (px, py) ไปยังส่วนของเส้นตรง (x1,y1)-(x2,y2)
 * ใช้สำหรับเครื่องมือยางลบแบบลบเฉพาะเส้นที่ลากผ่าน (Stroke Eraser)
 */
export function distanceToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) return Math.hypot(px - x1, py - y1);

  let t = ((px - x1) * dx + (py - y1) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}
