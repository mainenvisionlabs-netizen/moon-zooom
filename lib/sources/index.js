import { cached, CACHE_WINDOW_SECONDS } from '../cache.js';
import { daysBetween, laDate, lineValue, platformLabel, PLATFORM_ORDER } from '../items.js';
import { loadDepop } from './depop.js';
import { loadEbay } from './ebay.js';
import { loadEtsy } from './etsy.js';
import { loadInventory } from './inventory.js';
import { loadSampleItems } from './sample.js';
import { loadSocial } from './social.js';
import { loadVisitors } from './visitors.js';

const SELLING = new Set(['ebay', 'depop', 'etsy']);

function round(value) {
  return Math.round(value * 100) / 100;
}

function keyOf(value) {
  return String(value || '').trim().toLowerCase();
}

function overlayViews(fileItems, apiItems) {
  const byId = new Map();
  const byTitle = new Map();
  for (const item of apiItems) {
    byId.set(keyOf(item.id), item);
    byTitle.set(keyOf(item.title), item);
  }
  let matched = 0;
  const items = fileItems.map((item) => {
    const match = byId.get(keyOf(item.id)) || byTitle.get(keyOf(item.title));
    if (!match || match.views == null) return item;
    matched += 1;
    return { ...item, views: match.views };
  });
  return { items, matched };
}

