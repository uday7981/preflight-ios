import type { Report } from '../types.js';
import { where } from './terminal.js';

export function renderJson(r: Report): string {
  return JSON.stringify(
    {
      ...r,
      runs: r.runs.map((x) => ({ rule: x.rule.id, category: x.rule.category, status: x.status, skipReason: x.skipReason, findings: x.findings, ms: x.ms })),
    },
    null,
    2,
  );
}

const SEV = { blocker: '🔴 Will be rejected', warning: '🟡 Might be rejected', info: '🔵 Good to know' } as const;

export function renderMarkdown(r: Report): string {
  const s = r.summary;
  const lines: string[] = [];
  lines.push(`## preflight-ios report`);
  lines.push('');
  lines.push(s.blockers ? `**${s.blockers} blocker(s)** to fix before submitting.` : s.warnings ? `No blockers. ${s.warnings} warning(s) worth a look.` : '✅ Ready for review.');
  lines.push('');
  lines.push(`| Blockers | Warnings | Info | Passed | Skipped |`);
  lines.push(`|---|---|---|---|---|`);
  lines.push(`| ${s.blockers} | ${s.warnings} | ${s.info} | ${s.passed} | ${s.skipped} |`);
  lines.push('');
  for (const sev of ['blocker', 'warning', 'info'] as const) {
    const fs = r.runs.flatMap((x) => x.findings).filter((f) => f.severity === sev);
    if (!fs.length) continue;
    lines.push(`### ${SEV[sev]}`);
    lines.push('');
    for (const f of fs) {
      const w = where(f);
      lines.push(`- **${f.title}** (\`${f.rule}\`${f.guideline ? `, ${f.guideline}` : ''}): ${f.message}${w ? ` \`${w}\`` : ''}`);
    }
    lines.push('');
  }
  if (r.notes.length) {
    lines.push('<details><summary>Notes</summary>');
    lines.push('');
    for (const n of r.notes) lines.push(`- ${n}`);
    lines.push('</details>');
  }
  return lines.join('\n');
}

/** SARIF 2.1.0, so findings show up in GitHub code scanning and PR annotations. */
export function renderSarif(r: Report): string {
  const level = { blocker: 'error', warning: 'warning', info: 'note' } as const;
  const rules = r.runs.map((x) => ({
    id: x.rule.id,
    name: x.rule.id.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase()),
    shortDescription: { text: x.rule.title },
    fullDescription: { text: x.rule.why },
    help: { text: x.rule.fix, markdown: `**Why:** ${x.rule.why}\n\n**Fix:** ${x.rule.fix}` },
    helpUri: `https://github.com/uday7981/preflight-ios/blob/main/docs/rules.md#${x.rule.id}`,
    properties: { category: x.rule.category, guideline: x.rule.guideline, tags: ['app-store', x.rule.category] },
    defaultConfiguration: { level: level[x.rule.severity] },
  }));
  const results = r.runs.flatMap((x) =>
    x.findings.map((f) => ({
      ruleId: f.rule,
      level: level[f.severity],
      message: { text: `${f.message}${f.location?.asc ? ` (App Store Connect › ${f.location.asc})` : ''}${f.location?.url ? ` (${f.location.url})` : ''}` },
      locations: f.location?.file && !f.location.file.includes('(compiled)')
        ? [{ physicalLocation: { artifactLocation: { uri: f.location.file }, region: f.location.line ? { startLine: f.location.line } : undefined } }]
        : [{ physicalLocation: { artifactLocation: { uri: 'Info.plist' } } }],
    })),
  );
  return JSON.stringify(
    {
      $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
      version: '2.1.0',
      runs: [{ tool: { driver: { name: 'preflight-ios', version: r.tool.version, informationUri: 'https://github.com/uday7981/preflight-ios', rules } }, results }],
    },
    null,
    2,
  );
}
