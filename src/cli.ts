#!/usr/bin/env node
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import pc from 'picocolors';

import { CONFIG_FILES, loadConfig, SAMPLE_CONFIG } from './config.js';
import { run, VERSION } from './index.js';
import { renderHtml, renderJson, renderMarkdown, renderSarif } from './report/formats.js';
import { renderTerminal } from './report/terminal.js';
import { RULES, ruleById } from './rules/index.js';

const HELP = `
${pc.bold('preflight-ios')} ${pc.dim(`v${VERSION}`)}
Catch App Store rejections before Apple does.

${pc.bold('Usage')}
  npx preflight-ios [path]               Check the project in [path] (default: current folder)
  npx preflight-ios --ipa App.ipa        Also check the built app (.ipa, .xcarchive or .app)
  npx preflight-ios --asc                Also check the App Store Connect listing (needs an API key)
  npx preflight-ios rules                List every rule
  npx preflight-ios explain <rule>       Why a rule exists and how to fix it
  npx preflight-ios init                 Create preflight.config.json

${pc.bold('Options')}
  --ipa <file>           Built app to inspect. Works for any framework.
  --asc                  Check App Store Connect. Credentials from ASC_KEY_ID, ASC_ISSUER_ID,
                         ASC_PRIVATE_KEY_PATH (or ASC_PRIVATE_KEY), ASC_APP_ID, or the config file.
  --app-version <v>      Which App Store version to check (default: the one being prepared)
  --no-live              Don't fetch privacy / support URLs or run probes
  --no-project           Don't read source code (only --ipa / --asc)
  --only <ids>           Comma-separated rule ids or categories
  --format <f>           terminal (default), json, markdown, html, sarif
  --output <file>        Write the report to a file
  --fail-on <level>      Exit 1 on: blocker (default), warning, never
  --config <file>        Config file (default: preflight.config.json)
  --verbose              Show every finding and skipped rule
  -v, --version          Print the version
  -h, --help             This help

${pc.bold('Examples')}
  npx preflight-ios ./ios-app --ipa build/MyApp.ipa --asc
  npx preflight-ios --format sarif --output preflight.sarif   ${pc.dim('# GitHub code scanning')}
  npx preflight-ios --format html --output preflight.html     ${pc.dim('# Standalone report')}
  npx preflight-ios --only payments,privacy
`;

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      ipa: { type: 'string' },
      asc: { type: 'boolean' },
      'app-version': { type: 'string' },
      'no-live': { type: 'boolean' },
      'no-project': { type: 'boolean' },
      only: { type: 'string' },
      format: { type: 'string', default: 'terminal' },
      output: { type: 'string', short: 'o' },
      'fail-on': { type: 'string', default: 'blocker' },
      config: { type: 'string' },
      verbose: { type: 'boolean' },
      version: { type: 'boolean', short: 'v' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help) return print(HELP), 0;
  if (values.version) return print(VERSION), 0;

  const [cmd, arg] = positionals;
  if (cmd === 'rules') return listRules(), 0;
  if (cmd === 'explain') return explain(arg);
  if (cmd === 'init') return init(resolve(arg ?? '.'));

  const root = resolve(cmd ?? '.');
  if (!existsSync(root)) return print(pc.red(`No such folder: ${root}`)), 2;
  const { config } = loadConfig(root, values.config);
  const ascWanted = values.asc ?? !!(config.asc?.keyId && config.asc?.issuerId && (config.asc.privateKey || config.asc.privateKeyPath));

  const report = await run({
    root,
    project: !values['no-project'],
    ipa: values.ipa,
    asc: ascWanted ? { version: values['app-version'] } : false,
    live: !values['no-live'],
    configFile: values.config,
    only: values.only?.split(',').map((s) => s.trim()).filter(Boolean),
  });

  const fmt = values.format;
  const text = fmt === 'json' ? renderJson(report)
    : fmt === 'markdown' || fmt === 'md' ? renderMarkdown(report)
    : fmt === 'html' ? renderHtml(report)
    : fmt === 'sarif' ? renderSarif(report)
    : renderTerminal(report, { verbose: values.verbose });
  if (values.output) {
    writeFileSync(values.output, text);
    if (fmt !== 'terminal') print(renderTerminal(report, { verbose: values.verbose }));
    print(pc.dim(`Report written to ${values.output}`));
  } else print(text);

  const failOn = values['fail-on'];
  if (failOn === 'never') return 0;
  if (failOn === 'warning') return report.summary.blockers + report.summary.warnings ? 1 : 0;
  return report.summary.blockers ? 1 : 0;
}

function print(s: string) {
  process.stdout.write(s + '\n');
}

function listRules() {
  const byCat = new Map<string, typeof RULES>();
  for (const r of RULES) byCat.set(r.category, [...(byCat.get(r.category) ?? []), r]);
  print('');
  for (const [cat, rules] of byCat) {
    print(pc.bold(cat));
    for (const r of rules) {
      const sev = r.severity === 'blocker' ? pc.red('blocker') : r.severity === 'warning' ? pc.yellow('warning') : pc.blue('info   ');
      print(`  ${sev}  ${r.id.padEnd(36)} ${r.title} ${pc.dim(`[${r.sources.join('/')}]${r.guideline ? ` ${r.guideline}` : ''}`)}`);
    }
    print('');
  }
  print(pc.dim(`${RULES.length} rules. Details: npx preflight-ios explain <rule>`));
}

function explain(id?: string): number {
  const r = id && ruleById(id);
  if (!r) {
    print(pc.red(id ? `No rule "${id}". Run \`npx preflight-ios rules\`.` : 'Usage: npx preflight-ios explain <rule>'));
    return 2;
  }
  print('');
  print(`${pc.bold(r.title)}  ${pc.dim(r.id)}`);
  print(pc.dim(`${r.category} · ${r.severity}${r.guideline ? ` · App Review Guideline ${r.guideline}` : ''} · checks ${r.sources.join(', ')}`));
  print('');
  print(`${pc.bold('Why')}  ${r.why}`);
  print('');
  print(`${pc.bold('Fix')}  ${r.fix}`);
  print('');
  return 0;
}

function init(root: string): number {
  const existing = CONFIG_FILES.map((f) => join(root, f)).find((f) => existsSync(f));
  if (existing) return print(pc.yellow(`Already have ${existing}`)), 1;
  const file = join(root, 'preflight.config.json');
  writeFileSync(file, JSON.stringify(SAMPLE_CONFIG, null, 2) + '\n');
  print(`${pc.green('Created')} ${file}`);
  print(pc.dim('Keep the App Store Connect key out of git: prefer ASC_KEY_ID / ASC_ISSUER_ID / ASC_PRIVATE_KEY_PATH env vars.'));
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => {
    // Let stdout drain when a large report is piped to another process.
    process.exitCode = code;
  },
  (e) => {
    print(pc.red(`preflight-ios: ${(e as Error).message}`));
    process.exitCode = 2;
  },
);
