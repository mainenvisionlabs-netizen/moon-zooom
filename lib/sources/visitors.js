import { cleanError, getJson } from '../http.js';
import { sampleVisitors } from './sample.js';

function configured() {
  return Boolean(process.env.GOATCOUNTER_API_KEY && (process.env.GOATCOUNTER_CODE || process.env.GOATCOUNTER_API_BASE));
}

function baseUrl() {
  if (process.env.GOATCOUNTER_API_BASE) return process.env.GOATCOUNTER_API_BASE.replace(/\/$/, '');
  return `https://${String(process.env.GOATCOUNTER_CODE).toLowerCase()}.goatcounter.com`;
}

export function normalizeGoatCounter({ total, hits, refs }) {
  const series = (total?.stats || [])
    .map((row) => ({
      date: String(row.day || '').slice(0, 10),
      visitors: Number(row.daily) || 0,
    }))
    .filter((row) => row.date);
  const pages = (hits?.hits || [])
    .filter((row) => !row.event)
    .map((row) => ({ path: row.path || '/', visitors: Number(row.count) || 0 }))
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, 6);
  const sources = (refs?.stats || [])
    .map((row) => ({ label: row.name || 'Unknown', visitors: Number(row.count) || 0 }))
    .filter((row) => row.visitors > 0)
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, 6);
  return {
    total: Number(total?.total) || series.reduce((sum, row) => sum + row.visitors, 0),
    series,
    pages,
    sources,
  };
}

export async function loadVisitors({ fetchImpl = fetch, now = new Date() } = {}) {
  if (!configured()) {
    const sample = sampleVisitors(now);
    if (process.env.GOATCOUNTER_CODE && !process.env.GOATCOUNTER_API_KEY) {
      sample.note = 'GOATCOUNTER_CODE is set, but stats stay sample until GOATCOUNTER_API_KEY is set. Public pages are left unchanged.';
    }
    return sample;
  }
  const end = now;
  const start = new Date(end.getTime() - 30 * 86_400_000);
  const query = new URLSearchParams({
    start: start.toISOString(),
    end: end.toISOString(),
    limit: '50',
  });
  const headers = { authorization: `Bearer ${process.env.GOATCOUNTER_API_KEY}` };
  try {
    const root = baseUrl();
    const [total, hits, refs] = await Promise.all([
      getJson(`${root}/api/v0/stats/total?${query}`, { fetchImpl, headers }),
      getJson(`${root}/api/v0/stats/hits?${query}`, { fetchImpl, headers }),
      getJson(`${root}/api/v0/stats/toprefs?${query}`, { fetchImpl, headers }).catch(() => ({ stats: [] })),
    ]);
    const normalized = normalizeGoatCounter({ total, hits, refs });
    return {
      mode: 'live',
      provider: 'GoatCounter',
      ...normalized,
      note: refs?.stats ? 'Visitors from GoatCounter for the last 30 days.' : 'Visitors from GoatCounter. Referrers did not load.',
    };
  } catch (error) {
    const sample = sampleVisitors(now);
    sample.note = `GoatCounter request failed (${cleanError(error)}). Showing sample data.`;
    return sample;
  }
}
