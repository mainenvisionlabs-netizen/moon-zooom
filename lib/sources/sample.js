import { readProject } from '../paths.js';
import { addDays, laDate, normalizeItem, shiftDatesToYesterday } from '../items.js';

export function loadSampleItems(now = new Date()) {
  const text = readProject('data/inventory.sample.json');
  if (!text) return [];
  const json = JSON.parse(text);
  const items = (json.items || [])
    .map((item, index) => normalizeItem({ ...item, currency: item.currency || json.currency || 'USD' }, index))
    .filter((item) => item.title);
  return shiftDatesToYesterday(items, now);
}

export function sampleVisitors(now = new Date()) {
  const end = laDate(now, -1);
  const series = [];
  let total = 0;
  for (let ago = 29; ago >= 0; ago -= 1) {
    const date = addDays(end, -ago);
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    const weekend = day === 0 || day === 6;
    const visitors = (weekend ? 46 : 31) + ((ago * 5) % 9);
    series.push({ date, visitors });
    total += visitors;
  }
  const sources = [
    ['Instagram', 0.46],
    ['Google', 0.22],
    ['Direct', 0.18],
    ['Depop', 0.08],
    ['eBay', 0.06],
  ].map(([label, share]) => ({ label, visitors: Math.round(total * share) }));
  const pages = [
    ['/', 0.41],
    ['/shop.html', 0.27],
    ['/visit.html', 0.14],
    ['/inside.html', 0.11],
    ['/story.html', 0.07],
  ].map(([path, share]) => ({ path, visitors: Math.round(total * share) }));
  return {
    mode: 'sample',
    provider: 'GoatCounter',
    total,
    series,
    sources,
    pages,
    note: 'Sample visitors. Connect GoatCounter to replace them.',
  };
}

export function sampleSocial(now = new Date()) {
  const today = laDate(now, 0);
  const trail = (end, step) => {
    const history = Array.from({ length: 8 }, (_, index) => ({
      date: addDays(today, -7 * (7 - index)),
      followers: end - step * (7 - index),
    }));
    const delta = history[history.length - 1].followers - history[0].followers;
    return { history, delta };
  };
  const instagram = trail(2480, 18);
  const pinterest = trail(640, 5);
  return [
    {
      platform: 'Instagram',
      handle: '@moonzooom_sc',
      url: 'https://www.instagram.com/moonzooom_sc/',
      followers: 2480,
      mediaCount: 860,
      delta: instagram.delta,
      history: instagram.history,
      mode: 'sample',
      note: 'Sample followers, not the live Instagram account.',
    },
    {
      platform: 'Pinterest',
      handle: '@example',
      url: '',
      followers: 640,
      mediaCount: null,
      delta: pinterest.delta,
      history: pinterest.history,
      mode: 'sample',
      note: 'Example of a second network. It is not a connected profile.',
    },
  ];
}
