import type { Metadata } from 'next';

import { PartnerProvider } from '@/lib/partner/partner-context';
import { PartnerShell } from '@/components/partner/PartnerShell';

export const metadata: Metadata = {
  title: 'FirstStore Partner — Store & Picker App',
  description: 'Franchise store order management, picking, inventory, and earnings.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="partner-surface min-h-screen antialiased">
        <PartnerProvider>
          <PartnerShell>{children}</PartnerShell>
        </PartnerProvider>
      </div>
  );
}
