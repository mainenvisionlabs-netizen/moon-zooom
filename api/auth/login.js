import { clientIp, readBody, sameOrigin, sendJson } from '../../lib/http.js';
import {
  checkCredentials,
  createSession,
  credentialsConfigured,
  requestIsSecure,
  sessionCookie,
} from '../../lib/session.js';

const failures = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const LIMIT = 8;

function recentFailures(ip, now) {
  const stamps = (failures.get(ip) || []).filter((stamp) => now - stamp < WINDOW_MS);
  failures.set(ip, stamps);
  return stamps;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Use POST.' });
    return;
  }
  if (!sameOrigin(req)) {
    sendJson(res, 403, { error: 'Sign-in has to come from this site.' });
    return;
  }
  const ip = clientIp(req);
  if (recentFailures(ip, Date.now()).length >= LIMIT) {
    sendJson(res, 429, { error: 'Too many attempts. Wait a few minutes and try again.' });
    return;
  }
  let body;
  try {
    body = await readBody(req);
  } catch (error) {
    sendJson(res, error.status || 400, { error: 'The sign-in form could not be read.' });
    return;
  }
  if (!credentialsConfigured()) {
    checkCredentials(body.username, body.password);
    sendJson(res, 401, {
      ok: false,
      locked: true,
      error: 'This dashboard is locked until the server environment is set.',
    });
    return;
  }
  if (!checkCredentials(body.username, body.password)) {
    recentFailures(ip, Date.now()).push(Date.now());
    sendJson(res, 401, { ok: false, locked: false, error: 'Those credentials didn’t match.' });
    return;
  }
  failures.delete(ip);
  const token = createSession(process.env.DASHBOARD_USER, process.env.DASHBOARD_SESSION_SECRET);
  res.setHeader('set-cookie', sessionCookie(token, { secure: requestIsSecure(req) }));
  sendJson(res, 200, { ok: true });
}

export function resetLoginLimits() {
  failures.clear();
}
