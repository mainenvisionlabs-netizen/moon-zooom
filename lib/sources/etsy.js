import { cleanError, getJson } from '../http.js';
import { normalizeItem } from '../items.js';

function priceOf(price) {
  if (price == null) return null;
  if (typeof price === 'number') return price;
  if (price.amount != null) return Number(price.amount) / Number(price.divisor || 100);
  return price.value ?? null;
}

export function normalizeEtsyListings(results = []) {
  return results
    .map((row, index) => normalizeItem({
      id: row.listing_id,
      title: row.title,
      platform: 'etsy',
      price: priceOf(row.price),
      currency: row.price?.currency_code || 'USD',
      status: row.state === 'sold_out' ? 'sold' : 'listed',
      views: row.views,
      url: row.url,
      listedAt: row.original_creation_timestamp || row.created_timestamp || null,
    }, index))
    .filter((item) => item.title);
}

export function normalizeEtsyReceipts(results = []) {
  const items = [];
  for (const receipt of results) {
    const soldAt = receipt.created_timestamp || receipt.create_timestamp || null;
    const transactions = receipt.transactions || [];
    if (!transactions.length) {
      items.push(normalizeItem({
        id: `receipt-${receipt.receipt_id}`,
        title: `Etsy order ${receipt.receipt_id}`,
        platform: 'etsy',
        price: priceOf(receipt.grandtotal),
        currency: receipt.grandtotal?.currency_code || 'USD',
        status: 'sold',
        soldAt,
      }, items.length));
      continue;
    }
    for (const transaction of transactions) {
      items.push(normalizeItem({
        id: transaction.transaction_id || transaction.listing_id,
        title: transaction.title,
        platform: 'etsy',
        price: priceOf(transaction.price),
        currency: transaction.price?.currency_code || 'USD',
        status: 'sold',
        soldAt,
        url: transaction.listing_id ? `https://www.etsy.com/listing/${transaction.listing_id}` : '',
      }, items.length));
    }
  }
  return items.filter((item) => item.title);
}

export async function loadEtsy({ fetchImpl = fetch } = {}) {
  if (!process.env.ETSY_API_KEY || !process.env.ETSY_SHOP_ID) {
    return {
      mode: 'unconfigured',
      source: 'Etsy',
      note: 'Set ETSY_API_KEY (keystring:shared_secret) and ETSY_SHOP_ID.',
      items: [],
    };
  }
  const headers = { 'x-api-key': process.env.ETSY_API_KEY };
  if (process.env.ETSY_ACCESS_TOKEN) headers.authorization = `Bearer ${process.env.ETSY_ACCESS_TOKEN}`;
  const shop = encodeURIComponent(process.env.ETSY_SHOP_ID);
  try {
    const active = await getJson(
      `https://openapi.etsy.com/v3/application/shops/${shop}/listings/active?limit=100`,
      { fetchImpl, headers },
    );
    let sold = [];
    let soldNote = '';
    if (process.env.ETSY_ACCESS_TOKEN) {
      try {
        const receipts = await getJson(
          `https://openapi.etsy.com/v3/application/shops/${shop}/receipts?limit=100&was_paid=true`,
          { fetchImpl, headers },
        );
        sold = normalizeEtsyReceipts(receipts.results || []);
      } catch (error) {
        soldNote = ` Sold orders were not included (${cleanError(error)}).`;
      }
    } else {
      soldNote = ' Set ETSY_ACCESS_TOKEN to include paid orders.';
    }
    const items = [...normalizeEtsyListings(active.results || []), ...sold];
    const truncated = Number(active.count) > (active.results || []).length;
    return {
      mode: 'live',
      source: 'Etsy',
      note: `Active Etsy listings.${truncated ? ' Showing the first 100.' : ''}${soldNote}`,
      items,
    };
  } catch (error) {
    return { mode: 'error', source: 'Etsy', note: `Etsy request failed (${cleanError(error)}).`, items: [] };
  }
}
