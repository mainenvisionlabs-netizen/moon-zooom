export const DATA_CACHE_CONTROL = 'private, s-maxage=3600, stale-while-revalidate=86400';
export const ROBOTS = 'noindex, nofollow';

export function sendJson(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-robots-tag', ROBOTS);
  res.setHeader('cache-control', 'private, no-store');
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  res.end(JSON.stringify(body));
}

export async function readBody(req, limit = 4096) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let raw = '';
  if (Buffer.isBuffer(req.body)) raw = req.body.toString('utf8');
  else if (typeof req.body === 'string') raw = req.body;
  else if (req[Symbol.asyncIterator]) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) {
        const error = new Error('Body is too large.');
        error.status = 413;
        throw error;
      }
      chunks.push(Buffer.from(chunk));
    }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  if (!raw) return {};
  const type = String(req.headers?.['content-type'] || req.headers?.['Content-Type'] || '');
  if (type.includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(raw));
  }
  return JSON.parse(raw);
}

export function sameOrigin(req) {
  const origin = req.headers?.origin || req.headers?.Origin;
  if (!origin) return true;
  const host = String(req.headers?.['x-forwarded-host'] || req.headers?.host || '')
    .split(',')[0]
    .trim();
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function clientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'] || req.headers?.['X-Forwarded-For'];
  if (forwarded) return String(forwarded).split(',')[0].trim();
  return req.socket?.remoteAddress || 'local';
}

export function cleanError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/access_token=[^&\s]+/gi, 'access_token=redacted')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/g, 'Bearer redacted')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

export async function getJson(url, { fetchImpl = fetch, headers = {}, timeout = 8000, method = 'GET', body } = {}) {
  const response = await fetchImpl(url, {
    method,
    headers: { accept: 'application/json', 'user-agent': 'MoonZooomDashboard/1.0', ...headers },
    body,
    signal: AbortSignal.timeout(timeout),
  });
  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }
  if (!response.ok) {
    const detail = parsed && (parsed.error_description || parsed.error || parsed.message);
    const reason = typeof detail === 'string' ? detail : response.statusText;
    throw new Error(`${response.status} ${reason}`.trim());
  }
  if (parsed == null) throw new Error(`${response.status} response was not JSON`);
  return parsed;
}
