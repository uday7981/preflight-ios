import type { Context, Finding } from '../types.js';
import { defineRule, skip, truncate } from './helpers.js';

type Out = Omit<Finding, 'rule' | 'title' | 'guideline'>;

const PLACEHOLDER = /placeholder|lorem ipsum|\[(insert|company|your|tbd|tbc|todo|name|date|address)[^\]]{0,40}\]|\b(TBD|TBC)\b|coming soon|under construction|this (page|policy) (is|will be) (a )?(draft|template)|your company name|\{\{[^}]+\}\}/i;

function privacyUrls(ctx: Context): { url: string; where: string }[] {
  const out: { url: string; where: string }[] = [];
  if (ctx.config.urls.privacy) out.push({ url: ctx.config.urls.privacy, where: 'preflight.config.json' });
  for (const l of ctx.asc?.appInfo?.localizations ?? []) if (l.privacyPolicyUrl) out.push({ url: l.privacyPolicyUrl, where: `App Store Connect (${l.locale})` });
  return dedupe(out);
}

function dedupe<T extends { url: string }>(xs: T[]): T[] {
  const seen = new Set<string>();
  return xs.filter((x) => !seen.has(x.url) && seen.add(x.url));
}

export const privacyPolicyLive = defineRule({
  id: 'privacy-policy-live',
  title: 'Privacy policy page is missing, broken or a placeholder',
  category: 'legal',
  severity: 'blocker',
  guideline: '5.1.1(i)',
  why: 'Every app needs a public privacy policy that says what data is collected, how it\'s used, who it\'s shared with, how long it\'s kept and how to delete it. A 404, a login wall, a template or a draft notice gets rejected.',
  fix: 'Publish a real policy covering: data collected, purposes, third parties (name your SDKs), retention, deletion and contact. Make it load without login.',
  sources: ['live'],
  async check(ctx) {
    const urls = privacyUrls(ctx);
    if (!urls.length) return skip('No privacy URL (set urls.privacy in preflight.config.json or connect App Store Connect)');
    const out: Out[] = [];
    for (const { url, where } of urls) {
      const r = await ctx.http(url);
      if (!r.ok) {
        out.push({ severity: 'blocker', message: `${url} (${where}) returns ${r.status || r.error}.`, location: { url } });
        continue;
      }
      const ph = PLACEHOLDER.exec(r.text);
      if (ph) out.push({ severity: 'blocker', message: `${url} contains "${truncate(r.text.slice(Math.max(0, ph.index - 30), ph.index + 60), 90)}".`, location: { url } });
      if (r.text.length < 800) out.push({ severity: 'warning', message: `${url} is very short (${r.text.length} characters). Apple expects a complete policy.`, location: { url } });
      if (/\b(sign in|log in)\b/i.test(r.text.slice(0, 300)) && r.text.length < 2000) out.push({ severity: 'blocker', message: `${url} looks like a login page.`, location: { url } });
      const missing = [
        [/collect|information we|data we|personal (data|information)/i, 'what data is collected'],
        [/delet|remov|eras/i, 'how to delete data'],
        [/contact|email|@/i, 'how to contact you'],
        [/third[- ]part|share|service provider|processor/i, 'who data is shared with'],
      ].filter(([re]) => !(re as RegExp).test(r.text)).map(([, w]) => w);
      if (missing.length) out.push({ severity: 'warning', message: `${url} doesn't seem to cover ${missing.join(', ')}.`, location: { url } });
    }
    return out;
  },
});

