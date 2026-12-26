import type { Metadata, Viewport } from 'next';

import { RiderProvider } from '@/lib/rider/rider-context';
import { RiderShell } from '@/components/rider/RiderShell';

export const metadata: Metadata = {
  title: 'FirstStore Rider — Delivery Partner App',
  description: 'Receive delivery tasks, navigate, verify handover & delivery OTPs, track earnings.',
  manifest: '/manifests/rider.json',
};

export const viewport: Viewport = {
  themeColor: '#1F7A4D',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="rider-surface min-h-screen antialiased">
        <RiderProvider>
          <RiderShell>{children}</RiderShell>
        </RiderProvider>
      </div>
  );
}
