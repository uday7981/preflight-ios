import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { run } from '../src/index.js';
import { RULES } from '../src/rules/index.js';
import type { Report } from '../src/types.js';

const fx = (p: string) => fileURLToPath(new URL(`./fixtures/${p}`, import.meta.url));
const opts = { live: false, config: { expoIntrospect: false } } as const;

const ids = (r: Report, sev?: string) => [...new Set(r.runs.flatMap((x) => x.findings).filter((f) => !sev || f.severity === sev).map((f) => f.rule))].sort();
const messages = (r: Report, rule: string) => r.runs.flatMap((x) => x.findings).filter((f) => f.rule === rule).map((f) => f.message);

describe('rule catalogue', () => {
  it('has unique ids and complete docs', () => {
    const seen = new Set<string>();
    for (const r of RULES) {
      expect(seen.has(r.id), r.id).toBe(false);
      seen.add(r.id);
      expect(r.id).toMatch(/^[a-z0-9-]+$/);
      expect(r.why.length, r.id).toBeGreaterThan(40);
      expect(r.fix.length, r.id).toBeGreaterThan(20);
      expect(r.sources.length, r.id).toBeGreaterThan(0);
    }
  });

  it('never uses long dashes in user-facing text', () => {
    for (const r of RULES) for (const t of [r.title, r.why, r.fix]) expect(t, r.id).not.toMatch(/[—–]/);
  });
});

