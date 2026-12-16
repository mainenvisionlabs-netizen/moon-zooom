import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gate, middlewareMatches } from '../middleware.js';
import { readProject, root } from '../lib/paths.js';
import login from '../api/auth/login.js';
import logout from '../api/auth/logout.js';
import data from '../api/dashboard/data.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

let gateHits = 0;

export function gateHitCount() {
  return gateHits;
}

export function resetGateHits() {
  gateHits = 0;
}

function loadEnvFile() {
  const text = readProject('.env');
  if (!text) return;
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] == null) process.env[key] = value;
  }
}

function headersOf(nodeReq) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(nodeReq.headers)) {
    if (value == null) continue;
    headers.set(key, Array.isArray(value) ? value.join(', ') : String(value));
  }
  return headers;
}

function dashboardHeaderMap() {
  const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
  const map = new Map();
  for (const block of config.headers) {
    if (block.source === '/dashboard' || block.source === '/dashboard/(.*)') map.set(block.source, block.headers);
  }
  return map;
}

const dashboardHeaders = dashboardHeaderMap();

function applyDashboardHeaders(nodeRes, pathname) {
  const source = pathname === '/dashboard' ? '/dashboard' : '/dashboard/(.*)';
  for (const header of dashboardHeaders.get(source) || []) {
    nodeRes.setHeader(header.key, header.value);
  }
}

function sendText(nodeRes, status, body) {
  nodeRes.statusCode = status;
  nodeRes.setHeader('content-type', 'text/plain; charset=utf-8');
  nodeRes.end(body);
}

function publicFile(pathname) {
  if (pathname.includes('\0') || pathname.includes('\\') || pathname.includes('..')) return null;
  const parts = pathname.split('/').filter(Boolean);
  if (parts.some((part) => part === '..' || part.startsWith('.'))) return null;
  const relative = parts.length ? parts.join('/') : 'index.html';
  const full = resolve(root, relative);
  if (full !== root && !full.startsWith(`${root}${sep}`)) return null;
  return full;
}

function sendFile(nodeRes, file, { status = 200, method = 'GET', pathname = '' } = {}) {
  const type = TYPES[extname(file)] || 'application/octet-stream';
  const body = readFileSync(file);
  nodeRes.statusCode = status;
  nodeRes.setHeader('content-type', type);
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) applyDashboardHeaders(nodeRes, pathname);
  if (method === 'HEAD') nodeRes.end();
  else nodeRes.end(body);
}

function sendMissing(nodeRes, method) {
  const file = join(root, '404.html');
  if (existsSync(file)) sendFile(nodeRes, file, { status: 404, method });
  else sendText(nodeRes, 404, 'Not found');
}

function dashboardFile(pathname) {
  if (pathname === '/dashboard' || pathname === '/dashboard/') return join(root, 'dashboard', 'index.html');
  if (!pathname.startsWith('/dashboard/')) return null;
  const relative = pathname.slice('/dashboard/'.length);
  if (!relative || relative.includes('..') || relative.split('/').some((part) => part.startsWith('.'))) return null;
  const full = resolve(root, 'dashboard', relative);
  const dashboardRoot = join(root, 'dashboard');
  if (full !== dashboardRoot && !full.startsWith(`${dashboardRoot}${sep}`)) return null;
  return full;
}

function handlers(pathname) {
  if (pathname === '/api/auth/login') return login;
  if (pathname === '/api/auth/logout') return logout;
  if (pathname === '/api/dashboard/data') return data;
  return null;
}

function servePublic(nodeReq, nodeRes, pathname) {
  if (nodeReq.method !== 'GET' && nodeReq.method !== 'HEAD') {
    nodeRes.statusCode = 405;
    nodeRes.setHeader('allow', 'GET, HEAD');
    nodeRes.end('Use GET.');
    return;
  }
  const file = publicFile(pathname);
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    sendMissing(nodeRes, nodeReq.method);
    return;
  }
  sendFile(nodeRes, file, { method: nodeReq.method });
}

async function serveGated(nodeReq, nodeRes, url, pathname) {
  gateHits += 1;
  const request = new Request(url, { method: nodeReq.method, headers: headersOf(nodeReq) });
  const decision = gate(request);
  if (decision.type === 'text') {
    sendText(nodeRes, decision.status, decision.body);
    return;
  }
  if (decision.type === 'json') {
    nodeRes.statusCode = decision.status;
    nodeRes.setHeader('content-type', 'application/json; charset=utf-8');
    nodeRes.setHeader('x-robots-tag', 'noindex, nofollow');
    nodeRes.setHeader('cache-control', 'private, no-store');
    nodeRes.end(JSON.stringify(decision.body));
    return;
  }
  const target = decision.type === 'rewrite' ? decision.pathname : pathname;
  const handler = handlers(target);
  if (handler) {
    nodeReq.query = Object.fromEntries(url.searchParams);
    await handler(nodeReq, nodeRes);
    return;
  }
  const file = dashboardFile(target);
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    sendMissing(nodeRes, nodeReq.method);
    return;
  }
  sendFile(nodeRes, file, { method: nodeReq.method, pathname: target });
}

async function onRequest(nodeReq, nodeRes) {
  const host = nodeReq.headers.host || '127.0.0.1';
  const url = new URL(nodeReq.url || '/', `http://${host}`);
  let pathname = url.pathname;
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    sendText(nodeRes, 400, 'Bad path.');
    return;
  }
  if (!middlewareMatches(pathname)) {
    servePublic(nodeReq, nodeRes, pathname);
    return;
  }
  await serveGated(nodeReq, nodeRes, url, pathname);
}

export function start(port = 0, { loadEnv = true } = {}) {
  if (loadEnv) loadEnvFile();
  const server = createServer((nodeReq, nodeRes) => {
    onRequest(nodeReq, nodeRes).catch(() => {
      if (!nodeRes.headersSent) nodeRes.statusCode = 500;
      nodeRes.end('The preview server hit an error.');
    });
  });
  return new Promise((resolveListen) => {
    server.listen(port, '127.0.0.1', () => resolveListen(server));
  });
}

const isDirect = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isDirect) {
  const port = Number(process.env.PORT || 4173);
  start(port).then((server) => {
    console.log(`listening ${server.address().port}`);
  });
}
