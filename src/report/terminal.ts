import pc from 'picocolors';

import type { Finding, Report, Severity } from '../types.js';

const ICON: Record<Severity, string> = { blocker: pc.red('✖'), warning: pc.yellow('▲'), info: pc.blue('ℹ') };
const LABEL: Record<Severity, string> = { blocker: pc.red(pc.bold('WILL BE REJECTED')), warning: pc.yellow(pc.bold('MIGHT BE REJECTED')), info: pc.blue(pc.bold('GOOD TO KNOW')) };

export function where(f: Finding): string {
  const l = f.location;
  if (!l) return '';
  if (l.file) return l.line ? `${l.file}:${l.line}` : l.file;
  if (l.url) return l.url;
  if (l.asc) return `App Store Connect › ${l.asc}`;
  return '';
}

export function renderTerminal(r: Report, opts: { verbose?: boolean } = {}): string {
  const out: string[] = [];
  const s = r.summary;
  out.push('');
  out.push(`${pc.bold('preflight-ios')} ${pc.dim(`v${r.tool.version}`)}  ${pc.dim(r.root)}`);
  const inputs = [
    r.inputs.project ? `project${r.inputs.frameworks.length ? ` (${r.inputs.frameworks.join(', ')})` : ''}` : '',
    r.inputs.ipa ? `build ${r.inputs.ipa.split('/').pop()}` : '',
    r.inputs.asc ? `App Store Connect: ${r.inputs.asc}` : '',
    r.inputs.live ? 'live URLs' : '',
  ].filter(Boolean);
  out.push(pc.dim(`Checked: ${inputs.join(' · ')}`));
  for (const n of r.notes) out.push(pc.yellow(`  note: ${n}`));
  out.push('');

  for (const sev of ['blocker', 'warning', 'info'] as Severity[]) {
    const fs = r.runs.flatMap((x) => x.findings).filter((f) => f.severity === sev);
    if (!fs.length) continue;
    out.push(`${LABEL[sev]} ${pc.dim(`(${fs.length})`)}`);
    out.push('');
    const byRule = new Map<string, Finding[]>();
    for (const f of fs) byRule.set(f.rule, [...(byRule.get(f.rule) ?? []), f]);
    for (const [, list] of byRule) {
      const f0 = list[0];
      out.push(`  ${ICON[sev]} ${pc.bold(f0.title)} ${pc.dim(`${f0.rule}${f0.guideline ? ` · ${f0.guideline}` : ''}`)}`);
      for (const f of list.slice(0, opts.verbose ? 50 : 6)) {
        out.push(`    ${f.message}`);
        const w = where(f);
        if (w) out.push(pc.dim(`      ↳ ${w}`));
      }
      if (!opts.verbose && list.length > 6) out.push(pc.dim(`    …and ${list.length - 6} more (--verbose)`));
      if (f0.fix) out.push(`    ${pc.green('Fix:')} ${f0.fix}`);
      out.push('');
    }
  }

  if (opts.verbose) {
    const skipped = r.runs.filter((x) => x.status === 'skip');
    if (skipped.length) {
      out.push(pc.dim('Skipped:'));
      for (const x of skipped) out.push(pc.dim(`  - ${x.rule.id}: ${x.skipReason}`));
      out.push('');
    }
  }

  const verdict = s.blockers
    ? pc.red(pc.bold(`✖ ${s.blockers} blocker${s.blockers === 1 ? '' : 's'}: fix before submitting.`))
    : s.warnings
      ? pc.yellow(pc.bold(`▲ No blockers. ${s.warnings} warning${s.warnings === 1 ? '' : 's'} worth a look.`))
      : pc.green(pc.bold('✔ Ready for review. Nothing found.'));
  out.push(verdict);
  out.push(pc.dim(`${s.passed} rules passed · ${s.blockers} blockers · ${s.warnings} warnings · ${s.info} info · ${s.skipped} skipped${!r.inputs.ipa || !r.inputs.asc ? pc.dim(` · add ${[!r.inputs.ipa && '--ipa', !r.inputs.asc && '--asc'].filter(Boolean).join(' and ')} for more checks`) : ''}`));
  out.push('');
  return out.join('\n');
}
