import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Framework =
  | 'expo'
  | 'react-native'
  | 'flutter'
  | 'capacitor'
  | 'cordova'
  | 'maui'
  | 'kmp'
  | 'unity'
  | 'native';

export interface ProjectInfo {
  frameworks: Framework[];
  /** npm dependencies, if there is a package.json. */
  npm: Record<string, string>;
  /** Flutter dependencies from pubspec.yaml. */
  pub: string[];
  /** CocoaPods and Swift packages named in Podfile / Package.resolved. */
  pods: string[];
  /** The folder holding the Xcode project, if any (e.g. "ios" or "."). */
  iosDir?: string;
}

const readJson = (p: string): any => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return undefined;
  }
};

const read = (p: string): string => {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    return '';
  }
};

export function detectProject(root: string): ProjectInfo {
  const fw = new Set<Framework>();
  const pkg = readJson(join(root, 'package.json'));
  const npm: Record<string, string> = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) };
  if (npm.expo) fw.add('expo');
  if (npm['react-native']) fw.add('react-native');
  if (npm['@capacitor/core'] || existsAny(root, ['capacitor.config.ts', 'capacitor.config.json', 'capacitor.config.js'])) fw.add('capacitor');
  if (npm['cordova-ios'] || (existsSync(join(root, 'config.xml')) && read(join(root, 'config.xml')).includes('cordova'))) fw.add('cordova');

  const pubspec = read(join(root, 'pubspec.yaml'));
  const pub: string[] = [];
  if (pubspec) {
    fw.add('flutter');
    for (const m of pubspec.matchAll(/^\s{2}([a-z0-9_]+):/gm)) pub.push(m[1]);
  }

  const top = safeList(root);
  if (top.some((f) => f.endsWith('.csproj') && read(join(root, f)).includes('Microsoft.Maui'))) fw.add('maui');
  if (existsSync(join(root, 'ProjectSettings', 'ProjectVersion.txt'))) fw.add('unity');
  if (['build.gradle.kts', 'shared/build.gradle.kts'].some((f) => read(join(root, f)).includes('multiplatform'))) fw.add('kmp');

  const iosDir = ['ios', 'iosApp', join('ios', 'App'), 'platforms/ios', 'Platforms/iOS', '.'].find((d) =>
    safeList(join(root, d)).some((f) => f.endsWith('.xcodeproj') || f.endsWith('.xcworkspace')),
  );
  if (fw.size === 0 && (iosDir || top.includes('Package.swift'))) fw.add('native');

  const pods: string[] = [];
  const podfile = iosDir ? read(join(root, iosDir, 'Podfile')) : read(join(root, 'Podfile'));
  for (const m of podfile.matchAll(/^\s*pod\s+['"]([^'"/]+)/gm)) pods.push(m[1]);
  const lock = iosDir ? read(join(root, iosDir, 'Podfile.lock')) : '';
  for (const m of lock.matchAll(/^\s{2}- ([A-Za-z0-9_+-]+)[\s/(]/gm)) pods.push(m[1]);
  for (const resolved of findFiles(root, 'Package.resolved', 4)) {
    const j = readJson(resolved);
    for (const p of j?.pins ?? j?.object?.pins ?? []) pods.push(p.identity ?? p.package ?? '');
  }

  return { frameworks: [...fw], npm, pub, pods: [...new Set(pods.filter(Boolean))], iosDir };
}

function existsAny(root: string, names: string[]) {
  return names.some((n) => existsSync(join(root, n)));
}

function safeList(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

/** In a monorepo, the folder holding the iOS app: the root itself, or app/, mobile/, apps/*, packages/*. */
export function findAppRoot(root: string): string {
  const isApp = (d: string) => {
    const p = detectProject(d);
    return p.frameworks.length > 0;
  };
  if (isApp(root)) return root;
  const candidates = ['app', 'mobile', 'ios-app', 'client', 'frontend', 'apps', 'packages'].flatMap((d) => {
    const full = join(root, d);
    if (!existsSync(full)) return [];
    return d === 'apps' || d === 'packages' ? safeList(full).map((x) => join(full, x)) : [full];
  });
  return candidates.find(isApp) ?? root;
}

export function findFiles(root: string, name: string | RegExp, maxDepth = 6): string[] {
  const out: string[] = [];
  const skip = new Set(['node_modules', '.git', 'Pods', 'build', 'DerivedData', '.dart_tool', 'dist']);
  const walk = (dir: string, depth: number) => {
    if (depth > maxDepth) return;
    for (const f of safeList(dir)) {
      if (skip.has(f)) continue;
      const full = join(dir, f);
      if (typeof name === 'string' ? f === name : name.test(f)) out.push(full);
      if (!f.includes('.') || f.endsWith('.xcodeproj') || f.endsWith('.xcworkspace')) walk(full, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}

/** True if any npm, pub or pod dependency matches. */
export function usesDependency(p: ProjectInfo | undefined, names: { npm?: (string | RegExp)[]; pub?: string[]; pods?: (string | RegExp)[] }): string | undefined {
  if (!p) return undefined;
  const hit = (list: string[], pats?: (string | RegExp)[]) =>
    pats?.flatMap((pat) => list.filter((n) => (typeof pat === 'string' ? n === pat : pat.test(n))))[0];
  return hit(Object.keys(p.npm), names.npm) ?? hit(p.pub, names.pub) ?? hit(p.pods, names.pods);
}
