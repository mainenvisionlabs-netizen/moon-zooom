import { readBody, sameOrigin, sendJson } from '../../lib/http.js';
import { requestIsSecure, sessionCookie } from '../../lib/session.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Use POST.' });
    return;
  }
  if (!sameOrigin(req)) {
    sendJson(res, 403, { error: 'Log out has to come from this site.' });
    return;
  }
  try {
    await readBody(req, 256);
  } catch {
    // An empty body is a valid log out.
  }
  res.setHeader('set-cookie', sessionCookie('', { secure: requestIsSecure(req), maxAge: 0 }));
  sendJson(res, 200, { ok: true });
}
