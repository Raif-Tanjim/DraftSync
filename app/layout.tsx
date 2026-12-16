import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { TopNavbar } from '@/components/TopNavbar';
import { getActiveUser, getAllUsers } from '@/lib/auth';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'DraftSync',
  description: 'DraftSync — Lightweight collaborative document editor inspired by Linear and Outline',
};

export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [activeUser, users] = await Promise.all([getActiveUser(), getAllUsers()]);

  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-zinc-50 text-zinc-900">
        <TopNavbar activeUser={activeUser} users={users} />
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
