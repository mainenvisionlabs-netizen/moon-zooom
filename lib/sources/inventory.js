import { readProject } from '../paths.js';
import { cleanError, getJson } from '../http.js';
import { createSign } from 'node:crypto';
import { itemsFromTable, normalizeItem, parseCsv } from '../items.js';
import { loadSampleItems } from './sample.js';

function sampleResult(note, now) {
  return {
    mode: 'sample',
    source: 'Sample dataset',
    currency: 'USD',
    note,
    items: loadSampleItems(now),
  };
}

function readLocalInventory() {
  const text = readProject('data/inventory.json');
  if (!text) return null;
  const json = JSON.parse(text);
  const items = (json.items || [])
    .map((item, index) => normalizeItem({ ...item, currency: item.currency || json.currency || 'USD' }, index))
    .filter((item) => item.title);
  if (json.sample === true) {
    return { mode: 'sample', source: 'data/inventory.json', currency: json.currency || 'USD', note: json.note || '', items };
  }
  return {
    mode: 'live',
    source: 'data/inventory.json',
    currency: json.currency || 'USD',
    note: 'Prices and counts come from data/inventory.json.',
    items,
  };
}

async function fetchSheetRows(fetchImpl) {
  const id = process.env.GOOGLE_SHEET_ID;
  const range = process.env.GOOGLE_SHEET_RANGE || 'Inventory!A:K';
  const sheetName = range.split('!')[0] || 'Inventory';
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    const token = await serviceAccountToken(fetchImpl);
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}`;
    const json = await getJson(url, { fetchImpl, headers: { authorization: `Bearer ${token}` } });
    return json.values || [];
  }
  if (process.env.GOOGLE_SHEETS_API_KEY) {
    const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}`);
    url.searchParams.set('key', process.env.GOOGLE_SHEETS_API_KEY);
    const json = await getJson(url, { fetchImpl });
    return json.values || [];
  }
  const gid = process.env.GOOGLE_SHEET_GID || '0';
  const csvUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}&gid=${encodeURIComponent(gid)}`;
  const response = await fetchImpl(csvUrl, { signal: AbortSignal.timeout(8000), headers: { accept: 'text/csv' } });
  const text = await response.text();
  if (!response.ok || text.trim().startsWith('<')) {
    throw new Error('The sheet did not return CSV. Share it as anyone with the link, or set an API key.');
  }
  return parseCsv(text);
}

async function serviceAccountToken(fetchImpl) {
  const account = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  if (!account.client_email || !account.private_key) throw new Error('Service account JSON is missing client_email or private_key.');
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claims = Buffer.from(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })).toString('base64url');
  const unsigned = `${header}.${claims}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  const assertion = `${unsigned}.${signer.sign(account.private_key).toString('base64url')}`;
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });
  const json = await getJson('https://oauth2.googleapis.com/token', {
    fetchImpl,
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!json.access_token) throw new Error('Google did not return an access token.');
  return json.access_token;
}

export async function loadInventory({ fetchImpl = fetch, now = new Date() } = {}) {
  if (process.env.GOOGLE_SHEET_ID) {
    try {
      const rows = await fetchSheetRows(fetchImpl);
      const items = itemsFromTable(rows);
      if (!items.length) throw new Error('The sheet has no item rows.');
      return {
        mode: 'live',
        source: 'Google Sheet',
        currency: items[0].currency || 'USD',
        note: 'Prices and counts come from the Google Sheet.',
        items,
      };
    } catch (error) {
      const local = safeLocal();
      if (local?.mode === 'live') {
        return { ...local, note: `Google Sheet failed (${cleanError(error)}). Using data/inventory.json.` };
      }
      return sampleResult(`Google Sheet failed (${cleanError(error)}). Showing sample data.`, now);
    }
  }
  const local = safeLocal();
  if (local?.mode === 'live') return local;
  if (local?.mode === 'error') {
    return sampleResult(`data/inventory.json could not be read (${local.note}). Showing sample data.`, now);
  }
  return sampleResult('Sample data until data/inventory.json or a Google Sheet is connected.', now);
}

function safeLocal() {
  try {
    return readLocalInventory();
  } catch (error) {
    return { mode: 'error', source: 'data/inventory.json', note: cleanError(error), items: [], currency: 'USD' };
  }
}
