import type { Metadata } from 'next';
import { CustomerProvider } from '@/lib/customer-context';
import { GoogleAnalytics } from '@/components/GoogleAnalytics';
import './globals.css';

export const metadata: Metadata = {
  title: 'FirstStore — 10–15 Minute Delivery',
  description: 'Groceries and essentials delivered in 10–15 minutes from your local FirstStore',
  manifest: '/manifest.json',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <GoogleAnalytics />
        <CustomerProvider>{children}</CustomerProvider>
      </body>
    </html>
  );
}
