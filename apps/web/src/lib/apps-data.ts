export type AppId = 'customer' | 'partner' | 'rider';

export interface PlatformAppInfo {
  id: AppId;
  name: string;
  role: string;
  description: string;
  url: string;
}

export const PLATFORM_APPS: PlatformAppInfo[] = [
  {
    id: 'customer',
    name: 'Customer',
    role: 'Storefront',
    description:
      'Browse local dark-store inventory, add essentials to cart, and track delivery live.',
    url: '/shop',
  },
  {
    id: 'partner',
    name: 'Partner',
    role: 'Store Operations',
    description:
      'Accept incoming orders, pack against a live timer, and hand over with a 4-digit code.',
    url: '/partner',
  },
  {
    id: 'rider',
    name: 'Rider',
    role: 'Delivery Partner',
    description:
      'Receive dispatch offers, verify customer delivery via OTP, and track cash on delivery.',
    url: '/rider',
  },
];
