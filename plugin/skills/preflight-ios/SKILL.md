---
name: preflight-ios
description: Get an iOS app ready for App Store review and approved on the first try. Use when the user wants to submit, prepare, audit or check an iOS app (Swift, React Native, Expo, Flutter, Capacitor or any other) for App Store review, fix a rejection, write App Review notes, fill in App Privacy answers, or check a privacy policy against the app.
---

# preflight-ios: App Store review readiness

You are preparing an iOS app for App Review. The goal is approval on the first submission. Work like a senior engineer who has shipped many apps: check everything that can be checked, fix what is clearly fixable, and bring the user only the decisions that are genuinely theirs.

## Ground rules

- **Read-only by default.** Never change App Store Connect, push to production, submit for review or publish anything without the user's explicit go-ahead for that specific action.
- **Evidence over assumptions.** Every finding you report needs a file and line, a URL, or an App Store Connect page. Don't guess what a reviewer will do; cite the guideline.
- **Don't invent business facts.** Refund terms, company names, data retention periods and similar come from the user or their existing documents, never from you.
- **Keep secrets out of reports and commits.** The App Store Connect `.p8` key, API tokens and demo passwords stay in env vars or files the user controls.

## 1. Run the automated checks

```bash
npx preflight-ios --verbose
```

Add what's available, each unlocks more rules:

- `--ipa path/to/App.ipa` (or `.xcarchive`): the built app. Most reliable for any framework. For Expo/EAS, download the build artifact; for Xcode, Product › Archive and export; for Flutter, `flutter build ipa`.
- `--asc` with `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY_PATH` (and `ASC_APP_ID`): the App Store Connect listing.
- `preflight.config.json` with `urls.privacy`, `urls.terms`, `urls.support` and `probes` (for example, the demo login against production).

Fix every **blocker**. Triage every **warning** with the user: fix it, or record why it's fine (and set `ignore` / `app` flags in config so the next run is clean). Use `npx preflight-ios explain <rule>` for the reasoning.

## 2. The judgement checks the CLI can't do

Work through these yourself, reading the code:

1. **Permission prompts say the real reason.** For each `NS…UsageDescription`, find where the app uses it and check the sentence matches. A string saying "used once to find your postcode" is wrong if another feature also sends location.
2. **Privacy policy matches the code.** List what the app actually collects and sends (forms, analytics and crash SDKs, location, contacts, device tokens, payments, Sign in with Apple) and who receives it. Compare with the live policy. Every SDK that receives personal data should be covered. Flag missing items; don't publish legal text without the user's approval.
3. **App Privacy answers (nutrition label).** Draft the answers from what the shipped build collects, not the source tree: if analytics keys aren't set for production, that data isn't collected. For each data type give the purpose, whether it's linked to the user, and whether it's used for tracking.
4. **Features hidden from the reviewer.** Anything behind a remote flag that will be switched on after approval must either be on during review or removed from this version. Unfinished features (for example an emergency button) ship in a later update.
5. **Payments.** Decide with the user whether each payment is for digital content (must be IAP) or physical goods and real-world services (3.1.3(e)). Say which in the review notes.
6. **Account flows.** Sign-up has in-app deletion; deletion revokes Sign in with Apple; Apple sign-up doesn't force fields Apple already provided; terms and privacy links on sign-up are tappable.
7. **Content a reviewer will see on day one.** Open the live feeds and lists the demo account sees. Off-topic, third-party or empty content looks broken. Make sure third-party content is attributed and linked to its source.
8. **Backend readiness.** The new build must work against the production API that's live during review (new request fields, migrations). Ship backend changes first.

## 3. Walk the reviewer's path

With the demo account, on a release build pointed at production (a simulator Release build works), go through the app as a reviewer would: sign in, every tab, a core action, settings, privacy policy link, delete account (on a throwaway account, never the review account). Take screenshots. Maestro (`maestro test flow.yaml`) is a good way to automate this. Anything slow, empty, broken or confusing is a likely rejection.

Check what the reviewer's actions trigger in the real world: emails to real inboxes, messages to real staff, charges. Make sure demo accounts can't reach real customers, and tell the business what to expect.

## 4. App Store Connect

- **Review notes:** how to sign in (with demo credentials; for SMS or email codes, a fixed code for review numbers), the account types (for example guest and member), how payments work and why they're allowed, what location and notifications are for, where account deletion is, and anything regional or hardware-specific.
- **Listing:** description and keywords match the shipped app, no other platforms, no "beta". Screenshots show the real app on the required device sizes.
- **Availability:** only the countries the app is actually for. Fewer regulatory questions and fewer confused reviews.
- **Version and build:** version string matches the build; the newest build is attached and processed.

Re-run `npx preflight-ios --ipa … --asc` at the end. Zero blockers, and every warning understood, means it's ready.

## 5. Hand-off

Give the user:

- **Checked and fine:** a short list.
- **Fixed:** what changed and where.
- **Needs you:** only real decisions (legal text approval, what to do with a feature, contact details for App Review), each with your recommendation.
- **The exact App Privacy answers and review notes** to paste.

Then let them press Submit.
