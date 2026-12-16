import { cleanError, getJson } from '../http.js';
import { normalizeItem } from '../items.js';

export function normalizeDepopPayload(json) {
  const rows = Array.isArray(json)
    ? json
    : [].concat(json?.products || [], json?.listings || [], json?.objects || [], json?.items || []);
  return rows
    .map((row, index) => {
      const sold = row.sold === true || ['sold', 'purchased', 'sold_out'].includes(String(row.status || '').toLowerCase());
      const slug = row.slug || row.product_slug;
      return normalizeItem({
        id: row.id || row.product_id || slug,
        title: row.title || row.name || '',
        platform: 'depop',
        price: row.price?.price_amount ?? row.price?.amount ?? row.price,
        currency: row.price?.currency_name || row.currency || 'USD',
        status: sold ? 'sold' : 'listed',
        views: row.views ?? row.view_count ?? null,
        url: row.url || (slug ? `https://www.depop.com/products/${slug}/` : ''),
        listedAt: row.created_at || row.date_created || row.listedAt || null,
      }, index);
    })
    .filter((item) => item.title);
}

export async function loadDepop({ fetchImpl = fetch } = {}) {
  if (!process.env.DEPOP_TOKEN) {
    return {
      mode: 'unconfigured',
      source: 'Depop',
      note: 'Depop has no public seller API. Set DEPOP_TOKEN, and DEPOP_API_URL if you have an endpoint.',
      items: [],
    };
  }
  const username = process.env.DEPOP_USERNAME || 'moonzooomsc';
  const url = process.env.DEPOP_API_URL
    || `https://webapi.depop.com/api/v1/shop/by-username/${encodeURIComponent(username)}/products/?limit=200`;
  try {
    const json = await getJson(url, {
      fetchImpl,
      headers: { authorization: `Bearer ${process.env.DEPOP_TOKEN}` },
    });
    const items = normalizeDepopPayload(json);
    if (!items.length) throw new Error('The Depop response had no products.');
    return { mode: 'live', source: 'Depop', note: 'Listings returned by the Depop endpoint.', items };
  } catch (error) {
    return {
      mode: 'error',
      source: 'Depop',
      note: `Depop request failed (${cleanError(error)}).`,
      items: [],
    };
  }
}
