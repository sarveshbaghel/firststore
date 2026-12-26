export default function sitemap() {
  return ['/', '/shop', '/shop/categories', '/shop/feedback'].map(path => ({
    url:new URL(path, process.env.NEXT_PUBLIC_APP_ORIGIN || 'https://firststore.in').href
  }));
}
