/**
 * สคริปต์เติมข้อมูลตั้งต้น (Database Seeding) — อัปเดตหมวดหมู่ 3 กลุ่มตาม Figma
 */
import {
  PrismaClient,
  UserRole,
  UserStatus,
  ProjectStatus,
  SubmissionStatus,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 เริ่มต้นการเติมข้อมูลตั้งต้น (Seeding)...');

  // 1. หลักสูตร / ภาคเรียน 3 แบบ
  const programs = [
    { program_id: 'PRG01', program_name: 'ปริญญาตรี 4 ปี (ภาคปกติ)', is_active: true },
    { program_id: 'PRG02', program_name: 'ปริญญาตรี 2 ปี ต่อเนื่อง (ภาคปกติ)', is_active: true },
    { program_id: 'PRG03', program_name: 'ปริญญาตรี 2 ปี ต่อเนื่อง (ภาคสมทบ)', is_active: true },
  ];

  for (const p of programs) {
    await prisma.program.upsert({
      where: { program_id: p.program_id },
      update: { program_name: p.program_name, is_active: p.is_active },
      create: p,
    });
  }

  // 2. หมวดหมู่โครงงาน 3 กลุ่มหลักของสาขาวิศวกรรมคอมพิวเตอร์ (ตาม Figma หน้า 1 & 38)
  const categories = [
    {
      category_id: 'CAT01',
      category_name: 'กลุ่มฮาร์ดแวร์และสถาปัตยกรรมคอมพิวเตอร์',
      is_active: true,
    },
    {
      category_id: 'CAT02',
      category_name: 'กลุ่มการพัฒนาซอฟต์แวร์',
      is_active: true,
    },
    {
      category_id: 'CAT03',
      category_name: 'กลุ่มระบบเครือข่าย',
      is_active: true,
    },
  ];

  for (const c of categories) {
    await prisma.category.upsert({
      where: { category_id: c.category_id },
      update: { category_name: c.category_name, is_active: c.is_active },
      create: c,
    });
  }

  // ปิดใช้งานหมวดหมู่เก่า CAT04 (หากเคย Seed ไว้ก่อนหน้า) เพื่อไม่ให้ซ้ำซ้อนบนหน้าคลัง
  await prisma.category.updateMany({
    where: { category_id: 'CAT04' },
    data: { is_active: false },
  });

  // 3. ปีการศึกษา
  const years = [
    { year_id: 'YR01', year_label: '2567' },
    { year_id: 'YR02', year_label: '2568' },
    { year_id: 'YR03', year_label: '2569' },
  ];

  for (const y of years) {
    await prisma.academicYear.upsert({
      where: { year_id: y.year_id },
      update: { year_label: y.year_label },
      create: y,
    });
  }

  // 4. คำสำคัญตัวอย่าง
  const keywords = [
    { keyword_id: 'KW01', keyword_name: 'Next.js' },
    { keyword_id: 'KW02', keyword_name: 'MySQL' },
    { keyword_id: 'KW03', keyword_name: 'PDF.js' },
    { keyword_id: 'KW04', keyword_name: 'Deep Learning' },
    { keyword_id: 'KW05', keyword_name: 'ESP32' },
  ];

  for (const k of keywords) {
    await prisma.keyword.upsert({
      where: { keyword_id: k.keyword_id },
      update: { keyword_name: k.keyword_name },
      create: k,
    });
  }

  // 5. บัญชีทดสอบ 3 บทบาท
  const adminHash = await bcrypt.hash('Admin@1234', 10);
  const advisorHash = await bcrypt.hash('Advisor@1234', 10);
  const studentHash = await bcrypt.hash('Student@1234', 10);

  await prisma.user.upsert({
    where: { email: 'admin@cpe.ac.th' },
    update: {},
    create: {
      user_id: 'U001',
      email: 'admin@cpe.ac.th',
      password_hash: adminHash,
      full_name: 'นายสมหมาย ดูแลระบบ',
      student_code: null,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.user.upsert({
    where: { email: 'somchai@cpe.ac.th' },
    update: {},
    create: {
      user_id: 'U002',
      email: 'somchai@cpe.ac.th',
      password_hash: advisorHash,
      full_name: 'ผศ.ดร.สมชาย ใจดี',
      student_code: null,
      role: UserRole.ADVISOR,
      status: UserStatus.ACTIVE,
    },
  });

  await prisma.user.upsert({
    where: { email: '6501001@cpe.ac.th' },
    update: {},
    create: {
      user_id: 'U004',
      email: '6501001@cpe.ac.th',
      password_hash: studentHash,
      full_name: 'นายกิตติพงษ์ รักเรียน',
      student_code: '65010001',
      role: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
    },
  });

  // 6. โครงงานตัวอย่าง PRJ001 (อัปเดตให้สังกัด CAT02 กลุ่มการพัฒนาซอฟต์แวร์)
  await prisma.project.upsert({
    where: { project_id: 'PRJ001' },
    update: { category_id: 'CAT02' },
    create: {
      project_id: 'PRJ001',
      title_th: 'เว็บแอปพลิเคชันคลังข้อมูลโครงงานวิศวกรรมคอมพิวเตอร์',
      title_en: 'Computer Engineering Project Repository Web Application',
      abstract:
        'โครงงานนี้พัฒนาเว็บแอปพลิเคชันกลางสำหรับจัดเก็บและสืบค้นโครงงานวิศวกรรมคอมพิวเตอร์ พร้อมระบบส่งตรวจเอกสารรายบทออนไลน์และขีดเขียนข้อเสนอแนะบนไฟล์ PDF ผ่าน PDF.js',
      status: ProjectStatus.DRAFT,
      advisor_id: 'U002',
      category_id: 'CAT02',
      year_id: 'YR03',
      program_id: 'PRG01',
      created_by: 'U004',
    },
  });

  await prisma.projectMember.upsert({
    where: { member_id: 'MEM01' },
    update: {},
    create: {
      member_id: 'MEM01',
      project_id: 'PRJ001',
      user_id: 'U004',
      member_name: 'นายกิตติพงษ์ รักเรียน',
      student_code: '65010001',
    },
  });

  await prisma.projectKeyword.upsert({
    where: { project_id_keyword_id: { project_id: 'PRJ001', keyword_id: 'KW03' } },
    update: {},
    create: { project_id: 'PRJ001', keyword_id: 'KW03' },
  });

  await prisma.chapterSubmission.upsert({
    where: { submission_id: 'SUB001' },
    update: {},
    create: {
      submission_id: 'SUB001',
      project_id: 'PRJ001',
      chapter_title: 'บทที่ 1 บทนำ',
      version_number: 1,
      file_name: 'sample-chapter1.pdf',
      file_path: 'reviews/sample-chapter1.pdf',
      file_size: 102400,
      student_note: 'ส่งตรวจบทที่ 1 รอบแรกครับ',
      status: SubmissionStatus.PENDING,
      submitted_by: 'U004',
    },
  });

  console.log('✅ อัปเดตหมวดหมู่ 3 กลุ่มหลักและข้อมูลตั้งต้นเรียบร้อยแล้ว!');
}

main()
  .catch((error) => {
    console.error('❌ เกิดข้อผิดพลาดขณะเติมข้อมูลตั้งต้น:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
