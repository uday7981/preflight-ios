import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { SourceIndex } from '../src/context/source.js';
import { run } from '../src/index.js';
import { renderHtml } from '../src/report/formats.js';
import { RULES } from '../src/rules/index.js';
import type { Finding, Report } from '../src/types.js';

function report(findings: Finding[]): Report {
  const count = (severity: Finding['severity']) => findings.filter((f) => f.severity === severity).length;
  return {
    tool: { name: 'preflight-ios', version: '1.0.0' },
    root: '/private/local/path',
    inputs: { project: true, live: false, frameworks: ['Swift'] },
    notes: ['Live checks disabled.'],
    runs: [{ rule: RULES[0], status: findings.length ? 'fail' : 'pass', findings, ms: 1 }],
    summary: { blockers: count('blocker'), warnings: count('warning'), info: count('info'), passed: 3, skipped: 2 },
  };
}

describe('HTML report', () => {
  it('groups findings by severity with guidelines, locations and fixes', () => {
    const html = renderHtml(report([
      { rule: 'support', severity: 'info', title: 'Support page', message: 'Check the link.', location: { url: 'https://example.org/help' } },
      { rule: 'permissions', severity: 'blocker', title: 'Camera permission', message: 'Missing purpose string.',
        guideline: '5.1.1', location: { file: 'App/Info.plist', line: 12 }, fix: 'Explain why the camera is needed.' },
      { rule: 'metadata', severity: 'warning', title: 'Description', message: 'Review the description.',
        location: { asc: 'App information' }, fix: 'Update the first paragraph.' },
    ]));
    expect(html).toMatchSnapshot();
    expect(html).not.toContain('/private/local/path');
  });

  it('treats text from the project and remote checks as plain text', () => {
    const text = '<img src=x onerror=alert(1)> & "quotes"';
    const r = report([{ rule: text, severity: 'warning', title: text, message: text, guideline: text, location: { file: text }, fix: text }]);
    r.notes = [text];
    const html = renderHtml(r);
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp;');
  });

  it('shows a clean result without empty severity sections', () => {
    const html = renderHtml(report([]));
    expect(html).toContain('No findings');
    expect(html).not.toContain('<section');
  });

  it('omits the project root from notes in a shared report', () => {
    const r = report([]);
    r.notes = [`No iOS project found in ${r.root}.`];
    expect(renderHtml(r)).not.toContain(r.root);
    expect(renderHtml(r)).toContain('No iOS project found');
  });

  it('keeps archive read errors visible without disclosing external paths', async () => {
    const ipa = join(tmpdir(), 'private-archive-folder', 'missing.ipa');
    const r = await run({ ipa, live: false, asc: false, project: false });
    const html = renderHtml(r);
    expect(html).toContain('Could not read the app archive');
    expect(html).not.toContain('private-archive-folder');
  });

  it('summarizes App Store Connect errors without exposing key paths', () => {
    const r = report([]);
    r.notes = ["App Store Connect: ENOENT: no such file or directory, open '/private/keys/AuthKey_TEST.p8'"];
    const html = renderHtml(r);
    expect(html).toContain('App Store Connect');
    expect(html).not.toContain('/private/keys');
    expect(html).not.toContain('AuthKey_TEST.p8');
  });

  it('still reads ordinary HTML lazily', () => {
    const root = mkdtempSync(join(tmpdir(), 'preflight-pages-'));
    try {
      const file = join(root, 'index.html');
      writeFileSync(file, '<!doctype html><p>Original page content that should not be cached yet.</p>');
      const index = new SourceIndex(root);
      writeFileSync(file, '<p>Updated</p>');
      expect(index.read('index.html')).toContain('Updated');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('scans app HTML without reporting old findings from a saved report', async () => {
    const root = mkdtempSync(join(tmpdir(), 'preflight-html-'));
    try {
      const options = { root, live: false, asc: false, only: ['content-beta'] };
      const page = join(root, 'index.html');
      writeFileSync(page, '<p>Join our public beta!</p>');
      const first = await run(options);
      expect(first.summary.blockers).toBe(1);
      writeFileSync(join(root, 'review.html'), renderHtml(first));
      writeFileSync(page, '<p>Welcome!</p>');
      expect((await run(options)).summary.blockers).toBe(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