function units(items) {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

function money(items) {
  return round(items.reduce((sum, item) => sum + lineValue(item), 0));
}

function publicItem(item) {
  return {
    id: item.id,
    title: item.title,
    platform: item.platform,
    price: item.price,
    quantity: item.quantity,
    status: item.status,
    listedAt: item.listedAt,
    soldAt: item.soldAt,
    views: item.views,
    url: item.url,
    mode: item._mode,
  };
}

function sourceState(api, inventory) {
  if (api?.mode === 'live') return 'live';
  if (api?.mode === 'error') return 'error';
  if (inventory.mode === 'live') return 'file';
  return 'sample';
}

export async function buildDashboard({ fetchImpl = fetch, now = new Date() } = {}) {
  const inventory = await loadInventory({ fetchImpl, now });
  const [ebay, depop, etsy, visitors, social] = await Promise.all([
    loadEbay({ fetchImpl }),
    loadDepop({ fetchImpl }),
    loadEtsy({ fetchImpl }),
    loadVisitors({ fetchImpl, now }),
    loadSocial({ fetchImpl, now }),
  ]);
  const apis = { ebay, depop, etsy };
  const sampleItems = inventory.mode === 'sample' ? inventory.items : loadSampleItems(now);
  const buckets = [];

  for (const id of PLATFORM_ORDER) {
    const api = apis[id];
    if (inventory.mode === 'live') {
      let items = inventory.items.filter((item) => item.platform === id);
      let note = `From ${inventory.source}.`;
      if (api?.mode === 'live') {
        const overlaid = overlayViews(items, api.items);
        items = overlaid.items;
        note = overlaid.matched
          ? `${inventory.source}. ${overlaid.matched} ${platformLabel(id)} view counts came from the API.`
          : `${inventory.source}. ${platformLabel(id)} is connected, and none of its listings matched a SKU or title.`;
      } else if (api?.mode === 'error') {
        note = `${api.note} Values stay on ${inventory.source}.`;
      }
      buckets.push({ id, mode: 'live', items, note, source: inventory.source });
    } else if (api?.mode === 'live') {
      buckets.push({
        id,
        mode: 'live',
        items: api.items.map((item) => ({ ...item, platform: id })),
        note: api.note,
        source: api.source,
      });
    } else {
      buckets.push({
        id,
        mode: 'sample',
        items: sampleItems.filter((item) => item.platform === id),
        note: api?.mode === 'error' ? `${api.note} Showing sample data.` : 'Sample data until this source is connected.',
        source: 'Sample dataset',
      });
    }
  }

  if (inventory.mode === 'live') {
    const extras = [...new Set(inventory.items.map((item) => item.platform))].filter((id) => !PLATFORM_ORDER.includes(id));
    for (const id of extras) {
      buckets.push({
        id,
        mode: 'live',
        items: inventory.items.filter((item) => item.platform === id),
        note: `From ${inventory.source}.`,
        source: inventory.source,
      });
    }
  }

  const items = buckets.flatMap((bucket) => bucket.items.map((item) => ({ ...item, _mode: bucket.mode })));
  const listed = items.filter((item) => item.status === 'listed');
  const sold = items.filter((item) => item.status === 'sold');
  const liveListedValue = money(listed.filter((item) => item._mode === 'live'));
  const sampleListedValue = money(listed.filter((item) => item._mode === 'sample'));
  const commercialMode = buckets.some((bucket) => bucket.mode === 'sample') ? 'sample' : 'live';
  const viewItems = items.filter((item) => SELLING.has(item.platform) && item.views != null);
  const viewsMode = !viewItems.length ? 'empty' : viewItems.some((item) => item._mode === 'sample') ? 'sample' : 'live';
  const listedUnits = units(listed);
  const soldUnits = units(sold);
  const listedValue = money(listed);
  const soldValue = money(sold);
  const today = laDate(now, 0);
  const attention = listed
    .filter((item) => {
      if (item.views == null || item.views >= 100 || !item.listedAt) return false;
      return (daysBetween(item.listedAt, today) ?? 0) >= 45;
    })
    .sort((a, b) => a.views - b.views || a.listedAt.localeCompare(b.listedAt))
    .slice(0, 5);
  const currencies = new Set(items.map((item) => item.currency || inventory.currency || 'USD'));
  const currency = currencies.size === 1 ? [...currencies][0] : inventory.currency || 'USD';
  const currencyNote = currencies.size > 1 ? ' Mixed currencies are not converted.' : '';
  const anySample = commercialMode === 'sample' || visitors.mode === 'sample' || social.mode === 'sample';

  return {
    generatedAt: now.toISOString(),
    currency,
    cacheSeconds: CACHE_WINDOW_SECONDS,
    banner: anySample
      ? { tone: 'sample', text: 'Sample data is marked on every widget that is not live. Those numbers are not the shop.' }
      : null,
    inventoryValue: {
      mode: sampleListedValue > 0 ? 'sample' : 'live',
      value: round(liveListedValue + sampleListedValue),
      liveValue: liveListedValue,
      sampleValue: sampleListedValue,
      units: listedUnits,
      source: inventory.source,
      note: (sampleListedValue > 0 && liveListedValue > 0
        ? `Includes sample data. Live portion is separate from the sample portion below.`
        : sampleListedValue > 0
          ? 'Sample data. This is not the shop’s inventory.'
          : 'Sum of asking prices for pieces still listed.') + currencyNote,
    },
    kpis: [
      { id: 'listed', label: 'Listed', value: listedUnits, mode: commercialMode, note: 'Pieces still for sale.' },
      { id: 'sold', label: 'Sold', value: soldUnits, mode: commercialMode, note: 'Pieces marked sold.' },
      {
        id: 'sellThrough',
        label: 'Sell-through',
        value: listedUnits + soldUnits ? soldUnits / (listedUnits + soldUnits) : null,
        mode: commercialMode,
        note: 'Sold ÷ (sold + still listed).',
      },
      {
        id: 'averagePrice',
        label: 'Average price',
        value: listedUnits ? round(listedValue / listedUnits) : null,
        mode: commercialMode,
        note: 'Average asking price of pieces still listed.',
      },
      {
        id: 'platformViews',
        label: 'Platform views',
        value: viewsMode === 'empty' ? null : viewItems.reduce((sum, item) => sum + item.views, 0),
        mode: viewsMode,
        note: viewsMode === 'empty'
          ? 'No view counts yet. Add a views column, or connect eBay, Depop, or Etsy.'
          : 'Views on eBay, Depop, and Etsy. The shop floor is not included.',
      },
      { id: 'siteVisitors', label: 'Site visitors', value: visitors.total, mode: visitors.mode, note: 'Last 30 days.' },
    ],
    platforms: buckets.map((bucket) => {
      const stats = bucket.items;
      const listedRows = stats.filter((item) => item.status === 'listed');
      const soldRows = stats.filter((item) => item.status === 'sold');
      const withViews = stats.filter((item) => SELLING.has(item.platform) && item.views != null);
      return {
        id: bucket.id,
        label: platformLabel(bucket.id),
        listedUnits: units(listedRows),
        soldUnits: units(soldRows),
        listedValue: money(listedRows),
        soldValue: money(soldRows),
        views: withViews.length ? withViews.reduce((sum, item) => sum + item.views, 0) : null,
        mode: bucket.mode,
        note: bucket.note,
        source: bucket.source,
      };
    }),
    soldVsListed: {
      mode: commercialMode,
      listedUnits,
      soldUnits,
      listedValue,
      soldValue,
      note: 'Counts and asking prices, split by whether the piece is still listed.',
    },
    visitors,
    social,
    topItems: {
      mode: viewsMode === 'empty' ? 'empty' : viewItems.some((item) => item._mode === 'sample') ? 'sample' : 'live',
      items: [...viewItems].sort((a, b) => b.views - a.views).slice(0, 5).map(publicItem),
      note: viewsMode === 'empty' ? 'No view counts yet.' : 'Highest view counts in this dataset.',
    },
    recent: {
      mode: commercialMode,
      items: items.filter((item) => item.listedAt).sort((a, b) => b.listedAt.localeCompare(a.listedAt)).slice(0, 6).map(publicItem),
      note: 'Newest listed dates.',
    },
    traffic: {
      mode: visitors.mode,
      sources: visitors.sources || [],
      note: visitors.mode === 'sample' ? visitors.note : 'Where the last 30 days of visits came from.',
    },
    pages: {
      mode: visitors.mode,
      pages: visitors.pages || [],
      note: 'Most visited pages in the last 30 days.',
    },
    attention: {
      mode: commercialMode === 'sample' ? 'sample' : attention.length ? 'live' : 'empty',
      items: attention.map(publicItem),
      note: 'Listed at least 45 days, with fewer than 100 views.',
    },
    sources: [
      { id: 'inventory', label: 'Inventory', state: inventory.mode === 'live' ? 'live' : 'sample', detail: inventory.note },
      { id: 'ebay', label: 'eBay', state: sourceState(ebay, inventory), detail: ebay.note },
      { id: 'depop', label: 'Depop', state: sourceState(depop, inventory), detail: depop.note },
      { id: 'etsy', label: 'Etsy', state: sourceState(etsy, inventory), detail: etsy.note },
      { id: 'visitors', label: 'GoatCounter', state: visitors.mode, detail: visitors.note },
      { id: 'social', label: 'Social', state: social.mode, detail: social.note },
    ],
  };
}

export function loadDashboard({ refresh = false, fetchImpl, now } = {}) {
  return cached('dashboard-v1', () => buildDashboard({ fetchImpl, now }), { refresh });
}
