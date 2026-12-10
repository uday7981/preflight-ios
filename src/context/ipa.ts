import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { unzipSync } from 'fflate';

import { asDict, plistFromSignedBlob, tryParsePlist, type PlistValue } from '../util/plist.js';
import type { PrivacyManifest } from './appconfig.js';

export interface IpaInfo {
  path: string;
  appName: string;
  info: Record<string, PlistValue>;
  entitlements: Record<string, PlistValue>;
  provision?: {
    name?: string;
    teamName?: string;
    expires?: Date;
    /** Ad hoc / development profiles list devices; App Store ones don't. */
    hasDevices: boolean;
    getTaskAllow: boolean;
  };
  manifests: PrivacyManifest[];
  /** Embedded frameworks and SDK bundles, by name without extension. */
  frameworks: string[];
  /** Readable strings from the executable and JS / Dart bundles, for content checks. */
  strings: string;
  /** Which bundle files the strings came from. */
  stringSources: string[];
  /** Localised InfoPlist.strings, so purpose strings can be checked per language. */
  localizedInfo: Record<string, Record<string, string>>;
  hasAssetsCar: boolean;
  sizeBytes: number;
}

const MAX_STRING_BYTES = 40_000_000;

/** Reads a built app: .ipa (zip), .xcarchive or .app folder. */
export function readIpa(path: string): IpaInfo {
  const st = statSync(path);
  if (st.isDirectory()) return readAppDir(path, st.size);
  const files: Record<string, Uint8Array> = unzipSync(readFileSync(path), {
    filter: (f) => {
      const n = f.name;
      if (!/^Payload\/[^/]+\.app\//.test(n)) return false;
      const inner = n.replace(/^Payload\/[^/]+\.app\//, '');
      return (
        inner === 'Info.plist' ||
        inner === 'embedded.mobileprovision' ||
        inner === 'Assets.car' ||
        inner === 'main.jsbundle' ||
        n.endsWith('PrivacyInfo.xcprivacy') ||
        /\.lproj\/InfoPlist\.strings$/.test(inner) ||
        /^Frameworks\/[^/]+\.framework\/Info\.plist$/.test(inner) ||
        inner === 'Frameworks/App.framework/App' ||
        /flutter_assets\/.+\.(json|txt)$/.test(inner) ||
        /^[^/]+$/.test(inner) // the executable and other top-level files
      );
    },
  });
  const names = Object.keys(files);
  const appDir = names.find((n) => /^Payload\/[^/]+\.app\/Info\.plist$/.test(n))?.replace(/Info\.plist$/, '');
  if (!appDir) throw new Error(`${basename(path)} doesn't look like an .ipa (no Payload/*.app/Info.plist).`);
  const get = (inner: string) => (files[appDir + inner] ? Buffer.from(files[appDir + inner]) : undefined);
  const list = names.filter((n) => n.startsWith(appDir)).map((n) => n.slice(appDir.length));
  return build(path, appDir.split('/')[1], list, get, st.size);
}

function readAppDir(path: string, size: number): IpaInfo {
  let app = path;
  if (path.endsWith('.xcarchive')) {
    const apps = join(path, 'Products', 'Applications');
    const first = readdirSync(apps).find((f) => f.endsWith('.app'));
    if (!first) throw new Error('No .app inside the .xcarchive.');
    app = join(apps, first);
  }
  const list: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 6) return;
    for (const f of readdirSync(dir)) {
      const full = join(dir, f);
      const s = statSync(full);
      if (s.isDirectory()) walk(full, depth + 1);
      else list.push(relative(app, full));
    }
  };
  walk(app, 0);
  const get = (inner: string) => (existsSync(join(app, inner)) ? readFileSync(join(app, inner)) : undefined);
  return build(path, basename(app), list, get, size);
}

function build(path: string, appName: string, list: string[], get: (inner: string) => Buffer | undefined, size: number): IpaInfo {
  const info = asDict(tryParsePlist(get('Info.plist') ?? Buffer.alloc(0)));
  const prov = get('embedded.mobileprovision');
  const provDict = prov ? asDict(plistFromSignedBlob(prov)) : undefined;
  const entitlements = asDict(provDict?.Entitlements);

  const manifests: PrivacyManifest[] = list
    .filter((f) => f.endsWith('PrivacyInfo.xcprivacy'))
    .map((f) => ({ path: f, data: asDict(tryParsePlist(get(f) ?? Buffer.alloc(0))), app: f === 'PrivacyInfo.xcprivacy' }));

  const frameworks = [
    ...new Set(
      list
        .map((f) => /^(?:Frameworks\/)?([^/]+)\.(framework|bundle)\//.exec(f)?.[1])
        .filter((x): x is string => !!x),
    ),
  ];

  const exe = typeof info.CFBundleExecutable === 'string' ? info.CFBundleExecutable : undefined;
  const sources: string[] = [];
  let strings = '';
  const add = (name: string, buf: Buffer | undefined, binary: boolean) => {
    if (!buf || strings.length > MAX_STRING_BYTES) return;
    sources.push(name);
    strings += '\n' + (binary ? printable(buf) : buf.toString('utf8'));
  };
  if (exe) add(exe, get(exe), true);
  add('main.jsbundle', get('main.jsbundle'), !isText(get('main.jsbundle')));
  for (const f of list.filter((f) => /flutter_assets\/.+\.(json|txt)$/.test(f)).slice(0, 50)) add(f, get(f), false);
  const appFw = list.find((f) => /^Frameworks\/App\.framework\/App$/.test(f)); // Flutter's compiled Dart
  if (appFw) add(appFw, get(appFw), true);

  const localizedInfo: Record<string, Record<string, string>> = {};
  for (const f of list.filter((f) => /\.lproj\/InfoPlist\.strings$/.test(f))) {
    const lang = f.split('/')[0].replace('.lproj', '');
    const d = asDict(tryParsePlist(get(f) ?? Buffer.alloc(0)));
    localizedInfo[lang] = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, String(v)]));
  }

  return {
    path,
    appName,
    info,
    entitlements,
    provision: provDict
      ? {
          name: provDict.Name as string,
          teamName: provDict.TeamName as string,
          expires: provDict.ExpirationDate as Date,
          hasDevices: Array.isArray(provDict.ProvisionedDevices) && provDict.ProvisionedDevices.length > 0,
          getTaskAllow: entitlements['get-task-allow'] === true,
        }
      : undefined,
    manifests,
    frameworks,
    strings,
    stringSources: sources,
    localizedInfo,
    hasAssetsCar: list.includes('Assets.car'),
    sizeBytes: size,
  };
}

/** Runs of 4+ printable characters, like the `strings` tool. */
function printable(buf: Buffer): string {
  const out: string[] = [];
  let start = -1;
  for (let i = 0; i <= buf.length; i++) {
    const c = i < buf.length ? buf[i] : 0;
    const ok = c >= 0x20 && c < 0x7f;
    if (ok && start < 0) start = i;
    else if (!ok && start >= 0) {
      if (i - start >= 4) out.push(buf.toString('latin1', start, i));
      start = -1;
    }
  }
  return out.join('\n');
}

function isText(buf?: Buffer): boolean {
  if (!buf) return true;
  const head = buf.subarray(0, 4096);
  return !head.includes(0);
}
