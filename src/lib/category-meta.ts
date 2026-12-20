/**
 * โทนสีภาพปกของหมวดหมู่โครงงาน
 */

export interface CategoryVisualMeta {
  gradientClass: string;
}

export function getCategoryVisualMeta(categoryName: string): CategoryVisualMeta {
  const name = categoryName.toLowerCase();

  if (
    name.includes('ฮาร์ดแวร์') ||
    name.includes('สถาปัตยกรรม') ||
    name.includes('iot') ||
    name.includes('embed') ||
    name.includes('hard')
  ) {
    return {
      gradientClass: 'from-emerald-200/80 via-teal-100/80 to-cyan-100/70',
    };
  }

  if (
    name.includes('ซอฟต์แวร์') ||
    name.includes('software') ||
    name.includes('web') ||
    name.includes('ai') ||
    name.includes('data')
  ) {
    return {
      gradientClass: 'from-blue-200/85 via-indigo-100/80 to-sky-100/70',
    };
  }

  if (
    name.includes('เครือข่าย') ||
    name.includes('network') ||
    name.includes('wireless') ||
    name.includes('cyber')
  ) {
    return {
      gradientClass: 'from-violet-200/80 via-indigo-100/80 to-purple-100/70',
    };
  }

  return {
    gradientClass: 'from-slate-200/80 via-blue-100/70 to-indigo-100/70',
  };
}
