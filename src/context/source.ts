import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { HTML_REPORT_HEADER } from '../util/html.js';

/** Folders that are never the app's own code. */
const SKIP_DIRS = new Set([
  'node_modules', '.git', '.venv', 'venv', 'site-packages', '__pycache__', 'migrations', 'Pods', 'build', 'Build', 'DerivedData', 'dist', '.dart_tool', '.symlinks',
  '.expo', '.next', 'vendor', 'Carthage', '.build', 'android', '.gradle', 'coverage', '.turbo', 'xcuserdata',
  '__tests__', '__mocks__', 'test', 'tests', 'Tests', 'UITests', 'e2e', '.maestro', 'fastlane', 'docs', 'storybook',
  '.storybook', 'web-build', 'bin', 'obj', 'Library', 'Temp', 'Logs',
]);

export const LANGS = {
  swift: ['.swift'],
  objc: ['.m', '.mm', '.h'],
  js: ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'],
  dart: ['.dart'],
  kotlin: ['.kt', '.kts'],
  csharp: ['.cs', '.xaml'],
  html: ['.html', '.vue', '.svelte'],
  /** Backend code in the same repo, for rules about what the server must do (e.g. revoking Apple tokens). */
  server: ['.py', '.rb', '.go', '.php', '.java', '.ex', '.rs'],
  strings: ['.strings', '.xcstrings', '.arb'],
  config: ['.json', '.plist', '.entitlements', '.xcprivacy', '.yaml', '.yml', '.pbxproj', '.gradle', '.podspec'],
} as const;

export type Lang = keyof typeof LANGS;

const ALL_EXTS = new Set<string>(Object.values(LANGS).flat());
const MAX_BYTES = 1_500_000;

/** Check just the marker so indexing does not cache every HTML page in the project. */
function isHtmlReport(path: string): boolean {
  let fd: number | undefined;
  try {
    fd = openSync(path, 'r');
    const header = Buffer.alloc(HTML_REPORT_HEADER.length);
    return readSync(fd, header) === header.length && header.toString() === HTML_REPORT_HEADER;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

export interface Match {
  file: string;
  line: number;
  text: string;
  match: string;
}

/** Every app source file, read lazily, searchable by regex and language. */
export class SourceIndex {
  readonly files: string[] = [];
  private cache = new Map<string, string>();

  /** In a monorepo, the app's folder relative to root (e.g. "app/"). App languages only search inside it. */
  appPrefix = '';

  constructor(readonly root: string, extraIgnore: string[] = []) {
    const ignore = new Set([...SKIP_DIRS, ...extraIgnore]);
    const walk = (dir: string, depth: number) => {
      if (depth > 12) return;
      let entries: string[];
      try {
        entries = readdirSync(dir);
      } catch {
        return;
      }
      for (const name of entries) {
        if (name.startsWith('.') && name !== '.') {
          if (!['.github'].includes(name)) continue;
        }
        const full = join(dir, name);
        let st;
        try {
          st = statSync(full);
        } catch {
          continue;
        }
        if (st.isDirectory()) {
          if (ignore.has(name) || name.endsWith('.xcassets') || name.endsWith('.framework') || name.endsWith('.xcframework')) continue;
          walk(full, depth + 1);
        } else if (ALL_EXTS.has(extname(name)) && st.size <= MAX_BYTES) {
          if (name.endsWith('.html') && st.isFile() && isHtmlReport(full)) continue;
          this.files.push(relative(root, full));
        }
      }
    };
    walk(root, 0);
  }

  read(file: string): string {
    let s = this.cache.get(file);
    if (s === undefined) {
      try {
        s = readFileSync(join(this.root, file), 'utf8');
      } catch {
        s = '';
      }
      this.cache.set(file, s);
    }
    return s;
  }

  /** Files of the given languages. Server code is searched repo-wide; everything else only inside the app. */
  filesFor(langs?: Lang[], scope: 'app' | 'repo' = 'app'): string[] {
    const inApp = (f: string) => scope === 'repo' || !this.appPrefix || f.startsWith(this.appPrefix) || LANGS.server.includes(extname(f) as never);
    if (!langs) return this.files.filter(inApp);
    const exts = new Set<string>(langs.flatMap((l) => LANGS[l]));
    return this.files.filter((f) => exts.has(extname(f)) && inApp(f));
  }

  /** All matches of `re` (made global) in files of the given languages. */
  search(re: RegExp, langs?: Lang[], limit = 50, scope: 'app' | 'repo' = 'app'): Match[] {
    const out: Match[] = [];
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
    for (const file of this.filesFor(langs, scope)) {
      const text = this.read(file);
      g.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = g.exec(text))) {
        const line = text.slice(0, m.index).split('\n').length;
        out.push({ file, line, text: lineAt(text, line).trim().slice(0, 200), match: m[0] });
        if (out.length >= limit) return out;
        if (m[0].length === 0) g.lastIndex++;
      }
    }
    return out;
  }

  first(re: RegExp, langs?: Lang[], scope: 'app' | 'repo' = 'app'): Match | undefined {
    return this.search(re, langs, 1, scope)[0];
  }

  has(re: RegExp, langs?: Lang[]): boolean {
    return this.first(re, langs) !== undefined;
  }
}

function lineAt(text: string, line: number): string {
  let start = 0;
  for (let i = 1; i < line; i++) {
    const n = text.indexOf('\n', start);
    if (n < 0) return '';
    start = n + 1;
  }
  const end = text.indexOf('\n', start);
  return text.slice(start, end < 0 ? undefined : end);
}

/** The code languages an app's own logic lives in (not config). */
export const CODE: Lang[] = ['swift', 'objc', 'js', 'dart', 'kotlin', 'csharp', 'html'];
