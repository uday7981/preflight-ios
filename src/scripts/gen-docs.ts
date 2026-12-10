/** Writes docs/rules.md from the rule definitions, so the docs never drift from the code. */
import { writeFileSync } from 'node:fs';

import { RULES } from '../rules/index.js';

const CATEGORY: Record<string, string> = {
  build: 'Build and binary',
  permissions: 'Permissions',
  privacy: 'Privacy',
  accounts: 'Accounts and sign-in',
  payments: 'Payments and in-app purchases',
  content: 'Content',
  safety: 'Safety',
  design: 'Design',
  metadata: 'App Store listing',
  legal: 'Legal',
};
const SOURCE: Record<string, string> = { project: 'source', ipa: '.ipa', asc: 'App Store Connect', live: 'live URLs' };
const SEV: Record<string, string> = { blocker: '🔴 blocker', warning: '🟡 warning', info: '🔵 info' };

const lines: string[] = [
  '# Rules',
  '',
  `preflight-ios has ${RULES.length} rules. Each one comes from an App Review Guideline or an App Store Connect upload error.`,
  '',
  '- 🔴 **blocker**: Apple rejects the app or refuses the upload.',
  '- 🟡 **warning**: Often rejected, or needs a human to judge.',
  '- 🔵 **info**: Worth knowing before you submit.',
  '',
  'Run `npx preflight-ios explain <rule>` for the same text in your terminal. Turn a rule off with `"ignore": ["rule-id"]` in `preflight.config.json`.',
  '',
];

const cats = [...new Set(RULES.map((r) => r.category))];
lines.push('| Rule | Severity | Checks | Guideline |', '|---|---|---|---|');
for (const r of RULES) lines.push(`| [${r.id}](#${r.id}) | ${SEV[r.severity]} | ${r.sources.map((s) => SOURCE[s]).join(', ')} | ${r.guideline ?? ''} |`);
lines.push('');

for (const c of cats) {
  lines.push(`## ${CATEGORY[c] ?? c}`, '');
  for (const r of RULES.filter((x) => x.category === c)) {
    lines.push(`### ${r.id}`, '');
    lines.push(`**${r.title}**  `);
    lines.push(`${SEV[r.severity]} · checks ${r.sources.map((s) => SOURCE[s]).join(', ')}${r.guideline ? ` · Guideline ${r.guideline}` : ''}`, '');
    lines.push(`**Why:** ${r.why}`, '');
    lines.push(`**Fix:** ${r.fix}`, '');
  }
}

writeFileSync(new URL('../../docs/rules.md', import.meta.url), lines.join('\n'));
console.log(`docs/rules.md: ${RULES.length} rules`);
