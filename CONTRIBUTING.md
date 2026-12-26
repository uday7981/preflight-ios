# Contributing

Thanks for helping more apps get through review the first time.

## The most valuable contributions

1. **Rejections preflight-ios missed.** [Report one](https://github.com/uday7981/preflight-ios/issues/new?template=rejection.yml): the guideline, what Apple said and how you fixed it.
2. **False positives.** A rule that flags an approved app costs everyone trust. [Report it](https://github.com/uday7981/preflight-ios/issues/new?template=false_positive.yml).
3. **New rules and framework patterns.** Most rules are a few regexes per framework.

## Setup

```bash
git clone https://github.com/uday7981/preflight-ios && cd preflight-ios
npm install
npm test           # vitest
npm run build      # dist/
node dist/cli.js tests/fixtures/swift-bad --no-live
```

## How it fits together

```
src/
  context/    reads inputs: project.ts (framework detection), source.ts (code search),
              appconfig.ts (Info.plist, entitlements, privacy manifests from source),
              ipa.ts (built app), asc.ts (App Store Connect), http.ts (live URLs)
  rules/      one file per area; each rule is a plain object
  report/     terminal, JSON, Markdown, HTML, SARIF
  index.ts    run(): loads the context, runs every rule, builds the report
  cli.ts      the command line
```

## Writing a rule

```ts
export const myRule = defineRule({
  id: 'my-rule',                       // kebab-case, stable forever
  title: 'What is wrong, in one line',
  category: 'privacy',
  severity: 'blocker',                 // blocker = Apple rejects; warning = often rejected or needs judgement; info
  guideline: '5.1.1(ii)',              // App Review Guideline or ITMS code
  why: 'Why Apple cares, in plain words a new developer understands.',
  fix: 'Exactly what to do, with framework-specific hints where they differ.',
  sources: ['project', 'ipa'],         // which inputs it can use; it runs if any is available
  check(ctx) {
    const m = find(ctx, { swift: /…/, js: /…/, dart: /…/, binary: /…/ });
    if (!m) return [];                 // pass
    return [{ severity: 'blocker', message: '…', location: loc(m) }];
  },
});
```

Then add it to the list at the bottom of its file, add a fixture under `tests/fixtures` and a test, and run `npm run docs`.

**Guidelines for good rules**

- Cite the guideline. If you can't, it probably isn't a rule.
- Prefer fewer, more precise findings. Check a known-approved app doesn't trip it.
- Cover every framework you can: Swift, Objective-C, JS/TS (React Native, Expo, Capacitor), Dart, and the compiled binary (`binary`) so `.ipa` checks work for everything.
- Write messages and fixes in plain English. No em dashes.
- Return `skip('reason')` when the rule can't decide, rather than guessing.

## Releasing

Maintainers: bump `version` in `package.json` and `CHANGELOG.md`, tag `vX.Y.Z`, publish a GitHub release; the workflow publishes to npm. Move the `v0` tag for the Action.
