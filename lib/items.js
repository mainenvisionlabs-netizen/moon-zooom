const PLATFORM_ALIASES = new Map([
  ['ebay', 'ebay'],
  ['e-bay', 'ebay'],
  ['depop', 'depop'],
  ['etsy', 'etsy'],
  ['in-store', 'in-store'],
  ['instore', 'in-store'],
  ['in-shop', 'in-store'],
  ['shop', 'in-store'],
  ['store', 'in-store'],
  ['floor', 'in-store'],
  ['pacific', 'in-store'],
]);

export const PLATFORM_ORDER = ['ebay', 'depop', 'etsy', 'in-store'];

export const PLATFORM_LABELS = {
  ebay: 'eBay',
  depop: 'Depop',
  etsy: 'Etsy',
  'in-store': 'In store',
};

export function platformLabel(id) {
  return PLATFORM_LABELS[id] || id.replace(/(^|-)([a-z])/g, (_, gap, letter) => `${gap}${letter.toUpperCase()}`);
}

export function normalizePlatform(value) {
  const key = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-');
  if (!key) return 'in-store';
  return PLATFORM_ALIASES.get(key) || key;
}

export function normalizeStatus(value) {
  const key = String(value || '').trim().toLowerCase();
  if (['sold', 'sale', 'completed', 'ended'].includes(key)) return 'sold';
  return 'listed';
}

export function parseMoney(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value && typeof value === 'object') {
    if (value.amount != null && value.divisor) return Number(value.amount) / Number(value.divisor);
    if (value.price_amount != null) return parseMoney(value.price_amount);
    if (value.value != null) return parseMoney(value.value);
  }
  const cleaned = String(value ?? '').replace(/[$,\s]/g, '');
  if (!cleaned) return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

export function safeHttpUrl(value) {
  try {
    const url = new URL(String(value));
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    return '';
  }
  return '';
}

export function dateOnly(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number' && value > 1_000_000_000) {
    return new Date(value > 10_000_000_000 ? value : value * 1000).toISOString().slice(0, 10);
  }
  const text = String(value).trim();
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) {
    return `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}`;
  }
  const parsed = Date.parse(text);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString().slice(0, 10);
}

export function normalizeItem(raw, index = 0) {
  const price = parseMoney(raw.price);
  const quantityValue = Number(raw.quantity);
  const quantity = Number.isFinite(quantityValue) && quantityValue > 0 ? Math.round(quantityValue) : 1;
  const viewsValue = raw.views === '' || raw.views == null ? null : Number(raw.views);
  return {
    id: String(raw.id || raw.sku || `item-${index + 1}`).slice(0, 80),
    title: String(raw.title || raw.name || '').trim().slice(0, 180),
    platform: normalizePlatform(raw.platform),
    price: price == null || price < 0 ? 0 : Math.round(price * 100) / 100,
    quantity,
    status: normalizeStatus(raw.status),
    listedAt: dateOnly(raw.listedAt || raw.listed_at || raw.listed),
    soldAt: dateOnly(raw.soldAt || raw.sold_at || raw.sold),
    views: viewsValue != null && Number.isFinite(viewsValue) && viewsValue >= 0 ? Math.round(viewsValue) : null,
    url: safeHttpUrl(raw.url || raw.link || ''),
    currency: String(raw.currency || 'USD').toUpperCase(),
  };
}

export function lineValue(item) {
  return Math.round(item.price * item.quantity * 100) / 100;
}

const HEADER_ALIASES = {
  id: ['id', 'sku'],
  title: ['title', 'name', 'item'],
  platform: ['platform', 'channel', 'where'],
  price: ['price', 'asking', 'value'],
  quantity: ['quantity', 'qty'],
  status: ['status', 'state'],
  listedAt: ['listedat', 'listed', 'listed_at', 'date listed', 'listed on'],
  soldAt: ['soldat', 'sold', 'sold_at', 'date sold', 'sold on'],
  views: ['views', 'view', 'hits'],
  url: ['url', 'link'],
  currency: ['currency'],
};

export function itemsFromTable(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = rows[0].map((header) => String(header || '').trim().toLowerCase());
  const index = {};
  for (const [field, names] of Object.entries(HEADER_ALIASES)) {
    const found = headers.findIndex((header) => names.includes(header));
    if (found !== -1) index[field] = found;
  }
  if (index.title == null || index.price == null) {
    throw new Error('Inventory needs title and price columns.');
  }
  const items = [];
  for (const row of rows.slice(1)) {
    if (!row.some((cell) => String(cell || '').trim())) continue;
    const get = (field) => (index[field] == null ? '' : row[index[field]]);
    const item = normalizeItem({
      id: get('id'),
      title: get('title'),
      platform: get('platform'),
      price: get('price'),
      quantity: get('quantity'),
      status: get('status'),
      listedAt: get('listedAt'),
      soldAt: get('soldAt'),
      views: get('views'),
      url: get('url'),
      currency: get('currency') || 'USD',
    }, items.length);
    if (item.title) items.push(item);
    if (items.length >= 1000) break;
  }
  return items;
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((line) => line.some((value) => String(value).trim()));
}

export function laDate(now = new Date(), offsetDays = 0) {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return addDays(today, offsetDays);
}

export function addDays(iso, days) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetween(earlier, later) {
  const start = Date.parse(`${earlier}T00:00:00Z`);
  const end = Date.parse(`${later}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.round((end - start) / 86_400_000);
}

export function shiftDatesToYesterday(items, now = new Date()) {
  const dates = items.flatMap((item) => [item.listedAt, item.soldAt]).filter(Boolean).sort();
  if (!dates.length) return items;
  const delta = daysBetween(dates[dates.length - 1], laDate(now, -1));
  if (!delta) return items;
  return items.map((item) => ({
    ...item,
    listedAt: item.listedAt ? addDays(item.listedAt, delta) : null,
    soldAt: item.soldAt ? addDays(item.soldAt, delta) : null,
  }));
}
