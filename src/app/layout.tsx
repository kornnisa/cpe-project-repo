import type { Metadata } from 'next';
import { IBM_Plex_Sans_Thai, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import Navbar from '@/components/Navbar';
import { getCurrentUser } from '@/lib/auth';

const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex-thai',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: 'CPE Project Hub | คลังข้อมูลโครงงานวิศวกรรมคอมพิวเตอร์',
  description:
    'คลังข้อมูลโครงงานและระบบส่งตรวจเอกสารรายบท สาขาวิชาวิศวกรรมคอมพิวเตอร์',
};

export const instant = false;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser();

  return (
    <html lang="th" className={`${ibmPlexSansThai.variable} ${jetbrainsMono.variable}`}>
      <body className="flex min-h-screen flex-col font-sans text-slate-900 antialiased">
        <Navbar user={user} />

        <div className="flex-1">{children}</div>

        <footer className="mt-14 border-t border-slate-200/90 bg-white/80">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:px-6">
            <span className="font-medium text-slate-700">
              CPE Project Hub • สาขาวิชาวิศวกรรมคอมพิวเตอร์
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              4YR • 2YR • 2YS
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
