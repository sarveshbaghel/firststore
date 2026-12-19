import type { Metadata } from 'next';
import './globals.css';
import { PartnerProvider } from '../lib/partner-context';
import { PartnerShell } from '../components/PartnerShell';

export const metadata: Metadata = {
  title: 'FirstStore Partner — Store & Picker App',
  description: 'Franchise store order management, picking, inventory, and earnings.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <PartnerProvider>
          <PartnerShell>{children}</PartnerShell>
        </PartnerProvider>
      </body>
    </html>
  );
}
