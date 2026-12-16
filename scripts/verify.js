import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { gateHitCount, resetGateHits, start } from './dev-server.js';
import { MATCHER, middlewareMatches } from '../middleware.js';
import { root } from '../lib/paths.js';

const PUBLIC_SOURCE = '/((?!dashboard$|dashboard/|api/dashboard$|api/dashboard/|api/auth$|api/auth/).*)';
const PUBLIC_SECURITY = /^\/((?!dashboard$|dashboard\/|api\/dashboard$|api\/dashboard\/|api\/auth$|api\/auth\/).*)$/;
const ORIGINAL_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; frame-src https://www.google.com/maps/embed; frame-ancestors 'self'; base-uri 'none'; form-action 'none'";
const DASHBOARD_CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

const user = process.env.DASHBOARD_USER;
const pass = process.env.DASHBOARD_PASS;
const secret = process.env.DASHBOARD_SESSION_SECRET;

function fail(message) {
  throw new Error(message);
}

function sameJson(left, right, label) {
  if (JSON.stringify(left) !== JSON.stringify(right)) fail(`${label} changed`);
}

function walk(dir, prefix = '') {
  const found = [];
  for (const name of readdirSync(dir)) {
    const rel = prefix ? `${prefix}/${name}` : name;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...walk(full, rel));
    else found.push(rel);
  }
  return found;
}

function gitShow(path) {
  return execFileSync('git', ['show', `HEAD:${path}`], { cwd: root, maxBuffer: 20 * 1024 * 1024 });
}

function checkConfig() {
  if (JSON.stringify(MATCHER) !== JSON.stringify([
    '/dashboard',
    '/dashboard/',
    '/dashboard/:path*',
    '/api/dashboard/:path*',
    '/api/auth/:path*',
  ])) fail('matcher config changed');

  const original = JSON.parse(gitShow('vercel.json').toString('utf8'));
  const current = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
  sameJson(current.redirects, original.redirects, 'redirects');
  if (current.rewrites) fail('rewrites were added');
  for (const source of ['/fonts/(.*)', '/img/(.*)', '/favicon.ico', '/apple-touch-icon.png']) {
    sameJson(
      current.headers.find((block) => block.source === source),
      original.headers.find((block) => block.source === source),
      source,
    );
  }
  const security = current.headers.filter((block) => JSON.stringify(block.headers) === JSON.stringify(original.headers[0].headers));
  if (security.length !== 1) fail('public security header block was duplicated or dropped');
  if (security[0].source !== PUBLIC_SOURCE) fail('public security header source is not the dashboard exclusion');
  const csp = security[0].headers.find((header) => header.key === 'Content-Security-Policy').value;
  if (csp !== ORIGINAL_CSP) fail('public CSP string changed');
  if (csp.includes('connect-src') || csp.includes('goatcounter') || csp.includes('unsafe-inline')) {
    fail('public CSP gained dashboard or counter exceptions');
  }

  const dashboardBlocks = current.headers.filter((block) => block.source === '/dashboard' || block.source === '/dashboard/(.*)');
  if (dashboardBlocks.length !== 2) fail('dashboard header blocks missing');
  for (const block of dashboardBlocks) {
    const value = block.headers.find((header) => header.key === 'Content-Security-Policy').value;
    if (value !== DASHBOARD_CSP) fail('dashboard CSP is not limited to same-origin fetch');
    if (!block.headers.some((header) => header.key === 'X-Robots-Tag' && header.value === 'noindex, nofollow')) {
      fail('dashboard is missing X-Robots-Tag');
    }
  }
  for (const source of ['/api/dashboard/(.*)', '/api/auth/(.*)']) {
    const block = current.headers.find((item) => item.source === source);
    if (!block) fail(`${source} headers missing`);
    if (block.headers.some((header) => header.key.toLowerCase() === 'cache-control')) {
      fail(`${source} must not override the data cache header`);
    }
  }

  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root }).toString('utf8').split('\0').filter(Boolean);
  for (const file of tracked) {
    const urlPath = `/${file}`;
    const gated = middlewareMatches(urlPath);
    const covered = PUBLIC_SECURITY.test(urlPath);
    if (gated && covered) fail(`${urlPath} matches middleware and the public security header`);
    if (!gated && !covered) fail(`${urlPath} would lose the existing security headers`);
  }

  const publicPaths = ['/', '/shop.html', '/css/styles.css', '/js/cursor.js', '/fonts/figtree-400-latin.woff2', '/img/emblem.webp', '/favicon.ico'];
  for (const path of publicPaths) {
    if (middlewareMatches(path)) fail(`${path} is covered by the middleware matcher`);
    if (!PUBLIC_SECURITY.test(path)) fail(`${path} lost the public security headers`);
  }
  const dashboardPaths = ['/dashboard', '/dashboard/', '/dashboard/app.js', '/dashboard/app.css', '/api/dashboard/data', '/api/auth/login'];
  for (const path of dashboardPaths) {
    if (!middlewareMatches(path)) fail(`${path} is not covered by the middleware matcher`);
    if (PUBLIC_SECURITY.test(path)) fail(`${path} still receives the public CSP`);
  }

  const functions = walk(join(root, 'api')).filter((file) => file.endsWith('.js')).map((file) => `api/${file}`).sort();
  sameJson(functions, ['api/auth/login.js', 'api/auth/logout.js', 'api/dashboard/data.js'], 'api functions');
  for (const gone of [
    'api/public-page.js',
    'api/collect.js',
    'api/dashboard.js',
    'api/test.js',
    'lib/inject.js',
    'lib/csp.js',
    'lib/guard.js',
    'scripts/export-static.js',
    'middleware.ts',
    'dashboard-src/app.js',
  ]) {
    if (existsSync(join(root, gone))) fail(`${gone} is still in the tree`);
  }
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (pkg.dependencies || pkg.devDependencies) fail('package.json has dependencies');
  const ignore = readFileSync(join(root, '.vercelignore'), 'utf8');
  if (!ignore.includes('DASHBOARD.md')) fail('DASHBOARD.md would be deployed as a public file');
  const robots = readFileSync(join(root, 'robots.txt'), 'utf8');
  const sitemap = readFileSync(join(root, 'sitemap.xml'), 'utf8');
  if (/dashboard/i.test(robots) || /dashboard/i.test(sitemap)) fail('dashboard is mentioned in robots or the sitemap');
}

