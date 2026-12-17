import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'FirstStore Partner — Store & Picker App',
  description: 'Manage store orders, picking, inventory, and settlements',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
