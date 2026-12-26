import { NextRequest, NextResponse } from 'next/server';

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const role = path.split('/')[1];
  if (path === '/rider/sw.js' || path === '/' + role + '/login' ||
      /^\/(partner|rider)\/(signup|status)$/.test(path)) return NextResponse.next();
  if (!req.cookies.has('fs_' + role + '_access') && !req.cookies.has('fs_' + role + '_refresh')) {
    return NextResponse.redirect(new URL('/' + role + '/login', req.url));
  }
  return NextResponse.next();
}
export const config = {matcher:['/admin/:path*','/partner/:path*','/rider/:path*']};
