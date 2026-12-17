import type { Metadata } from 'next';
import { Noto_Sans_Thai } from 'next/font/google';
import { connection } from 'next/server';
import { Suspense } from 'react';
import './globals.css';
import Navbar from '@/components/Navbar';
import { getCurrentUser } from '@/lib/auth';

const notoSansThai = Noto_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-noto-sans-thai',
});

export const metadata: Metadata = {
  title: 'คลังข้อมูลโครงงานวิศวกรรมคอมพิวเตอร์ | CPE Project Repository',
  description:
    'เว็บแอปพลิเคชันคลังข้อมูลโครงงานและระบบส่งตรวจเอกสารรายบทออนไลน์ สาขาวิชาวิศวกรรมคอมพิวเตอร์',
};

async function NavbarWithUser() {
  await connection();
  const user = await getCurrentUser();
  return <Navbar user={user} />;
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body
        className={`${notoSansThai.className} min-h-screen bg-slate-50 text-slate-900 antialiased`}
      >
        <Suspense
          fallback={<div className="h-16 border-b border-slate-200 bg-white" />}
        >
          <NavbarWithUser />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
