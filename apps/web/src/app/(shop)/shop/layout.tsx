import type { Metadata } from 'next';
import { CustomerProvider } from '@/lib/shop/customer-context';


export const metadata: Metadata = {
  title: 'FirstStore — 10–15 Minute Delivery',
  description: 'Groceries and essentials delivered in 10–15 minutes from your local FirstStore',
  manifest: '/manifests/customer.json',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shop-surface min-h-screen antialiased">
        <CustomerProvider>{children}</CustomerProvider>
      </div>
  );
}
