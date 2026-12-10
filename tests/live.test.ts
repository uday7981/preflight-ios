import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG } from '../src/config.js';
import { makeHttp } from '../src/context/http.js';
import { RULES } from '../src/rules/index.js';
import type { Context } from '../src/types.js';

const REAL = `<html><body><h1>Privacy policy</h1>${'<p>We collect your name and email to run your account. We share data with our hosting provider and service providers only. You can delete your account in the app or by emailing privacy@example.com, and we remove your data within 30 days. Contact us at privacy@example.com.</p>'.repeat(4)}</body></html>`;
const PLACEHOLDER = `<html><body><h1>Privacy</h1><p class="ph">Placeholder text. Our legal adviser must replace this page before launch.</p>${'<p>We collect data. Contact us. Delete. Third party.</p>'.repeat(20)}</body></html>`;

let base = '';
const server = createServer((req, res) => {
  if (req.url === '/real') return res.writeHead(200, { 'content-type': 'text/html' }).end(REAL);
  if (req.url === '/placeholder') return res.writeHead(200, { 'content-type': 'text/html' }).end(PLACEHOLDER);
  if (req.url === '/login' && req.method === 'POST') return res.writeHead(401).end('nope');
  res.writeHead(404).end('not found');
});
beforeAll(() => new Promise<void>((r) => server.listen(0, '127.0.0.1', () => ((base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`), r()))));
afterAll(() => new Promise<void>((r) => server.close(() => r())));

async function check(id: string, config: Partial<Context['config']>) {
  const ctx: Context = { root: '/x', config: { ...DEFAULT_CONFIG, ...config }, http: makeHttp(5000), notes: [] };
  const r = await RULES.find((x) => x.id === id)!.check(ctx);
  return Array.isArray(r) ? r.map((f) => `${f.severity}: ${f.message}`) : [`skip: ${r.skip}`];
}

describe('live checks', () => {
  it('accepts a real privacy policy', async () => expect(await check('privacy-policy-live', { urls: { privacy: `${base}/real` } })).toEqual([]));
  it('catches a placeholder policy', async () => expect((await check('privacy-policy-live', { urls: { privacy: `${base}/placeholder` } })).join()).toMatch(/blocker:.*Placeholder text/));
  it('catches a 404', async () => expect((await check('privacy-policy-live', { urls: { privacy: `${base}/gone` } })).join()).toContain('returns 404'));
  it('runs probes', async () => {
    const r = await check('live-probes', { probes: [{ name: 'Demo login works', method: 'POST', url: `${base}/login`, body: { u: 'demo' }, expectStatus: 200 }] });
    expect(r.join()).toContain('Demo login works: POST');
    expect(r.join()).toContain('returned 401');
  });
});
