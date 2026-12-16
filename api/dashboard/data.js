import { DATA_CACHE_CONTROL, sendJson } from '../../lib/http.js';
import { clearCache } from '../../lib/cache.js';
import { loadDashboard } from '../../lib/sources/index.js';
import { sessionFromRequest } from '../../lib/session.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Use GET.' });
    return;
  }
  if (!sessionFromRequest(req)) {
    sendJson(res, 401, { error: 'Sign in required.' });
    return;
  }
  const refresh = req.query?.refresh === '1' || req.query?.refresh === 'true';
  try {
    const data = await loadDashboard({ refresh });
    sendJson(res, 200, data, {
      'cache-control': refresh ? 'private, no-store' : DATA_CACHE_CONTROL,
      vary: 'Cookie',
    });
  } catch {
    sendJson(res, 500, { error: 'The dashboard data could not be loaded.' });
  }
}

export { clearCache };