describe('native Swift app with problems', async () => {
  const r = await run({ root: fx('swift-bad'), ...opts });

  it('detects the framework', () => expect(r.inputs.frameworks).toEqual(['native']));

  it('catches the blockers Apple rejects for', () => {
    expect(ids(r, 'blocker')).toEqual(
      expect.arrayContaining([
        'account-deletion',
        'content-beta',
        'content-placeholder',
        'iap-restore-purchases',
        'iap-subscription-disclosures',
        'ipad-multitasking-orientations',
        'launch-screen',
        'permission-missing',
        'permission-vague',
        'sign-in-with-apple',
      ]),
    );
  });

  it('reads Info.plist keys Xcode generates from build settings', () => {
    expect(messages(r, 'permission-vague').join('\n')).toContain('NSCameraUsageDescription');
  });

  it.each([false, true])('reads the Xcode iPad orientation list with an explicit plist value: %s', async (explicitPlist) => {
    const root = mkdtempSync(join(tmpdir(), 'preflight-ipad-'));
    try {
      cpSync(fx('swift-bad'), root, { recursive: true });
      const pbx = join(root, 'ios/BadApp.xcodeproj/project.pbxproj');
      const orientations = ['Portrait', 'PortraitUpsideDown', 'LandscapeLeft', 'LandscapeRight']
        .map((o) => `UIInterfaceOrientation${o}`).join('  ');
      writeFileSync(pbx, readFileSync(pbx, 'utf8').replace(
        'INFOPLIST_KEY_UISupportedInterfaceOrientations_iPad = "UIInterfaceOrientationPortrait";',
        `INFOPLIST_KEY_UISupportedInterfaceOrientations_iPad = "  ${orientations}  ";`,
      ));
      if (!explicitPlist) {
        const plist = join(root, 'ios/BadApp/Info.plist');
        writeFileSync(plist, readFileSync(plist, 'utf8').replace(
          '  <key>UISupportedInterfaceOrientations~ipad</key><array><string>UIInterfaceOrientationPortrait</string></array>\n',
          '',
        ));
      }
      const report = await run({ root, ...opts });
      expect(ids(report, 'blocker').includes('ipad-multitasking-orientations')).toBe(explicitPlist);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('says which API needs which purpose string', () => {
    expect(messages(r, 'permission-missing').join('\n')).toContain('NSLocationWhenInUseUsageDescription');
  });

  it('flags the always-location default and unused background modes', () => {
    expect(ids(r)).toEqual(expect.arrayContaining(['permission-background-location', 'background-mode-unjustified', 'privacy-ats-arbitrary-loads', 'debug-urls']));
  });

  it('points at file and line', () => {
    const f = r.runs.flatMap((x) => x.findings).find((x) => x.rule === 'account-deletion')!;
    expect(f.location?.file).toBe('ios/BadApp/ContentView.swift');
    expect(f.location?.line).toBe(12);
  });
});

describe('native Swift app done right', async () => {
  const r = await run({ root: fx('swift-good'), ...opts });
  it('has no blockers or warnings', () => {
    expect(ids(r, 'blocker')).toEqual([]);
    expect(ids(r, 'warning')).toEqual([]);
  });
});

describe('Expo app (config without a native folder)', async () => {
  const r = await run({ root: fx('expo-bad'), ...opts });
  it('reads app.json', () => {
    expect(r.inputs.frameworks).toEqual(expect.arrayContaining(['expo', 'react-native']));
    expect(messages(r, 'permission-vague').join('\n')).toContain('NSLocationWhenInUseUsageDescription');
  });
  it('catches the camera without a purpose string, digital goods via Stripe, and ads without ATT', () => {
    expect(ids(r, 'blocker')).toEqual(expect.arrayContaining(['permission-missing', 'iap-digital-goods-external', 'privacy-tracking-att']));
  });
  it('flags other platforms and coming soon', () => {
    expect(ids(r)).toEqual(expect.arrayContaining(['content-other-platforms', 'content-placeholder']));
  });
  it('respects physical goods config', async () => {
    const r2 = await run({ root: fx('expo-bad'), live: false, config: { expoIntrospect: false, app: { physicalGoodsOrServices: true } } });
    expect(ids(r2)).not.toContain('iap-digital-goods-external');
  });
});

describe('Flutter app', async () => {
  const r = await run({ root: fx('flutter-bad'), ...opts });
  it('detects Flutter and its plugins', () => expect(r.inputs.frameworks).toEqual(['flutter']));
  it('catches Google sign-in without Apple, no account deletion, no restore', () => {
    expect(ids(r, 'blocker')).toEqual(expect.arrayContaining(['sign-in-with-apple', 'account-deletion', 'iap-restore-purchases']));
  });
  it('knows image_picker needs the photo library string, and "camera" is too vague', () => {
    expect(messages(r, 'permission-missing').join()).toContain('NSPhotoLibraryUsageDescription');
    expect(messages(r, 'permission-vague').join()).toContain('NSCameraUsageDescription');
  });
});

describe('.ipa inspection', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'preflight-'));
  const ipa = join(dir, 'Demo.ipa');
  const prov = Buffer.concat([Buffer.from([0x30, 0x80]), readFileSync(fx('ipa-parts/embedded.xml')), Buffer.from([0, 0])]);
  const exe = Buffer.concat([Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 0, 0]), Buffer.from('\0CLLocationManager\0NSUserDefaults\0AVCaptureDevice\0http://localhost:8000/api\0Welcome to the beta version\0')]);
  writeFileSync(
    ipa,
    zipSync({
      'Payload/Demo.app/Info.plist': readFileSync(fx('ipa-parts/Info.bplist')),
      'Payload/Demo.app/embedded.mobileprovision': prov,
      'Payload/Demo.app/Demo': exe,
      'Payload/Demo.app/Frameworks/Alamofire.framework/Info.plist': Buffer.from('<plist><dict/></plist>'),
      'Payload/Demo.app/Frameworks/Alamofire.framework/Alamofire': Buffer.from('bin'),
    }),
  );
  const r = await run({ project: false, ipa, live: false });

  it('reads the binary Info.plist, signing and frameworks', () => {
    expect(r.inputs.ipa).toBe(ipa);
    expect(ids(r, 'blocker')).toEqual(expect.arrayContaining(['build-distribution-signing', 'permission-missing', 'privacy-required-reason-api', 'privacy-sdk-manifest', 'content-beta']));
  });
  it('finds API use in the compiled binary', () => {
    expect(messages(r, 'permission-missing').join('\n')).toContain('NSCameraUsageDescription');
    expect(messages(r, 'permission-missing').join('\n')).not.toContain('NSLocationWhenInUseUsageDescription');
  });
  it('flags dev URLs in the build', () => expect(messages(r, 'debug-urls').join()).toContain('http://localhost:8000/api'));
});

describe('config', async () => {
  it('ignores rules and overrides severity', async () => {
    const r = await run({ root: fx('swift-bad'), live: false, config: { ignore: ['account-deletion'], severity: { 'content-beta': 'info' }, expoIntrospect: false } });
    expect(ids(r)).not.toContain('account-deletion');
    expect(r.runs.find((x) => x.rule.id === 'content-beta')!.findings.every((f) => f.severity === 'info')).toBe(true);
  });
  it('filters by category', async () => {
    const r = await run({ root: fx('swift-bad'), live: false, only: ['payments'], config: { expoIntrospect: false } });
    expect(new Set(r.runs.map((x) => x.rule.category))).toEqual(new Set(['payments']));
  });
});
