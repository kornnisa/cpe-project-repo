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
      </body>
    </html>
  );
}
