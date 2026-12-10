import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import type { InfoPlist } from '../types.js';
import { asDict, tryParsePlist, type PlistValue } from '../util/plist.js';
import { findFiles, type ProjectInfo } from './project.js';

export interface PrivacyManifest {
  path: string;
  data: Record<string, PlistValue>;
  /** True for the app's own manifest, false for an SDK's. */
  app: boolean;
}

export interface AppConfig {
  plist?: InfoPlist;
  entitlements: Record<string, PlistValue>;
  entitlementsFile?: string;
  manifests: PrivacyManifest[];
  /** The 1024px App Store icon, if we could find it. */
  marketingIcon?: string;
}

const NOT_APP_TARGET = /(Tests?|UITests|Extension|Widget|Watch|Intents|NotificationService|NotificationContent|Share|Clip|Pods|Keyboard|Sticker)/;

/** Reads the app's Info.plist, entitlements and privacy manifests from source, for any framework. */
export function readAppConfig(root: string, project: ProjectInfo, opts: { expoIntrospect: boolean; notes: string[] }): AppConfig {
  const out: AppConfig = { entitlements: {}, manifests: [] };

  // Expo with Continuous Native Generation: ios/ is generated at build time (and usually git-ignored),
  // so a local copy may be stale. The Expo config is the source of truth.
  if (project.frameworks.includes('expo') && (!project.iosDir || iosIsGenerated(root, project.iosDir))) {
    const expo = readExpo(root, opts);
    if (expo) return expo;
  }
  if (!project.iosDir) return out;

  const iosRoot = join(root, project.iosDir);
  const plists = findFiles(iosRoot, 'Info.plist', 5)
    .filter((p) => !NOT_APP_TARGET.test(relative(iosRoot, p)))
    .map((p) => ({ p, v: asDict(tryParsePlist(readFileSync(p))) }))
    .filter((x) => Object.keys(x.v).length > 0)
    .sort((a, b) => score(b.v) - score(a.v));

  const values: Record<string, unknown> = {};
  const origin: Record<string, string> = {};
  const main = plists[0];
  if (main) {
    const rel = relative(root, main.p);
    for (const [k, v] of Object.entries(main.v)) {
      values[k] = v;
      origin[k] = rel;
    }
  }

  // Xcode 13+ generates much of Info.plist from build settings (INFOPLIST_KEY_*).
  for (const pbx of findFiles(iosRoot, 'project.pbxproj', 3)) {
    const text = readFileSync(pbx, 'utf8');
    const rel = relative(root, pbx);
    for (const m of text.matchAll(/INFOPLIST_KEY_(\w+)\s*=\s*("(?:[^"\\]|\\.)*"|[^;]+);/g)) {
      const key = m[1] === 'UISupportedInterfaceOrientations_iPad' ? 'UISupportedInterfaceOrientations~ipad' : m[1];
      if (key in values && origin[key] !== rel) continue;
      const value = m[2].replace(/^"|"$/g, '').replace(/\\"/g, '"');
      values[key] = key === 'UISupportedInterfaceOrientations~ipad' ? value.split(/\s+/).filter(Boolean) : value;
      origin[key] = rel;
    }
    for (const m of text.matchAll(/MARKETING_VERSION\s*=\s*([^;]+);/g)) {
      values.CFBundleShortVersionString ??= m[1].trim();
      origin.CFBundleShortVersionString ??= rel;
    }
    for (const m of text.matchAll(/TARGETED_DEVICE_FAMILY\s*=\s*"?([\d,]+)"?;/g)) {
      values.UIDeviceFamily ??= m[1].split(',').map(Number);
      origin.UIDeviceFamily ??= rel;
    }
    for (const m of text.matchAll(/CODE_SIGN_ENTITLEMENTS\s*=\s*"?([^";]+)"?;/g)) {
      const ent = join(iosRoot, m[1].trim());
      if (!out.entitlementsFile && existsSync(ent) && !NOT_APP_TARGET.test(m[1])) {
        out.entitlementsFile = relative(root, ent);
        out.entitlements = asDict(tryParsePlist(readFileSync(ent)));
      }
    }
  }
  if (!out.entitlementsFile) {
    const ent = findFiles(iosRoot, /\.entitlements$/, 4).find((p) => !NOT_APP_TARGET.test(relative(iosRoot, p)));
    if (ent) {
      out.entitlementsFile = relative(root, ent);
      out.entitlements = asDict(tryParsePlist(readFileSync(ent)));
    }
  }

  if (Object.keys(values).length) out.plist = { values, origin, from: 'project' };

  for (const p of findFiles(iosRoot, 'PrivacyInfo.xcprivacy', 5)) {
    const rel = relative(iosRoot, p);
    if (/Pods|\.symlinks/.test(rel)) continue;
    out.manifests.push({ path: relative(root, p), data: asDict(tryParsePlist(readFileSync(p))), app: !NOT_APP_TARGET.test(rel) });
  }

  const iconSet = findFiles(iosRoot, 'AppIcon.appiconset', 6)[0];
  if (iconSet) out.marketingIcon = marketingIcon(iconSet);
  return out;
}

