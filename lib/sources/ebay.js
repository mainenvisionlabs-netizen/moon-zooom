import { cleanError, getJson } from '../http.js';
import { normalizeItem } from '../items.js';

function host() {
  return process.env.EBAY_ENVIRONMENT === 'sandbox' ? 'https://api.sandbox.ebay.com' : 'https://api.ebay.com';
}

function yyyymmdd(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function normalizeEbay({ inventoryItems = [], offers = [], traffic = [] } = {}) {
  const titles = new Map();
  for (const item of inventoryItems) {
    const sku = item.sku || item.skuId;
    if (sku) titles.set(String(sku), item.product?.title || item.title || String(sku));
  }
  const views = new Map();
  for (const record of traffic) {
    const id = record.dimensionValues?.[0]?.value;
    const value = Number(record.metricValues?.[0]?.value);
    if (id && Number.isFinite(value)) views.set(String(id), value);
  }
  const items = [];
  for (const offer of offers) {
    const status = String(offer.status || '').toUpperCase();
    const listingStatus = String(offer.listing?.listingStatus || '').toUpperCase();
    if (status === 'UNPUBLISHED' && listingStatus !== 'ENDED') continue;
    const listingId = offer.listing?.listingId ? String(offer.listing.listingId) : '';
    const sku = offer.sku ? String(offer.sku) : '';
    const sold = listingStatus === 'ENDED' || status === 'ENDED';
    const price = offer.pricingSummary?.price?.value ?? offer.pricingSummary?.price;
    items.push(normalizeItem({
      id: sku || listingId || offer.offerId,
      title: titles.get(sku) || offer.listingDescription || sku || `eBay offer ${offer.offerId || items.length + 1}`,
      platform: 'ebay',
      price,
      currency: offer.pricingSummary?.price?.currency || 'USD',
      status: sold ? 'sold' : 'listed',
      views: views.get(listingId) ?? views.get(sku) ?? null,
      url: listingId ? `https://www.ebay.com/itm/${listingId}` : '',
      listedAt: offer.listing?.listingStartDate || offer.listingStartDate || null,
      soldAt: sold ? (offer.listing?.soldDate || null) : null,
    }, items.length));
  }
  return items.filter((item) => item.title);
}

async function accessToken(fetchImpl) {
  const basic = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString('base64');
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: process.env.EBAY_REFRESH_TOKEN,
  });
  const json = await getJson(`${host()}/identity/v1/oauth2/token`, {
    fetchImpl,
    method: 'POST',
    headers: {
      authorization: `Basic ${basic}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  if (!json.access_token) throw new Error('eBay did not return an access token.');
  return json.access_token;
}

async function paged(fetchImpl, token, path) {
  const rows = [];
  let offset = 0;
  for (let page = 0; page < 5; page += 1) {
    const url = new URL(`${host()}${path}`);
    url.searchParams.set('limit', '100');
    url.searchParams.set('offset', String(offset));
    const json = await getJson(url, {
      fetchImpl,
      headers: {
        authorization: `Bearer ${token}`,
        'content-language': 'en-US',
        'x-ebay-c-marketplace-id': process.env.EBAY_MARKETPLACE_ID || 'EBAY_US',
      },
    });
    const batch = json.offers || json.inventoryItems || [];
    rows.push(...batch);
    const total = Number(json.total);
    offset += batch.length;
    if (!batch.length || (Number.isFinite(total) && offset >= total) || batch.length < 100) break;
  }
  return rows;
}

export async function loadEbay({ fetchImpl = fetch } = {}) {
  if (!process.env.EBAY_CLIENT_ID || !process.env.EBAY_CLIENT_SECRET || !process.env.EBAY_REFRESH_TOKEN) {
    return {
      mode: 'unconfigured',
      source: 'eBay',
      note: 'Set EBAY_CLIENT_ID, EBAY_CLIENT_SECRET, and EBAY_REFRESH_TOKEN.',
      items: [],
    };
  }
  try {
    const token = await accessToken(fetchImpl);
    const [inventoryItems, offers] = await Promise.all([
      paged(fetchImpl, token, '/sell/inventory/v1/inventory_item').catch(() => []),
      paged(fetchImpl, token, '/sell/inventory/v1/offer'),
    ]);
    let traffic = [];
    let trafficNote = '';
    try {
      const end = new Date();
      const start = new Date(end.getTime() - 30 * 86_400_000);
      const filter = `marketplace_ids:{${process.env.EBAY_MARKETPLACE_ID || 'EBAY_US'}},date_range:[${yyyymmdd(start)}..${yyyymmdd(end)}]`;
      const url = new URL(`${host()}/sell/analytics/v1/traffic_report`);
      url.searchParams.set('dimension', 'LISTING');
      url.searchParams.set('metric', 'LISTING_VIEWS_TOTAL');
      url.searchParams.set('filter', filter);
      const report = await getJson(url, {
        fetchImpl,
        headers: { authorization: `Bearer ${token}` },
      });
      traffic = report.records || [];
    } catch (error) {
      trafficNote = ` View counts were not included (${cleanError(error)}).`;
    }
    const items = normalizeEbay({ inventoryItems, offers, traffic });
    return {
      mode: 'live',
      source: 'eBay',
      note: `Published eBay offers.${traffic.length ? ' Views are the last 30 days.' : ''}${trafficNote}`,
      items,
    };
  } catch (error) {
    return { mode: 'error', source: 'eBay', note: `eBay request failed (${cleanError(error)}).`, items: [] };
  }
}
