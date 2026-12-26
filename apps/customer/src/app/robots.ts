import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://firststorecustomer-blond.vercel.app').replace(/\/+$/, '');
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/categories', '/search'],
      disallow: ['/cart', '/checkout', '/orders', '/account'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