async function request(port, path, { method = 'GET', headers = {}, body } = {}) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers,
    body,
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  return { status: response.status, headers: response.headers, body: buffer };
}

function cookiePair(response) {
  const rows = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie') || ''];
  const pair = rows.map((row) => row.split(';')[0]).find((row) => row.startsWith('mz_session='));
  return pair || '';
}

async function checkHttp(port) {
  const pages = [
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/shop.html', 'shop.html'],
    ['/inside.html', 'inside.html'],
    ['/story.html', 'story.html'],
    ['/visit.html', 'visit.html'],
    ['/night.html', 'night.html'],
    ['/css/styles.css', 'css/styles.css'],
    ['/js/cursor.js', 'js/cursor.js'],
    ['/fonts/figtree-400-latin.woff2', 'fonts/figtree-400-latin.woff2'],
    ['/img/emblem.webp', 'img/emblem.webp'],
    ['/favicon.ico', 'favicon.ico'],
    ['/robots.txt', 'robots.txt'],
    ['/sitemap.xml', 'sitemap.xml'],
  ];
  resetGateHits();
  for (const [path, file] of pages) {
    const response = await request(port, path);
    const committed = gitShow(file);
    if (response.status !== 200) fail(`${path} status ${response.status}`);
    if (!response.body.equals(committed)) fail(`${path} body is not the committed file`);
    if (response.headers.get('content-security-policy')) fail(`${path} received a CSP from the preview server`);
    if (response.headers.get('x-robots-tag')) fail(`${path} received X-Robots-Tag`);
    if (response.headers.get('set-cookie')) fail(`${path} set a cookie`);
  }
  const missing = await request(port, '/does-not-exist.html');
  if (missing.status !== 404 || !missing.body.equals(gitShow('404.html'))) fail('unknown public URL did not return the static 404');
  const stray = await request(port, '/api/nope');
  if (stray.status !== 404) fail('unknown /api path was handled');
  if (gateHitCount() !== 0) fail(`public requests hit the dashboard gate ${gateHitCount()} times`);

  resetGateHits();
  const loginPage = await request(port, '/dashboard');
  if (loginPage.status !== 200 || !loginPage.body.includes('id="login"') || loginPage.body.includes('id="hero"')) {
    fail('signed-out /dashboard did not serve the login page');
  }
  const csp = loginPage.headers.get('content-security-policy') || '';
  if (!csp.includes("connect-src 'self'")) fail('login page cannot call the login endpoint');
  const script = await request(port, '/dashboard/app.js');
  if (script.status !== 401) fail('signed-out app.js was served');
  if (gateHitCount() < 2) fail('dashboard requests did not enter the gate');

  const denied = await request(port, '/api/dashboard/data');
  if (denied.status !== 401) fail('data endpoint allowed a signed-out request');

  const wrong = await request(port, '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}` },
    body: JSON.stringify({ username: user, password: 'wrong-password' }),
  });
  const wrongBody = JSON.parse(wrong.body.toString('utf8'));
  if (wrong.status !== 401 || wrongBody.locked !== false || cookiePair(wrong)) fail('wrong password was accepted');

  const signed = await request(port, '/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}` },
    body: JSON.stringify({ username: user, password: pass }),
  });
  const signedBody = JSON.parse(signed.body.toString('utf8'));
  const cookie = cookiePair(signed);
  if (signed.status !== 200 || signedBody.ok !== true || !cookie.includes('mz_session=') || !signed.headers.get('set-cookie').includes('HttpOnly')) {
    fail('sign-in did not set a session cookie');
  }

  const desk = await request(port, '/dashboard', { headers: { cookie } });
  if (!desk.body.includes('id="hero"') || desk.body.includes('id="login"')) fail('signed-in /dashboard did not serve the desk');

  const first = await request(port, '/api/dashboard/data', { headers: { cookie } });
  const data = JSON.parse(first.body.toString('utf8'));
  if (first.status !== 200) fail('signed-in data request failed');
  if (!String(first.headers.get('cache-control')).includes('s-maxage=3600')) fail('data is not cached for an hour');
  if (first.headers.get('vary') !== 'Cookie') fail('data cache is missing Vary: Cookie');
  if (data.inventoryValue.value !== 11964 || data.inventoryValue.mode !== 'sample') fail('sample inventory total is wrong');
  if (data.banner?.text?.includes('Sample data') !== true) fail('sample banner missing');
  if (data.visitors.mode !== 'sample' || data.social.mode !== 'sample') fail('visitors or social are not marked sample');
  if (data.platforms.some((row) => row.mode !== 'sample')) fail('a platform is missing its sample state');
  const listed = data.kpis.find((row) => row.id === 'listed');
  const sold = data.kpis.find((row) => row.id === 'sold');
  if (listed.value !== 26 || sold.value !== 8) fail('listed or sold counts changed');
  if (!JSON.stringify(data).includes('Deadstock band tee')) fail('sample catalog is missing a known piece');

  const second = await request(port, '/api/dashboard/data', { headers: { cookie } });
  const again = JSON.parse(second.body.toString('utf8'));
  if (again.generatedAt !== data.generatedAt) fail('the hour cache did not reuse the payload');
  const refreshed = await request(port, '/api/dashboard/data?refresh=1', { headers: { cookie } });
  if (!String(refreshed.headers.get('cache-control')).includes('no-store')) fail('refresh did not bypass the cache header');

  const app = await request(port, '/dashboard/app.js', { headers: { cookie } });
  if (app.status !== 200 || !app.body.includes('Sample data')) fail('signed-in app.js was not served');

  const loggedOut = await request(port, '/api/auth/logout', {
    method: 'POST',
    headers: { origin: `http://127.0.0.1:${port}`, cookie },
  });
  if (loggedOut.status !== 200 || !String(loggedOut.headers.get('set-cookie')).includes('Max-Age=0')) fail('logout did not clear the cookie');
  const after = await request(port, '/api/dashboard/data');
  if (after.status !== 401) fail('data stayed open after logout');
}

function checkLocked() {
  const script = `
    import { start } from './scripts/dev-server.js';
    const server = await start(0, { loadEnv: false });
    const port = server.address().port;
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'someone', password: 'wrong' }),
      });
      const body = await response.json();
      if (response.status !== 401 || body.locked !== true) {
        console.error(response.status, JSON.stringify({ locked: body.locked, error: body.error }));
        process.exit(1);
      }
    } finally {
      server.close();
    }
  `;
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      cwd: root,
      env: { PATH: process.env.PATH || '', HOME: process.env.HOME || '' },
    });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(output || 'locked dashboard check failed'));
    });
  });
}

if (!user || !pass || !secret) fail('DASHBOARD_USER, DASHBOARD_PASS, and DASHBOARD_SESSION_SECRET are required');

const server = await start(0, { loadEnv: false });
try {
  checkConfig();
  await checkHttp(server.address().port);
  await checkLocked();
  console.log('verify ok');
} finally {
  server.close();
}
