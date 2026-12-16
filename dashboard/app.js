const SVG = 'http://www.w3.org/2000/svg';
const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const numberFormat = new Intl.NumberFormat('en-US');
const whenFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Los_Angeles',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const dayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
});

const platformName = {
  ebay: 'eBay',
  depop: 'Depop',
  etsy: 'Etsy',
  'in-store': 'In store',
};

let currentCurrency = 'USD';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function clear(node) {
  node.replaceChildren();
  return node;
}

function badge(mode) {
  if (mode !== 'sample' && mode !== 'live') return null;
  const node = el('span', mode === 'live' ? 'badge live' : 'badge sample', mode === 'live' ? 'Live' : 'Sample data');
  return node;
}

function formatMoney(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currentCurrency || 'USD',
      maximumFractionDigits: Number.isInteger(Number(value)) ? 0 : 2,
    }).format(value);
  } catch {
    return moneyFormat.format(value);
  }
}

function formatNumber(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return numberFormat.format(value);
}

function formatPercent(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return `${Math.round(value * 1000) / 10}%`;
}

function formatDay(iso) {
  if (!iso) return '';
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return dayFormat.format(date);
}

function nameOf(id) {
  return platformName[id] || id;
}

function card(title, mode) {
  const section = el('article', 'card');
  section.dataset.mode = mode || 'empty';
  section.dataset.widget = title;
  const head = el('div', 'card-head');
  head.append(el('h2', 'card-title', title));
  const mark = badge(mode);
  if (mark) head.append(mark);
  else if (mode === 'empty') head.append(el('span', 'pill', 'No data yet'));
  section.append(head);
  return section;
}

function note(text) {
  return text ? el('p', 'note', text) : el('p', 'note');
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {
    return '';
  }
  return '';
}

function renderHero(data) {
  const hero = card('On-hand inventory', data.inventoryValue.mode);
  hero.classList.add('hero');
  const value = el('p', 'hero-value', formatMoney(data.inventoryValue.value));
  value.id = 'inventory-value';
  const meta = el('p', 'hero-meta', `${formatNumber(data.inventoryValue.units)} pieces still listed`);
  hero.append(value, meta);
  if (data.inventoryValue.sampleValue > 0 && data.inventoryValue.liveValue > 0) {
    hero.append(el('p', 'split-line', `Live ${formatMoney(data.inventoryValue.liveValue)} · Sample ${formatMoney(data.inventoryValue.sampleValue)}`));
  }
  hero.append(note(data.inventoryValue.note));
  clear(document.querySelector('#hero')).append(hero);
}

function renderKpis(data) {
  const wrap = clear(document.querySelector('#kpis'));
  wrap.hidden = false;
  for (const kpi of data.kpis) {
    const box = el('article', 'card kpi');
    box.dataset.mode = kpi.mode;
    box.dataset.widget = kpi.label;
    const mark = badge(kpi.mode);
    if (mark) box.append(mark);
    else if (kpi.mode === 'empty') box.append(el('span', 'pill', 'No data yet'));
    box.append(el('h2', 'kpi-label', kpi.label));
    const display = kpi.id === 'sellThrough'
      ? formatPercent(kpi.value)
      : kpi.id === 'averagePrice'
        ? formatMoney(kpi.value)
        : formatNumber(kpi.value);
    box.append(el('strong', '', display));
    box.append(note(kpi.note));
    wrap.append(box);
  }
}

function bars(rows, valueOf, labelOf, platform) {
  const max = Math.max(1, ...rows.map(valueOf));
  const list = el('div');
  for (const row of rows) {
    const line = el('div', 'row');
    line.append(el('b', '', labelOf(row)));
    const track = el('div', 'track');
    const fill = document.createElement('span');
    fill.style.width = `${Math.max(2, (valueOf(row) / max) * 100)}%`;
    if (platform) fill.dataset.platform = row.id;
    track.append(fill);
    const amount = el('span', '', platform ? formatMoney(valueOf(row)) : formatNumber(valueOf(row)));
    line.append(track, amount);
    list.append(line);
  }
  return list;
}

function renderPlatforms(data) {
  const section = card('Listed by platform', data.platforms.some((row) => row.mode === 'sample') ? 'sample' : 'live');
  section.append(bars(data.platforms, (row) => row.listedValue, (row) => row.label, true));
  const fine = el('div', 'fine');
  for (const row of data.platforms) {
    const line = el('p', 'note');
    const mark = badge(row.mode);
    if (mark) line.append(mark, document.createTextNode(' '));
    line.append(document.createTextNode(`${row.label}: ${formatNumber(row.listedUnits)} listed, ${formatNumber(row.soldUnits)} sold${row.views == null ? '' : `, ${formatNumber(row.views)} views`}. ${row.note}`));
    fine.append(line);
  }
  section.append(fine);
  clear(document.querySelector('#platforms')).append(section);
}

