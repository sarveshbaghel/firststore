import type { Metadata } from 'next';
import { AuthProvider } from '@/lib/admin/auth-context';


export const metadata: Metadata = {
  title: 'FirstStore Admin Panel',
  description: 'Head-office operations, franchises, catalogue, orders, and settlements',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin-surface min-h-screen text-espresso-900">
        <AuthProvider>{children}</AuthProvider>
      </div>
  );
}