function iosIsGenerated(root: string, iosDir: string): boolean {
  try {
    const ignore = readFileSync(join(root, '.gitignore'), 'utf8').split('\n').map((l) => l.trim());
    return ignore.some((l) => [iosDir, `/${iosDir}`, `${iosDir}/`, `/${iosDir}/`].includes(l));
  } catch {
    return false;
  }
}

function score(v: Record<string, PlistValue>): number {
  return (v.CFBundleExecutable ? 10 : 0) + (v.UILaunchStoryboardName || v.UILaunchScreen ? 5 : 0) + Object.keys(v).length / 100;
}

function marketingIcon(iconSet: string): string | undefined {
  try {
    const contents = JSON.parse(readFileSync(join(iconSet, 'Contents.json'), 'utf8'));
    const img = (contents.images ?? []).find(
      (i: any) => i.filename && (i.idiom === 'ios-marketing' || i.size === '1024x1024'),
    );
    return img ? join(iconSet, img.filename) : undefined;
  } catch {
    return undefined;
  }
}

/** Expo without a committed ios/ folder: the config is the source of truth. */
function readExpo(root: string, opts: { expoIntrospect: boolean; notes: string[] }): AppConfig | undefined {
  let ios: any;
  let exp: any;
  if (opts.expoIntrospect && existsSync(join(root, 'node_modules', 'expo'))) {
    try {
      const raw = execFileSync('npx', ['expo', 'config', '--type', 'introspect', '--json'], {
        cwd: root,
        timeout: 90_000,
        stdio: ['ignore', 'pipe', 'ignore'],
        env: { ...process.env, EXPO_NO_TELEMETRY: '1' },
      }).toString();
      exp = JSON.parse(raw.slice(raw.indexOf('{')));
      ios = exp.ios;
    } catch {
      opts.notes.push('Could not run `expo config --type introspect`; read app.json only (plugin-added Info.plist keys may be missing).');
    }
  }
  if (!exp) {
    const appJson = (() => {
      try {
        return JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
      } catch {
        return undefined;
      }
    })();
    exp = appJson?.expo ?? appJson;
    ios = exp?.ios;
    if (!exp) {
      opts.notes.push('Expo project with a dynamic app.config: install dependencies so preflight can run `expo config`, or pass --ipa.');
      return undefined;
    }
  }
  const file = existsSync(join(root, 'app.config.ts')) ? 'app.config.ts' : existsSync(join(root, 'app.config.js')) ? 'app.config.js' : 'app.json';
  const values: Record<string, unknown> = { ...(ios?.infoPlist ?? {}) };
  if (ios?.bundleIdentifier) values.CFBundleIdentifier = ios.bundleIdentifier;
  if (exp.version) values.CFBundleShortVersionString = exp.version;
  if (ios?.buildNumber) values.CFBundleVersion = ios.buildNumber;
  values.UIDeviceFamily = ios?.supportsTablet || ios?.isTabletOnly ? [1, 2] : [1];
  if (ios?.usesAppleSignIn) values.__usesAppleSignIn = true;
  values.UILaunchStoryboardName ??= 'SplashScreen'; // Expo always generates one
  if (ios?.config?.usesNonExemptEncryption !== undefined) values.ITSAppUsesNonExemptEncryption ??= ios.config.usesNonExemptEncryption;
  const origin = Object.fromEntries(Object.keys(values).map((k) => [k, file]));
  const manifests: PrivacyManifest[] = [];
  if (ios?.privacyManifests) manifests.push({ path: file, data: ios.privacyManifests, app: true });
  const icon = ios?.icon ?? exp.icon;
  return {
    plist: { values, origin, from: 'expo' },
    entitlements: ios?.entitlements ?? (ios?.usesAppleSignIn ? { 'com.apple.developer.applesignin': ['Default'] } : {}),
    entitlementsFile: file,
    manifests,
    marketingIcon: typeof icon === 'string' ? join(root, icon) : undefined,
  };
}