function renderSold(data) {
  const block = data.soldVsListed;
  const section = card('Sold vs listed', block.mode);
  const total = block.listedUnits + block.soldUnits || 1;
  const stack = el('div', 'stack');
  const listed = document.createElement('i');
  const sold = document.createElement('i');
  listed.className = 'listed';
  sold.className = 'sold';
  listed.style.width = `${(block.listedUnits / total) * 100}%`;
  sold.style.width = `${(block.soldUnits / total) * 100}%`;
  stack.append(listed, sold);
  stack.setAttribute('role', 'img');
  stack.setAttribute('aria-label', `${block.listedUnits} listed and ${block.soldUnits} sold`);
  const legend = el('div', 'legend');
  legend.append(stat('Listed', block.listedUnits, block.listedValue, 'var(--cyan)'));
  legend.append(stat('Sold', block.soldUnits, block.soldValue, 'var(--yellow)'));
  section.append(stack, legend, note(block.note));
  clear(document.querySelector('#sold')).append(section);
}

function stat(label, count, value, color) {
  const node = el('span');
  const swatch = el('i', 'swatch');
  swatch.style.background = color;
  const title = el('b', '', label);
  title.prepend(swatch);
  node.append(title, el('span', 'meta', `${formatNumber(count)} · ${formatMoney(value)}`));
  return node;
}

function lineChart(series, key) {
  const width = 640;
  const height = 220;
  const pad = { left: 36, right: 8, top: 16, bottom: 28 };
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('class', 'chart');
  svg.setAttribute('role', 'img');
  const values = series.map((row) => Number(row[key]) || 0);
  const max = Math.max(1, ...values);
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const x = (index) => pad.left + (series.length <= 1 ? innerW / 2 : (index / (series.length - 1)) * innerW);
  const y = (value) => pad.top + innerH - (value / max) * innerH;
  const coords = values.map((value, index) => [x(index), y(value)]);
  const line = coords.map((point) => point.join(',')).join(' ');
  const area = `${pad.left},${y(0)} ${line} ${x(series.length - 1)},${y(0)}`;
  const fill = document.createElementNS(SVG, 'polygon');
  fill.setAttribute('points', area);
  fill.setAttribute('fill', 'rgba(0, 167, 183, 0.18)');
  const path = document.createElementNS(SVG, 'polyline');
  path.setAttribute('points', line);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', '#00a7b7');
  path.setAttribute('stroke-width', '2.5');
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('stroke-linecap', 'round');
  svg.append(fill, path);
  for (const index of [0, Math.floor((series.length - 1) / 2), series.length - 1]) {
    if (!series[index]) continue;
    const label = document.createElementNS(SVG, 'text');
    label.setAttribute('x', String(x(index)));
    label.setAttribute('y', String(height - 8));
    label.setAttribute('text-anchor', index === 0 ? 'start' : index === series.length - 1 ? 'end' : 'middle');
    label.textContent = formatDay(series[index].date);
    svg.append(label);
  }
  const summary = `Visitors from ${formatDay(series[0]?.date)} to ${formatDay(series.at(-1)?.date)}, peaking at ${formatNumber(max)}.`;
  svg.setAttribute('aria-label', summary);
  const table = el('table', 'sr');
  const body = document.createElement('tbody');
  for (const row of series) {
    const tr = document.createElement('tr');
    tr.append(el('td', '', formatDay(row.date)), el('td', '', formatNumber(row[key])));
    body.append(tr);
  }
  table.append(body);
  const wrap = el('div');
  wrap.append(svg, table);
  return wrap;
}

function sparkline(history) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 160 48');
  svg.setAttribute('class', 'chart');
  svg.setAttribute('aria-hidden', 'true');
  if (!history?.length) return svg;
  const values = history.map((point) => point.followers);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const coords = values.map((value, index) => {
    const x = history.length === 1 ? 80 : (index / (history.length - 1)) * 156 + 2;
    const y = 42 - ((value - min) / span) * 34;
    return `${x},${y}`;
  }).join(' ');
  const path = document.createElementNS(SVG, 'polyline');
  path.setAttribute('points', coords);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', '#fdc20a');
  path.setAttribute('stroke-width', '2');
  svg.append(path);
  return svg;
}

function renderVisitors(data) {
  const block = data.visitors;
  const section = card('Website visitors', block.mode);
  const total = el('p', 'hero-meta');
  total.append(el('strong', '', formatNumber(block.total)), document.createTextNode(' visitors · last 30 days'));
  section.append(total);
  if (block.series?.length) section.append(lineChart(block.series, 'visitors'));
  section.append(note(block.note));
  clear(document.querySelector('#visitors')).append(section);
}

function renderSocial(data) {
  const block = data.social;
  const section = card('Followers', block.mode);
  const grid = el('div', 'social-grid');
  for (const account of block.accounts || []) {
    const cardNode = el('article', 'social-card');
    cardNode.dataset.mode = account.mode || block.mode;
    const head = el('div', 'card-head');
    head.append(el('h3', 'card-title', account.platform));
    const mark = badge(account.mode || block.mode);
    if (mark) head.append(mark);
    const followers = el('p', 'followers', formatNumber(account.followers));
    const handle = el('p', 'handle', account.handle || '');
    if (account.url) {
      const link = el('a', 'handle', account.handle || account.url);
      link.href = account.url;
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      handle.replaceChildren(link);
    }
    cardNode.append(head, followers, handle);
    if (account.delta != null) {
      const direction = account.delta > 0 ? 'up' : account.delta < 0 ? 'down' : 'flat';
      const sign = account.delta > 0 ? '+' : '';
      cardNode.append(el('p', `delta ${direction}`, `${sign}${formatNumber(account.delta)} over the trend`));
    }
    if (account.history?.length) cardNode.append(sparkline(account.history));
    else cardNode.append(note('No follower history yet.'));
    if (account.note) cardNode.append(note(account.note));
    grid.append(cardNode);
  }
  section.append(grid, note(block.note));
  clear(document.querySelector('#social')).append(section);
}