export const supportUrlLive = defineRule({
  id: 'support-url-live',
  title: 'Support or marketing URL doesn\'t work',
  category: 'metadata',
  severity: 'blocker',
  guideline: '1.5',
  why: 'The support URL must lead to a working page where people can contact you. Reviewers open it.',
  fix: 'Point it at a live page with a contact email, form or phone number.',
  sources: ['live'],
  async check(ctx) {
    const urls = dedupe([
      ...(ctx.config.urls.support ? [{ url: ctx.config.urls.support, kind: 'support' }] : []),
      ...(ctx.config.urls.marketing ? [{ url: ctx.config.urls.marketing, kind: 'marketing' }] : []),
      ...(ctx.asc?.localizations ?? []).flatMap((l) => [
        ...(l.supportUrl ? [{ url: l.supportUrl, kind: `support (${l.locale})` }] : []),
        ...(l.marketingUrl ? [{ url: l.marketingUrl, kind: `marketing (${l.locale})` }] : []),
      ]),
    ]);
    if (!urls.length) return skip('No support URL (set urls.support or connect App Store Connect)');
    const out: Out[] = [];
    for (const u of urls) {
      const r = await ctx.http(u.url);
      // Some sites block non-browser clients with 403; that's not what a reviewer sees.
      if (!r.ok && r.status !== 403) out.push({ severity: u.kind.startsWith('support') ? 'blocker' : 'warning', message: `${u.kind} URL ${u.url} returns ${r.status || r.error}.`, location: { url: u.url } });
      else if (r.ok && u.kind.startsWith('support') && !/contact|support|help|email|@|phone|call/i.test(r.text)) out.push({ severity: 'warning', message: `Support URL ${u.url} has no visible way to contact you.`, location: { url: u.url } });
    }
    return out;
  },
});

export const termsLive = defineRule({
  id: 'terms-live',
  title: 'Terms of use page is broken or a placeholder',
  category: 'legal',
  severity: 'blocker',
  guideline: '3.1.2 / 5.1.1',
  why: 'If the app links to terms (required for subscriptions), the page must load and be real.',
  fix: 'Publish real terms, or link to Apple\'s standard EULA: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
  sources: ['live'],
  async check(ctx) {
    const url = ctx.config.urls.terms;
    if (!url) return skip('No terms URL (set urls.terms)');
    const r = await ctx.http(url);
    if (!r.ok) return [{ severity: 'blocker', message: `${url} returns ${r.status || r.error}.`, location: { url } }];
    const ph = PLACEHOLDER.exec(r.text);
    return ph ? [{ severity: 'blocker', message: `${url} contains "${truncate(r.text.slice(Math.max(0, ph.index - 30), ph.index + 60), 90)}".`, location: { url } }] : [];
  },
});

export const probes = defineRule({
  id: 'live-probes',
  title: 'Your live checks (demo login, API health)',
  category: 'accounts',
  severity: 'blocker',
  guideline: '2.1',
  why: 'Reviewers use production. If the demo account stopped working, or the API is down, the app is rejected as broken. These are the requests you listed in preflight.config.json "probes".',
  fix: 'Fix the endpoint or the demo account, then run again.',
  sources: ['live'],
  async check(ctx) {
    if (!ctx.config.probes.length) return skip('No probes in preflight.config.json');
    const out: Out[] = [];
    for (const p of ctx.config.probes) {
      try {
        const res = await fetch(p.url, {
          method: p.method ?? (p.body ? 'POST' : 'GET'),
          headers: { 'content-type': 'application/json', ...p.headers },
          body: p.body === undefined ? undefined : typeof p.body === 'string' ? p.body : JSON.stringify(p.body),
          signal: AbortSignal.timeout(20_000),
        });
        const text = await res.text();
        const statusOk = p.expectStatus ? res.status === p.expectStatus : res.ok;
        if (!statusOk) out.push({ severity: 'blocker', message: `${p.name}: ${p.method ?? 'GET'} ${p.url} returned ${res.status} (expected ${p.expectStatus ?? '2xx'}).`, location: { url: p.url } });
        else if (p.expectBody && !text.includes(p.expectBody)) out.push({ severity: 'blocker', message: `${p.name}: response doesn't contain "${p.expectBody}".`, location: { url: p.url } });
      } catch (e) {
        out.push({ severity: 'blocker', message: `${p.name}: ${(e as Error).message}.`, location: { url: p.url } });
      }
    }
    return out;
  },
});

export const liveRules = [privacyPolicyLive, supportUrlLive, termsLive, probes];
