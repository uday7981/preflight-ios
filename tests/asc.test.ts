import { describe, expect, it } from 'vitest';

import { DEFAULT_CONFIG } from '../src/config.js';
import type { AscSnapshot } from '../src/context/asc.js';
import { RULES } from '../src/rules/index.js';
import type { Context } from '../src/types.js';

const base: AscSnapshot = {
  app: { id: '1', name: 'Demo', bundleId: 'com.example.demo', primaryLocale: 'en-US', contentRightsDeclaration: 'DOES_NOT_USE_THIRD_PARTY_CONTENT' },
  version: { id: 'v', versionString: '1.0.0', state: 'PREPARE_FOR_SUBMISSION', copyright: '2026 Example Ltd' },
  firstVersion: true,
  build: { number: '3', version: '1.0.0', processingState: 'VALID', usesNonExemptEncryption: false },
  uploadedBuilds: ['1', '2', '3'],
  localizations: [{ locale: 'en-US', description: 'A great app for tracking runs.', keywords: 'run,track', supportUrl: 'https://example.com/help', screenshotSets: [{ displayType: 'APP_IPHONE_67', count: 5, failed: 0 }] }],
  appInfo: { primaryCategory: 'HEALTH_AND_FITNESS', ageDeclarationComplete: true, kidsAgeBand: null, localizations: [{ locale: 'en-US', name: 'Demo Runner', subtitle: 'Track every run', privacyPolicyUrl: 'https://example.com/privacy' }] },
  review: { contactFirstName: 'A', contactLastName: 'B', contactPhone: '+1 555 0100', contactEmail: 'a@example.com', demoAccountRequired: false, notes: 'No login. Tap Start to record a run; GPS is simulated on the simulator.' },
  products: [],
  hasPrice: true,
  territories: ['USA', 'GBR'],
  customEula: false,
};

async function check(asc: Partial<AscSnapshot>, ids: string[]) {
  const ctx: Context = { root: '/x', config: { ...DEFAULT_CONFIG }, http: async () => ({ url: '', finalUrl: '', status: 200, ok: true, text: '', ms: 0 }), notes: [], asc: { ...base, ...asc } };
  const out: Record<string, string[]> = {};
  for (const id of ids) {
    const r = await RULES.find((x) => x.id === id)!.check(ctx);
    out[id] = Array.isArray(r) ? r.map((f) => `${f.severity}: ${f.message}`) : [`skip: ${r.skip}`];
  }
  return out;
}

describe('App Store Connect rules', () => {
  const all = ['listing-complete', 'screenshots', 'app-name', 'metadata-content', 'app-information', 'review-contact', 'build-attached', 'version-matches-store', 'iap-products-ready', 'iap-subscription-terms-metadata'];

  it('a complete listing passes', async () => {
    const r = await check({}, all);
    for (const id of all) expect(r[id], id).toEqual([]);
  });

  it('an empty listing (the classic first submission) is caught', async () => {
    const r = await check(
      {
        localizations: [{ locale: 'en-GB', screenshotSets: [] }],
        build: undefined,
        version: { id: 'v', versionString: '1.0', state: 'PREPARE_FOR_SUBMISSION' },
        appInfo: { ...base.appInfo!, primaryCategory: undefined, ageDeclarationComplete: false, localizations: [{ locale: 'en-GB', name: 'Demo' }] },
        review: undefined,
        hasPrice: false,
        territories: [],
        app: { ...base.app, contentRightsDeclaration: undefined },
      },
      all,
    );
    expect(r['listing-complete'].join()).toMatch(/no description.*no keywords.*no support URL/s);
    expect(r['screenshots'].join()).toContain('no 6.9" or 6.5" iPhone screenshots');
    expect(r['build-attached'].join()).toContain('has no build attached');
    expect(r['app-information'].join()).toMatch(/privacy policy URL.*category.*age rating.*copyright.*Content rights.*price.*any country/s);
    expect(r['review-contact'].join()).toContain('No App Review Information');
  });

  it('catches the 1.0 vs 1.0.0 mismatch', async () => {
    const r = await check({ version: { ...base.version!, versionString: '1.0' } }, ['version-matches-store']);
    expect(r['version-matches-store'].join()).toContain('attached build is version 1.0.0; the App Store version is 1.0');
  });

  it('flags in-app purchases that are not ready and subscriptions without terms', async () => {
    const r = await check(
      {
        products: [
          { productId: 'com.example.pro.monthly', name: 'Pro Monthly', state: 'MISSING_METADATA', type: 'AUTO_RENEWABLE', group: 'Pro' },
          { productId: 'com.example.coins', name: 'Coins', state: 'READY_TO_SUBMIT', type: 'CONSUMABLE' },
        ],
      },
      ['iap-products-ready', 'iap-subscription-terms-metadata'],
    );
    expect(r['iap-products-ready'].join()).toMatch(/Pro Monthly.*missing metadata.*Ready to Submit/s);
    expect(r['iap-subscription-terms-metadata'].join()).toContain('no Terms of Use link');
  });

  it('accepts Apple\'s standard EULA linked in the description', async () => {
    const r = await check(
      {
        products: [{ productId: 'p', name: 'Pro', state: 'APPROVED', type: 'AUTO_RENEWABLE' }],
        localizations: [{ ...base.localizations[0], description: 'Pro unlocks everything. Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/' }],
      },
      ['iap-subscription-terms-metadata'],
    );
    expect(r['iap-subscription-terms-metadata']).toEqual([]);
  });

  it('checks names, trademarks and other platforms in metadata', async () => {
    const r = await check(
      {
        appInfo: { ...base.appInfo!, localizations: [{ locale: 'en-US', name: 'Run Tracker for iPhone - Free GPS Running App', privacyPolicyUrl: 'https://example.com/p' }] },
        localizations: [{ ...base.localizations[0], description: 'Also on Google Play! Join the beta.' }],
      },
      ['app-name', 'metadata-content'],
    );
    expect(r['app-name'].join()).toMatch(/max 30.*iphone.*price or ranking/is);
    expect(r['metadata-content'].join()).toMatch(/another platform.*beta/s);
  });

  it('requires What\'s New on updates only', async () => {
    expect((await check({ firstVersion: false }, ['listing-complete']))['listing-complete'].join()).toContain("What's New");
    expect((await check({ firstVersion: true }, ['listing-complete']))['listing-complete']).toEqual([]);
  });
});
