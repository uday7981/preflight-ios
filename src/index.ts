import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { loadConfig, type Config } from './config.js';
import { readAppConfig } from './context/appconfig.js';
import { AscClient, type AscOptions } from './context/asc.js';
import { makeHttp } from './context/http.js';
import { readIpa } from './context/ipa.js';
import { detectProject, findAppRoot } from './context/project.js';
import { SourceIndex } from './context/source.js';
import { RULES } from './rules/index.js';
import type { Context, Finding, Report, Rule, RuleRun, Source } from './types.js';

export type { Report, Finding, Rule, RuleRun, Severity, Context } from './types.js';
export { RULES } from './rules/index.js';
export type { Config } from './config.js';

export const VERSION: string = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return '0.0.0';
  }
})();

export interface RunOptions {
  /** Project folder (defaults to cwd). Set `project: false` to skip source checks. */
  root?: string;
  project?: boolean;
  ipa?: string;
  /** Check App Store Connect (needs credentials in config or env). */
  asc?: boolean | Partial<AscOptions>;
  /** Fetch privacy / support / terms URLs and run probes (default true). */
  live?: boolean;
  configFile?: string;
  /** Only run these rule ids (or categories). */
  only?: string[];
  config?: Partial<Config>;
}

export async function run(opts: RunOptions = {}): Promise<Report> {
  const root = resolve(opts.root ?? process.cwd());
  const { config } = loadConfig(root, opts.configFile);
  Object.assign(config, opts.config ?? {});
  const notes: string[] = [];
  const ctx: Context = { root, config, http: makeHttp(), notes };

  if (opts.project !== false) {
    // In a monorepo the app lives in a subfolder; source search still covers the whole repo (backend included).
    const appRoot = findAppRoot(root);
    if (appRoot !== root) notes.push(`Found the app in ${appRoot.slice(root.length + 1)}/; searching the whole repo for code.`);
    ctx.project = detectProject(appRoot);
    ctx.source = new SourceIndex(root, config.sourceIgnore);
    if (appRoot !== root) ctx.source.appPrefix = appRoot.slice(root.length + 1) + '/';
    const app = readAppConfig(appRoot, ctx.project, { expoIntrospect: config.expoIntrospect, notes });
    if (appRoot !== root) {
      const rel = appRoot.slice(root.length + 1);
      if (app.plist) app.plist.origin = Object.fromEntries(Object.entries(app.plist.origin).map(([k, v]) => [k, `${rel}/${v}`]));
      if (app.entitlementsFile) app.entitlementsFile = `${rel}/${app.entitlementsFile}`;
      app.manifests = app.manifests.map((m) => ({ ...m, path: `${rel}/${m.path}` }));
    }
    ctx.app = app;
    ctx.plist = app.plist;
    if (!ctx.project.frameworks.length && !ctx.source.files.length) notes.push(`No iOS project found in ${root}.`);
  }

  if (opts.ipa) {
    try {
      ctx.ipa = readIpa(resolve(opts.ipa));
    } catch (e) {
      notes.push(`Couldn't read ${opts.ipa}: ${(e as Error).message}`);
    }
  }

  if (opts.asc) {
    const c = { ...config.asc, ...(typeof opts.asc === 'object' ? opts.asc : {}) };
    const key = c.privateKey ?? c.privateKeyPath;
    if (!c.keyId || !c.issuerId || !key) {
      notes.push('App Store Connect checks skipped: set ASC_KEY_ID, ASC_ISSUER_ID and ASC_PRIVATE_KEY_PATH (or "asc" in preflight.config.json).');
    } else {
      try {
        const bundleId = (ctx.ipa?.info.CFBundleIdentifier ?? ctx.plist?.values.CFBundleIdentifier) as string | undefined;
        const client = new AscClient({ keyId: c.keyId, issuerId: c.issuerId, privateKey: key, appId: c.appId, bundleId: c.bundleId ?? (bundleId && !bundleId.includes('$(') ? bundleId : undefined), version: c.version });
        ctx.asc = await client.snapshot(notes);
      } catch (e) {
        notes.push(`App Store Connect: ${(e as Error).message}`);
      }
    }
  }

  const live = opts.live !== false;
  const available = new Set<Source>([
    ...((ctx.source || ctx.plist ? ['project'] : []) as Source[]),
    ...((ctx.ipa ? ['ipa'] : []) as Source[]),
    ...((ctx.asc ? ['asc'] : []) as Source[]),
    ...((live ? ['live'] : []) as Source[]),
  ]);

  const selected = RULES.filter((r) => !config.ignore.includes(r.id) && (!opts.only?.length || opts.only.includes(r.id) || opts.only.includes(r.category)));
  const runs = await Promise.all(selected.map((r) => runRule(r, ctx, available)));

  const findings = runs.flatMap((r) => r.findings);
  return {
    tool: { name: 'preflight-ios', version: VERSION },
    root,
    inputs: { project: !!ctx.source, ipa: ctx.ipa?.path, asc: ctx.asc ? `${ctx.asc.app.name} ${ctx.asc.version?.versionString ?? ''}`.trim() : undefined, live, frameworks: ctx.project?.frameworks ?? [] },
    notes,
    runs,
    summary: {
      blockers: findings.filter((f) => f.severity === 'blocker').length,
      warnings: findings.filter((f) => f.severity === 'warning').length,
      info: findings.filter((f) => f.severity === 'info').length,
      passed: runs.filter((r) => r.status === 'pass').length,
      skipped: runs.filter((r) => r.status === 'skip').length,
    },
  };
}

async function runRule(rule: Rule, ctx: Context, available: Set<Source>): Promise<RuleRun> {
  const started = Date.now();
  if (!rule.sources.some((s) => available.has(s))) {
    return { rule, status: 'skip', findings: [], skipReason: `Needs ${rule.sources.join(' or ')}`, ms: 0 };
  }
  try {
    const res = await rule.check(ctx);
    if (!Array.isArray(res)) return { rule, status: 'skip', findings: [], skipReason: res.skip, ms: Date.now() - started };
    const override = ctx.config.severity[rule.id];
    const findings: Finding[] = res.map((f) => ({ rule: rule.id, title: rule.title, guideline: rule.guideline, fix: f.fix ?? rule.fix, ...f, severity: override ?? f.severity }));
    return { rule, status: findings.length ? 'fail' : 'pass', findings, ms: Date.now() - started };
  } catch (e) {
    return { rule, status: 'skip', findings: [], skipReason: `Rule crashed: ${(e as Error).message}`, ms: Date.now() - started };
  }
}
