import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'FirstStore — Quick Commerce Store Platform',
  description:
    'Franchise-driven quick commerce platform with Customer, Partner, Rider, and Admin web apps powered by one shared Express API.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
