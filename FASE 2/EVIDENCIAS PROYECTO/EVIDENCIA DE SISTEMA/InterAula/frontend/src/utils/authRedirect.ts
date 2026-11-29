/** Keep the requested in-app location, including its filters and focused section. */
export function authRedirectTarget(from: unknown): string {
  const location = typeof from === 'string' ? from :
    from && typeof from === 'object' && 'pathname' in from ? from as {pathname: unknown; search?: unknown; hash?: unknown} : null;
  const target = typeof location === 'string' ? location :
    location && typeof location.pathname === 'string' ? location.pathname +
      (typeof location.search === 'string' ? location.search : '') +
      (typeof location.hash === 'string' ? location.hash : '') : '';
  if (!target.startsWith('/') || target.startsWith('//') || /[\\\s]/.test(target)) return '/dashboard';
  const pathname = target.split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase();
  if (['/login', '/register', '/forgot-password', '/update-password', '/auth/callback'].includes(pathname)) return '/dashboard';
  return target;
}
