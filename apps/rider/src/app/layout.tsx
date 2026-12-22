import type { Metadata, Viewport } from 'next';
import './globals.css';
import { RiderProvider } from '../lib/rider-context';
import { RiderShell } from '../components/RiderShell';

export const metadata: Metadata = {
  title: 'FirstStore Rider — Delivery Partner App',
  description: 'Receive delivery tasks, navigate, verify handover & delivery OTPs, track earnings.',
  manifest: '/manifest.json',
};

export const viewport: Viewport = {
  themeColor: '#1F7A4D',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <RiderProvider>
          <RiderShell>{children}</RiderShell>
        </RiderProvider>
      </body>
    </html>
  );
}
