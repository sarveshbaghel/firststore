export default function robots() {
  return {
    rules: [{userAgent:'*',allow:'/',disallow:['/admin','/partner','/rider','/shop/cart','/shop/checkout','/shop/orders','/shop/account','/v1']}],
    sitemap: (process.env.NEXT_PUBLIC_APP_ORIGIN || 'https://firststore.in') + '/sitemap.xml'
  };
}
