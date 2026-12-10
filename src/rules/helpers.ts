import type { Context, Location, Rule, RuleResult } from '../types.js';
import type { Lang, Match } from '../context/source.js';
import { CODE } from '../context/source.js';
import type { PlistValue } from '../util/plist.js';

export const defineRule = (r: Rule): Rule => r;

export const skip = (reason: string): RuleResult => ({ skip: reason });

/** Info.plist value: the built app wins over the project, since that's what Apple sees. */
export function plist(ctx: Context, key: string): unknown {
  if (ctx.ipa) return ctx.ipa.info[key];
  return ctx.plist?.values[key];
}

export function hasPlist(ctx: Context): boolean {
  return !!ctx.ipa || !!ctx.plist;
}

export function plistLoc(ctx: Context, key: string): Location {
  if (ctx.ipa) return { file: `${ctx.ipa.appName}/Info.plist` };
  const f = ctx.plist?.origin[key];
  if (f) return { file: f };
  const any = Object.values(ctx.plist?.origin ?? {})[0];
  return any ? { file: any } : {};
}

export function entitlements(ctx: Context): Record<string, PlistValue> {
  if (ctx.ipa && Object.keys(ctx.ipa.entitlements).length) return ctx.ipa.entitlements;
  return ctx.app?.entitlements ?? {};
}

export function manifests(ctx: Context) {
  return ctx.ipa?.manifests ?? ctx.app?.manifests ?? [];
}

/** Per-language patterns for one capability. "binary" is searched in the built app's strings. */
export type Patterns = Partial<Record<Lang | 'binary', RegExp>>;

/** First place a capability shows up: app source by language, then the compiled app. */
export function find(ctx: Context, p: Patterns): Match | { file: string; line?: undefined; text: string; match: string } | undefined {
  if (ctx.source) {
    for (const [lang, re] of Object.entries(p)) {
      if (lang === 'binary' || !re) continue;
      const m = ctx.source.first(re, [lang as Lang]);
      if (m) return m;
    }
  }
  if (ctx.ipa && p.binary) {
    const m = p.binary.exec(ctx.ipa.strings);
    if (m) return { file: `${ctx.ipa.appName} (compiled)`, text: m[0], match: m[0] };
  }
  return undefined;
}

export function findAll(ctx: Context, p: Patterns, limit = 20): Match[] {
  if (!ctx.source) return [];
  const out: Match[] = [];
  for (const [lang, re] of Object.entries(p)) {
    if (lang === 'binary' || !re) continue;
    out.push(...ctx.source.search(re, [lang as Lang], limit - out.length));
    if (out.length >= limit) break;
  }
  return out;
}

/** The same pattern across all code languages. */
export const anyCode = (re: RegExp): Patterns => Object.fromEntries(CODE.map((l) => [l, re])) as Patterns;

export const loc = (m: { file: string; line?: number } | undefined): Location | undefined => (m ? { file: m.file, line: m.line } : undefined);

export function dependency(ctx: Context, names: { npm?: (string | RegExp)[]; pub?: string[]; pods?: (string | RegExp)[]; frameworks?: RegExp }): string | undefined {
  const p = ctx.project;
  if (p) {
    const hit = (list: string[], pats?: (string | RegExp)[]) =>
      pats?.flatMap((pat) => list.filter((n) => (typeof pat === 'string' ? n === pat : pat.test(n))))[0];
    const d = hit(Object.keys(p.npm), names.npm) ?? hit(p.pub, names.pub) ?? hit(p.pods, names.pods);
    if (d) return d;
  }
  if (ctx.ipa && names.frameworks) return ctx.ipa.frameworks.find((f) => names.frameworks!.test(f));
  return undefined;
}

/** All strings a user could read: UI source strings, compiled strings, localised string files. */
export function uiText(ctx: Context): { text: string; file: string }[] {
  const out: { text: string; file: string }[] = [];
  if (ctx.source) {
    for (const f of ctx.source.filesFor(['strings'])) out.push({ text: ctx.source.read(f), file: f });
    for (const f of ctx.source.filesFor(['swift', 'objc', 'js', 'dart', 'kotlin', 'csharp', 'html'])) {
      const t = ctx.source.read(f);
      // Only quoted literals and JSX text, so identifiers and comments don't count.
      const lits = [...t.matchAll(/"([^"\n]{3,})"|'([^'\n]{3,})'|`([^`]{3,})`|>([^<>{}\n]{3,})</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]);
      if (lits.length) out.push({ text: lits.join('\n'), file: f });
    }
  }
  if (ctx.ipa) out.push({ text: ctx.ipa.strings, file: `${ctx.ipa.appName} (compiled)` });
  return out;
}

export function lineOf(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

export const ascLoc = (where: string): Location => ({ asc: where });

export const truncate = (s: string, n = 80) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
