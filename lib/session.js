import { createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE_NAME = 'mz_session';
export const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function sign(value, secret) {
  return createHmac('sha256', secret).update(value).digest('base64url');
}

function equal(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function credentialsConfigured() {
  return Boolean(
    process.env.DASHBOARD_USER &&
      process.env.DASHBOARD_PASS &&
      process.env.DASHBOARD_SESSION_SECRET,
  );
}

export function checkCredentials(username, password) {
  const secret = process.env.DASHBOARD_SESSION_SECRET;
  const user = process.env.DASHBOARD_USER;
  const pass = process.env.DASHBOARD_PASS;
  if (!secret || !user || !pass) {
    equal(sign('locked', 'moon-zooom'), sign(String(password ?? ''), 'moon-zooom'));
    return false;
  }
  const name = String(username ?? '');
  const given = String(password ?? '');
  if (name.length > 200 || given.length > 200) return false;
  const userOk = equal(sign(name, secret), sign(user, secret));
  const passOk = equal(sign(given, secret), sign(pass, secret));
  return userOk && passOk;
}

export function createSession(username, secret, now = Date.now()) {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: now + MAX_AGE_SECONDS * 1000 }),
  ).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

export function readSession(token, secret, now = Date.now()) {
  if (!token || !secret || !token.includes('.')) return null;
  const payload = token.slice(0, token.lastIndexOf('.'));
  const sig = token.slice(token.lastIndexOf('.') + 1);
  if (!payload || !sig || !equal(sig, sign(payload, secret))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data || typeof data.u !== 'string' || typeof data.exp !== 'number') return null;
    if (data.exp <= now) return null;
    return { username: data.u, exp: data.exp };
  } catch {
    return null;
  }
}

export function sessionCookie(token, { secure = false, maxAge = MAX_AGE_SECONDS } = {}) {
  const parts = [
    `${COOKIE_NAME}=${token}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function readCookie(header, name = COOKIE_NAME) {
  if (!header) return '';
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      return '';
    }
  }
  return '';
}

function headerValue(req, name) {
  const headers = req?.headers;
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    const value = headers.get(name);
    return value == null ? '' : String(value);
  }
  const value = headers[name.toLowerCase()];
  if (value == null) return '';
  return Array.isArray(value) ? value.join(', ') : String(value);
}

export function sessionFromRequest(req) {
  const secret = process.env.DASHBOARD_SESSION_SECRET || '';
  if (!secret) return null;
  return readSession(readCookie(headerValue(req, 'cookie')), secret);
}

export function requestIsSecure(req) {
  const forwarded = headerValue(req, 'x-forwarded-proto');
  if (forwarded) return forwarded.split(',')[0].trim() === 'https';
  if (typeof req?.url === 'string') {
    try {
      if (new URL(req.url).protocol === 'https:') return true;
    } catch {
      // A path-only URL is the local Node server.
    }
  }
  return Boolean(req?.socket?.encrypted);
}
