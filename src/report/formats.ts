import type { Finding, Report } from '../types.js';
import { escapeHtml, HTML_REPORT_HEADER } from '../util/html.js';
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

function htmlFinding(f: Finding): string {
  const location = where(f);
  return `<article>
<h3>${escapeHtml(f.title)}</h3>
<div class="meta"><code>${escapeHtml(f.rule)}</code>${f.guideline ? ` · Guideline ${escapeHtml(f.guideline)}` : ''}</div>
<p>${escapeHtml(f.message)}</p>
${location ? `<p><strong>Location</strong> <code>${escapeHtml(location)}</code></p>` : ''}
${f.fix ? `<p><strong>Fix</strong> ${escapeHtml(f.fix)}</p>` : ''}
</article>`;
}

export function renderHtml(r: Report): string {
  const s = r.summary;
  const notes = r.notes.map((note) => {
    // Raw errors can include local paths to app archives or App Store Connect keys.
    if (note.startsWith("Couldn't read ")) return 'Could not read the app archive. See the terminal report for details.';
    if (note.startsWith('App Store Connect:')) return 'Some App Store Connect checks failed. See the terminal report for details.';
    return escapeHtml(r.root.length > 1 ? note.replaceAll(r.root, '[project]') : note);
  });
  const findings = r.runs.flatMap((x) => x.findings);
  const sections: string[] = [];
  for (const sev of ['blocker', 'warning', 'info'] as const) {
    const group = findings.filter((f) => f.severity === sev);
    if (!group.length) continue;
    sections.push(`<section class="${sev}">
<h2>${SEV[sev]} (${group.length})</h2>
${group.map(htmlFinding).join('\n')}
</section>`);
  }
  return `${HTML_REPORT_HEADER}
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>preflight-ios report</title>
<style>
body { margin: auto; max-width: 52rem; padding: 2rem 1rem; font: 1rem/1.5 system-ui, sans-serif; color: #17243b; background: #f5f7fb; overflow-wrap: anywhere }
h1, h2, h3, p { margin: 0 }
h1 { font-size: 2rem; letter-spacing: -.03em }
h2 { font-size: 1.15rem; margin-top: 2rem; break-after: avoid }
h3 { font-size: 1.1rem }
ul { padding-left: 1.25rem }
dl { display: flex; flex-wrap: wrap; gap: 1rem 2rem; padding: 1rem 0; border-block: 1px solid #ccd4df }
dt, .meta { font-size: .9rem; color: #475569 }
dd { font-size: 1.5rem; font-weight: 700; margin: 0 }
.blocker { --accent: #b32138 }
.warning { --accent: #9c5b07 }
.info { --accent: #225ea8 }
article { background: white; margin-top: .75rem; border-left: .25rem solid var(--accent); padding: 1rem 1.25rem; break-inside: avoid }
p { margin-top: .6rem }
strong { margin-right: .4rem }
@media (max-width: 32rem) { dl { justify-content: space-between; column-gap: .5rem } }
@media print { body { background: white; padding: 0; font-size: 10pt } }
</style>
</head>
<body>
<main>
<h1>preflight-ios report</h1>
<dl>
<div><dt>Blockers</dt><dd>${s.blockers}</dd></div>
<div><dt>Warnings</dt><dd>${s.warnings}</dd></div>
<div><dt>Info</dt><dd>${s.info}</dd></div>
<div><dt>Passed</dt><dd>${s.passed}</dd></div>
<div><dt>Skipped</dt><dd>${s.skipped}</dd></div>
</dl>
${notes.length ? `<ul>${notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : ''}
${sections.length ? sections.join('\n') : '<p>No findings.</p>'}
</main>
</body>
</html>`;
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
