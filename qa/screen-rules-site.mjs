#!/usr/bin/env node
// Runs the shared screen checks (qa/screen-rules.mjs) against the site served
// from the repository root, over the routes given. No network, no writes.
//
//   node qa/screen-rules-site.mjs --routes /,/about/
//   node qa/screen-rules-site.mjs --root _site --same-site https://www.samanthafernando.com
//
// Exit codes follow screen-rules.mjs: 0 nothing at or above the threshold,
// 1 findings, 2 the run could not happen. A 2 is a finding, never a pass.
//
// Importing this file does nothing: the command line runs only when it is the
// entry point, so tests can import serveDist and ROUTES safely.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { audit } from './screen-rules.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROUTES = ['/', '/biography/', '/works/', '/listen/', '/watch/', '/writing/', '/contact/', '/privacy/'];

export function serveDist(root, port = 0, { basePath = '' } = {}) {
  const prefix = basePath.replace(/\/$/, '');
  const types = {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
    '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.txt': 'text/plain',
    '.xml': 'application/xml', '.ics': 'text/calendar',
  };
  // Resolve a request path to a regular file inside root, or null. realpath
  // resolves symlinks as well as "..", so a link under the repository that
  // points outside it is refused; the boundary is compared against root plus a
  // separator, so a sibling whose name starts the same way cannot be reached.
  let rootReal;
  try {
    rootReal = fs.realpathSync(path.resolve(root));
  } catch {
    rootReal = path.resolve(root);
  }
  const inside = (candidate) => {
    let real;
    try {
      real = fs.realpathSync(candidate);
      if (!fs.statSync(real).isFile()) return null;
    } catch {
      return null;
    }
    if (real !== rootReal && !real.startsWith(rootReal + path.sep)) return null;
    return real;
  };
  const resolveFile = (candidate) => {
    const direct = inside(candidate);
    if (direct) return direct;
    if (!path.extname(candidate)) {
      const html = inside(`${candidate}.html`);
      if (html) return html;
    }
    try {
      if (fs.statSync(candidate).isDirectory()) return inside(path.join(candidate, 'index.html'));
    } catch { /* not there */ }
    return null;
  };
  const server = http.createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400);
      response.end('bad request');
      return;
    }
    // A build made for a project path (GitHub Pages /site-name/) keeps that
    // prefix in every link, so strip it here rather than serving nothing.
    if (prefix && (pathname === prefix || pathname.startsWith(`${prefix}/`))) {
      pathname = pathname.slice(prefix.length) || '/';
    }
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = resolveFile(path.join(root, pathname));
    if (!file) {
      // The fallback page goes through the same resolver: a symlinked
      // 404.html that points outside the root must not be streamed either.
      const notFound = inside(path.join(root, '404.html'));
      if (notFound) {
        response.writeHead(404, { 'content-type': 'text/html' });
        fs.createReadStream(notFound).pipe(response);
        return;
      }
      response.writeHead(404);
      response.end('not found');
      return;
    }
    response.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => {
    const at = args.indexOf(`--${name}`);
    return at === -1 ? fallback : args[at + 1];
  };

  const root = path.resolve(here, '..', option('root', '.'));
  const PORT = Number(process.env.PORT || 4321);
  const routes = (option('routes', ROUTES.join(','))).split(',').map((s) => s.trim()).filter(Boolean);
  const widths = [];
  for (let i = 0; i < args.length; i += 1) if (args[i] === '--width') widths.push(Number(args[i + 1]));
  if (!widths.length) widths.push(390, 1440);
  const failOn = option('fail-on', 'error');
  const sameSite = [];
  for (let i = 0; i < args.length; i += 1) if (args[i] === '--same-site') sameSite.push(args[i + 1]);
  if (process.env.SAME_SITE) sameSite.push(process.env.SAME_SITE);

  if (!fs.existsSync(root)) {
    console.error(`screen-rules: nothing to serve at ${root}.`);
    process.exit(2);
  }

  const server = await serveDist(root, PORT, { basePath: process.env.BASE_PATH || '' });
  let result;
  try {
    result = await audit({
      base: `http://127.0.0.1:${PORT}`,
      routes,
      widths,
      executable: process.env.SCREEN_RULES_BROWSER_PATH || undefined,
      sameSite,
    });
  } catch (error) {
    console.error(`screen-rules: the run could not happen: ${error.message}`);
    server.close();
    process.exit(2);
  }
  server.close();

  const threshold = { error: ['error'], advisory: ['error', 'advisory'], never: [] }[failOn];
  if (!threshold) {
    console.error(`screen-rules: unknown --fail-on ${failOn}`);
    process.exit(2);
  }

  console.log(`screen-rules: ${routes.length} route(s) at ${widths.join(' and ')}px, ${result.findings.length} finding(s)`);
  for (const finding of result.findings) {
    console.log(`  ${finding.severity === 'error' ? 'FAIL' : 'note'} rule ${finding.rule} ${finding.check} ${finding.route} @${finding.width}: ${finding.message}`);
  }
  const failing = result.findings.filter((f) => threshold.includes(f.severity));
  if (failing.length) {
    console.log(`screen-rules: ${failing.length} finding(s) at or above ${failOn}`);
    process.exit(1);
  }
  console.log('screen-rules: passed');
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) await main();
