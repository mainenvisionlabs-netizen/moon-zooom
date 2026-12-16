import { sessionFromRequest } from './lib/session.js';

// This is the whole middleware surface. Public pages, images, CSS, fonts,
// and /js are not listed, so Vercel does not run this file for them.
export const MATCHER = [
  '/dashboard',
  '/dashboard/',
  '/dashboard/:path*',
  '/api/dashboard/:path*',
  '/api/auth/:path*',
];

export const config = {
  matcher: MATCHER,
};

const OPEN = new Set([
  '/dashboard/login.html',
  '/dashboard/login.js',
  '/dashboard/app.css',
]);

const DOCUMENTS = new Set(['/dashboard', '/dashboard/', '/dashboard/index.html']);

export function middlewareMatches(pathname) {
  if (pathname === '/dashboard' || pathname === '/dashboard/') return true;
  if (pathname.startsWith('/dashboard/')) return true;
  if (pathname === '/api/dashboard' || pathname.startsWith('/api/dashboard/')) return true;
  if (pathname === '/api/auth' || pathname.startsWith('/api/auth/')) return true;
  return false;
}

function next() {
  return new Response(null, {
    headers: { 'x-middleware-next': '1' },
  });
}

function rewrite(request, pathname) {
  return new Response(null, {
    headers: { 'x-middleware-rewrite': new URL(pathname, request.url).toString() },
  });
}

function text(status, body) {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'x-robots-tag': 'noindex, nofollow',
      'cache-control': 'private, no-store',
    },
  });
}

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-robots-tag': 'noindex, nofollow',
      'cache-control': 'private, no-store',
    },
  });
}

export function gate(request) {
  const url = new URL(request.url);
  let path = url.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    return { type: 'text', status: 400, body: 'Bad path.' };
  }
  if (path.includes('..') || path.includes('\\') || path.includes('\0')) {
    return { type: 'text', status: 400, body: 'Bad path.' };
  }

  const method = request.method || 'GET';
  if (path === '/api/auth' || path.startsWith('/api/auth/')) {
    return { type: 'next' };
  }
  if (path === '/api/dashboard' || path.startsWith('/api/dashboard/')) {
    if (method !== 'GET' && method !== 'HEAD') return { type: 'json', status: 405, body: { error: 'Use GET.' } };
    if (!sessionFromRequest(request)) return { type: 'json', status: 401, body: { error: 'Sign in required.' } };
    return { type: 'next' };
  }
  if (method !== 'GET' && method !== 'HEAD') return { type: 'text', status: 405, body: 'Use GET.' };
  if (OPEN.has(path)) return { type: 'next' };

  if (!sessionFromRequest(request)) {
    if (DOCUMENTS.has(path)) return { type: 'rewrite', pathname: '/dashboard/login.html' };
    if (path === '/dashboard/app.js') return { type: 'text', status: 401, body: 'Sign in required.' };
    return { type: 'text', status: 404, body: 'Not found.' };
  }
  return { type: 'next' };
}

export default function middleware(request) {
  const decision = gate(request);
  if (decision.type === 'next') return next();
  if (decision.type === 'rewrite') return rewrite(request, decision.pathname);
  if (decision.type === 'json') return json(decision.status, decision.body);
  return text(decision.status, decision.body);
}