function renderItems(target, title, block, empty) {
  const section = card(title, block.mode);
  if (!block.items?.length) section.append(note(empty));
  else {
    block.items.forEach((item, index) => {
      const row = el('div', 'item');
      if (title.startsWith('Top')) row.append(el('span', 'rank', String(index + 1)));
      else row.append(el('span', 'pill', nameOf(item.platform)));
      const copy = el('div');
      const href = safeUrl(item.url);
      const titleNode = href ? el('a', '', item.title) : el('strong', '', item.title);
      if (href) {
        titleNode.href = href;
        titleNode.rel = 'noopener noreferrer';
        titleNode.target = '_blank';
      }
      copy.append(titleNode);
      const bits = [nameOf(item.platform), item.status];
      if (item.views != null) bits.push(`${formatNumber(item.views)} views`);
      if (item.listedAt) bits.push(formatDay(item.listedAt));
      copy.append(el('p', 'meta', bits.join(' · ')));
      row.append(copy, el('span', 'price', formatMoney(item.price)));
      section.append(row);
    });
  }
  section.append(note(block.note));
  clear(document.querySelector(target)).append(section);
}

function renderTraffic(data) {
  const block = data.traffic;
  const section = card('Traffic sources', block.mode);
  if (!block.sources?.length) section.append(note('No referrers in this range.'));
  else section.append(bars(block.sources, (row) => row.visitors, (row) => row.label, false));
  section.append(note(block.note));
  clear(document.querySelector('#traffic')).append(section);
}

function renderPages(data) {
  const block = data.pages;
  const section = card('Top pages', block.mode);
  if (!block.pages?.length) section.append(note('No page counts in this range.'));
  else section.append(bars(block.pages, (row) => row.visitors, (row) => row.path, false));
  section.append(note(block.note));
  clear(document.querySelector('#pages')).append(section);
}

function renderSources(data) {
  const section = card('Where this comes from', null);
  for (const source of data.sources) {
    const row = el('div', 'source-line');
    row.append(el('strong', '', source.label));
    const state = el('span', `state ${source.state}`, source.state === 'file' ? 'Inventory file' : source.state);
    row.append(state, el('span', 'meta', source.detail || ''));
    section.append(row);
  }
  section.append(note('Numbers are cached for about an hour. Vercel Hobby cron only runs daily, so opening this page is what refreshes them.'));
  clear(document.querySelector('#sources')).append(section);
}

function render(data) {
  currentCurrency = data.currency || 'USD';
  const banner = document.querySelector('#banner');
  if (data.banner) {
    banner.hidden = false;
    banner.textContent = data.banner.text;
  } else banner.hidden = true;
  const updated = data.generatedAt ? whenFormat.format(new Date(data.generatedAt)) : '';
  document.querySelector('#asof').textContent = updated ? `Updated ${updated} PT` : '';
  renderHero(data);
  renderKpis(data);
  renderPlatforms(data);
  renderSold(data);
  renderVisitors(data);
  renderSocial(data);
  renderItems('#top', 'Top items by views', data.topItems, 'No view counts yet.');
  renderItems('#recent', 'Recent listings', data.recent, 'No listing dates yet.');
  renderTraffic(data);
  renderPages(data);
  renderItems('#attention', 'Needs a look', data.attention, 'Nothing has sat for 45 days under 100 views.');
  renderSources(data);
}

async function load(refresh) {
  const trouble = document.querySelector('#trouble');
  trouble.hidden = true;
  const response = await fetch(refresh ? '/api/dashboard/data?refresh=1' : '/api/dashboard/data', {
    headers: { accept: 'application/json' },
  });
  if (response.status === 401) {
    location.href = '/dashboard';
    return;
  }
  if (!response.ok) throw new Error('The desk could not load.');
  render(await response.json());
}

document.querySelector('#refresh').addEventListener('click', async () => {
  const button = document.querySelector('#refresh');
  button.disabled = true;
  try {
    await load(true);
  } catch (error) {
    const trouble = document.querySelector('#trouble');
    trouble.hidden = false;
    trouble.textContent = error.message || 'Refresh failed.';
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#logout').addEventListener('click', async () => {
  await fetch('/api/auth/logout', { method: 'POST', headers: { accept: 'application/json' } });
  location.href = '/dashboard';
});

load(false).catch((error) => {
  document.querySelector('#asof').textContent = '';
  const trouble = document.querySelector('#trouble');
  trouble.hidden = false;
  trouble.textContent = error.message || 'The desk could not load.';
});
