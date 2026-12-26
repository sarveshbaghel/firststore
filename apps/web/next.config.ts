import dotenv from 'dotenv';
import path from 'node:path';
import type { NextConfig } from 'next';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const csp = [
  "default-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'",
  "script-src 'self' 'unsafe-inline' " + (process.env.NODE_ENV === 'development' ? "'unsafe-eval' " : '') +
    "https://www.googletagmanager.com https://www.google.com https://www.gstatic.com https://apis.google.com https://checkout.razorpay.com https://www.recaptcha.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.googleapis.com https://*.google-analytics.com https://*.analytics.google.com https://*.google.com https://*.razorpay.com https://*.firebaseapp.com https://*.openstreetmap.org",
  "frame-src 'self' https://*.firebaseapp.com https://*.google.com https://*.recaptcha.net https://*.razorpay.com",
].join('; ');

const config: NextConfig = {
  transpilePackages: ['@firststore/shared'],
  experimental: { cpus: 2 },
  poweredByHeader: false,
  async rewrites() {
    const api = process.env.SPLIT_API_ORIGIN;
    return api ? [{source:'/v1/:path*', destination: api + '/v1/:path*'}] : [];
  },
  async headers() {
    return [
      {source:'/:path*', headers:[
        {key:'Content-Security-Policy', value:csp},
        {key:'X-Frame-Options', value:'DENY'},
        {key:'X-Content-Type-Options', value:'nosniff'},
        {key:'Referrer-Policy', value:'strict-origin-when-cross-origin'},
        {key:'Permissions-Policy', value:'camera=(), microphone=(), geolocation=(self), payment=(self), usb=()'},
      ]},
      {source:'/rider/sw.js',headers:[{key:'Service-Worker-Allowed',value:'/rider'}]},
      ...['admin','partner','rider','shop/account','shop/checkout','shop/orders'].map(path => ({
        source:'/' + path + '/:path*', headers:[{key:'Cache-Control', value:'private, no-store'}]
      }))
    ];
  }
};
export default config;
