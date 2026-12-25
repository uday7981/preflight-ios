<div align="center">

# preflight-ios ✈️

**Catch App Store rejections before Apple does.**

One command checks your iOS app the way an App Reviewer would: your code, your built `.ipa`, your App Store Connect listing and your live privacy pages. Then it tells you exactly what to fix.

[![npm](https://img.shields.io/npm/v/preflight-ios.svg)](https://www.npmjs.com/package/preflight-ios)
[![CI](https://github.com/uday7981/preflight-ios/actions/workflows/ci.yml/badge.svg)](https://github.com/uday7981/preflight-ios/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Swift · SwiftUI · Objective-C · React Native · Expo · Flutter · Capacitor · Ionic · Cordova · .NET MAUI · Kotlin Multiplatform · Unity

```bash
npx preflight-ios
```

</div>

---

## Why

A rejection costs you days: you wait for review, read a vague message, fix one thing, wait again. Most rejections come from the same few dozen mistakes, and almost all of them can be checked by a machine:

- a permission prompt that says *"This app needs access to your camera"*
- Google login without Sign in with Apple
- sign-up without a way to delete the account
- a subscription paywall with no Terms of Use link or Restore button
- a privacy policy URL that 404s or still says "placeholder"
- an SDK without its privacy manifest
- a build number you already uploaded, or a version that doesn't match App Store Connect

preflight-ios was built from a real launch: an app audited with these exact checks was **approved on its first review, four hours after submission.**

## What it looks like

```
$ npx preflight-ios --ipa build/MyApp.ipa --asc

preflight-ios v0.1.0  ~/code/my-app
Checked: project (native) · build MyApp.ipa · App Store Connect: My App 1.0 · live URLs

WILL BE REJECTED (3)

  ✖ Privacy-sensitive API used without a purpose string   permission-missing · 5.1.1(ii) / ITMS-90683
    The app uses location (`CLLocationManager`) but Info.plist has no NSLocationWhenInUseUsageDescription.
      ↳ ios/MyApp/MapView.swift:7
    Fix: Add NSLocationWhenInUseUsageDescription to Info.plist with a sentence explaining why the app needs location.

  ✖ Third-party login without Sign in with Apple (or an equivalent)   sign-in-with-apple · 4.8
    Third-party login (GoogleSignIn) without Sign in with Apple.
    Fix: Add Sign in with Apple next to the other login buttons, with the same prominence.

  ✖ Subscription paywall is missing required information   iap-subscription-disclosures · 3.1.2
    The app sells subscriptions, but the paywall code is missing: Terms of Use (EULA) link; Privacy Policy link.
      ↳ ios/MyApp/Paywall.swift:23

MIGHT BE REJECTED (1)

  ▲ Purpose string is vague or a placeholder   permission-vague · 5.1.1(ii)
    NSCameraUsageDescription "This app needs access to your camera" only says the app wants access, not why.

✖ 3 blockers: fix before submitting.
48 rules passed · 3 blockers · 1 warnings · 0 info · 3 skipped
```

## Quick start

```bash
# In your app's folder (or a monorepo root; it finds the app)
npx preflight-ios

# Also inspect the built app: works the same for every framework
npx preflight-ios --ipa path/to/MyApp.ipa

# Also check your App Store Connect listing (see below for the API key)
npx preflight-ios --ipa MyApp.ipa --asc
```

No install, no account, nothing leaves your machine except requests to Apple's API (with your key) and to your own URLs.

## What it checks

**55 rules** across four sources. Every rule links back to an [App Review Guideline](https://developer.apple.com/app-store/review/guidelines/) or an App Store Connect error code. Full list: **[docs/rules.md](docs/rules.md)**.

| Area | Examples |
|---|---|
| 🔐 **Permissions** | Every API that needs a purpose string (camera, photos, location, contacts, mic, Bluetooth, Face ID, Health, tracking, NFC, local network…) found in Swift, Obj-C, JS/TS, Dart and compiled binaries. Vague or `$(PRODUCT_NAME)` default strings. "Always" location and background modes nothing uses. |
| 🛡 **Privacy** | Privacy manifest present. Required-reason APIs declared (ITMS-91053). Apple's "commonly used SDKs" ship their own manifest (ITMS-91061). Ads/attribution SDKs have App Tracking Transparency. ATS not switched off. Privacy policy reachable in the app. |
| 👤 **Accounts** | Sign-up means in-app account deletion (5.1.1(v)). Google/Facebook login means Sign in with Apple (4.8), with its entitlement, and the Apple token revoked on deletion. Demo account for the reviewer. |
| 💳 **Payments & IAP** | Digital goods sold through Stripe/PayPal/checkout links instead of IAP (3.1.1), with physical goods and services allowed (3.1.3(e)). Restore Purchases. Subscription paywall disclosures and Terms links in app and listing (3.1.2). Products missing metadata or not added to the version. Product IDs that don't exist. Apple Pay merchant entitlement. Loot box odds. |
| 📦 **Build** | Launch screen, icon alpha, iPad orientations, development-signed builds, expired profiles, version and build number clashes with App Store Connect, missing build, export compliance. |
| 📝 **Content** | Lorem ipsum, "coming soon", "beta"/TestFlight wording, Android/Google Play mentions, localhost and tunnel URLs in release builds, user-generated content without report/block (1.2), web wrappers (4.2), emergency features without "call 911/999", remote feature flags (2.3.1). |
| 🏪 **App Store listing** | Description, keywords, support URL, What's New, length limits, screenshots per device (including iPad), name/subtitle rules and Apple trademarks, privacy URL, category, age rating, copyright, content rights, price, availability, review contact and notes, Kids Category SDKs. |
| 🌐 **Live** | Privacy policy, terms and support pages load, aren't placeholders, and cover what Apple expects. Your own probes, like "the demo login works on production". |

### In-app purchases and subscriptions

IAP is where the most expensive rejections happen, so preflight-ios goes deep:

- **Is this allowed outside IAP?** Selling features, content, coins or ad removal must use Apple's in-app purchase. Physical goods, real-world services and person-to-person services may use Stripe, Apple Pay and others. preflight-ios looks at which payment SDKs and checkout links you use and the words your UI uses ("Go Premium", "remove ads") to tell them apart, and asks you to confirm in config when it can't.
- **Paywall rules (3.1.2):** price from StoreKit, billing period, auto-renewal wording, and tappable Terms of Use and Privacy Policy links.
- **The store side:** with `--asc` it lists every product and subscription and flags any that are missing metadata (usually the review screenshot), rejected, or ready but not added to the version, plus a description without a Terms of Use link.
- **Works with** StoreKit 1 and 2, RevenueCat, react-native-iap, expo-iap, Adapty, Qonversion, `in_app_purchase`, `purchases_flutter`, Capacitor and Cordova purchase plugins, Unity IAP.

## Framework support

| | Source checks | `.ipa` checks |
|---|---|---|
| Swift / SwiftUI / Objective-C | ✅ Info.plist, `INFOPLIST_KEY_*` build settings, entitlements, privacy manifests, code | ✅ |
| React Native | ✅ `ios/` + JS/TS | ✅ including the JS bundle |
| Expo (managed / CNG) | ✅ resolves the real config with `expo config --type introspect`, including plugin-added keys | ✅ |
| Flutter | ✅ `ios/Runner` + Dart + pubspec plugins | ✅ including compiled Dart |
| Capacitor / Ionic / Cordova | ✅ native project + web code | ✅ |
| .NET MAUI, Kotlin Multiplatform, Unity | Partial (Info.plist, entitlements, C# / Kotlin) | ✅ |

The `.ipa` check is the great equaliser: whatever you build with, the final app has the same Info.plist, entitlements, frameworks and privacy manifests, and that's what Apple looks at.

## App Store Connect

Create an API key in App Store Connect › Users and Access › Integrations › **App Store Connect API** (role: App Manager is enough; Developer works for read-only checks). Then:

```bash
export ASC_KEY_ID=ABC123DEFG
export ASC_ISSUER_ID=00000000-0000-0000-0000-000000000000
export ASC_PRIVATE_KEY_PATH=~/keys/AuthKey_ABC123DEFG.p8   # or ASC_PRIVATE_KEY with the contents
export ASC_APP_ID=1234567890                               # optional: found from the bundle id otherwise

npx preflight-ios --asc
```

preflight-ios only **reads** from App Store Connect. It never changes your listing.

## Use it in CI

**GitHub Action** (findings appear as annotations on your pull request via code scanning):

```yaml
- uses: uday7981/preflight-ios@v0
  with:
    path: .
    ipa: build/MyApp.ipa          # optional
    fail-on: blocker              # blocker | warning | never
```

**Any CI:**

```bash
npx preflight-ios --format sarif --output preflight.sarif   # GitHub code scanning
npx preflight-ios --format json  --output preflight.json    # your own tooling
npx preflight-ios --format markdown >> $GITHUB_STEP_SUMMARY # job summary
npx preflight-ios --format html --output preflight.html     # standalone report to share offline
```

The exit code is `1` when there are blockers (or warnings, with `--fail-on warning`).

## Configuration

`npx preflight-ios init` creates `preflight.config.json`:

```jsonc
{
  "ignore": ["remote-feature-flags"],                  // rules to skip
  "severity": { "content-other-platforms": "info" },   // change a rule's severity
  "urls": { "privacy": "https://example.com/privacy", "terms": "https://example.com/terms", "support": "https://example.com/help" },
  "app": {
    "physicalGoodsOrServices": true,  // payments are for real-world goods/services (3.1.3(e))
    "readerApp": false,               // 3.1.3(a) reader app with the external link entitlement
    "companyAccountsOnly": false      // login only via your own / enterprise accounts (4.8 exemption)
  },
  "probes": [
    { "name": "Demo login works", "method": "POST", "url": "https://api.example.com/login",
      "body": { "email": "review@example.com", "password": "…" }, "expectStatus": 200 }
  ]
}
```

## Use it with Claude Code

Some checks need judgement: does the privacy policy match what the code collects? What should the App Privacy answers be? What should the review notes say? The **preflight-ios plugin** for [Claude Code](https://claude.com/claude-code) runs the CLI and then does those parts with you, the way they were done for the app that inspired this tool:

```
/plugin marketplace add uday7981/preflight-ios
/plugin install preflight-ios@preflight-ios
```

Then ask: *"Get this app ready for App Store review."* See [plugin/skills/preflight-ios/SKILL.md](plugin/skills/preflight-ios/SKILL.md).

## Programmatic API

```ts
import { run } from 'preflight-ios';

const report = await run({ root: './my-app', ipa: './build/MyApp.ipa', asc: true });
if (report.summary.blockers) process.exit(1);
```

## Commands

```
npx preflight-ios [path]           check a project (default: current folder)
npx preflight-ios rules            list every rule
npx preflight-ios explain <rule>   why a rule exists and how to fix it
npx preflight-ios init             create preflight.config.json

  --ipa <file>       .ipa, .xcarchive or .app to inspect
  --asc              check App Store Connect
  --app-version <v>  which App Store version (default: the one being prepared)
  --no-live          don't fetch URLs or run probes
  --no-project       skip source checks
  --only <ids>       rule ids or categories, comma-separated
  --format <f>       terminal | json | markdown | html | sarif
  --output <file>    write the report to a file
  --fail-on <level>  blocker (default) | warning | never
  --verbose          every finding and every skipped rule
```

## FAQ

**Does passing mean my app will be approved?** No tool can promise that: reviewers apply judgement, and some guidelines (design quality, business model, spam) aren't machine-checkable. preflight-ios catches the checkable causes so the reviewer only sees the app itself. Write good review notes for the rest.

**False positive?** Turn it off with `"ignore"`, and please [open an issue](https://github.com/uday7981/preflight-ios/issues/new?template=false_positive.yml) so the rule gets smarter.

**Got rejected for something preflight-ios missed?** That's the most valuable thing you can share: [report the rejection](https://github.com/uday7981/preflight-ios/issues/new?template=rejection.yml) (redact anything private) and it becomes a rule.

**Is my code uploaded anywhere?** No. Everything runs locally. Network requests go only to Apple's API (with `--asc`) and to URLs from your config or listing.

## Contributing

New rules are the best contribution. Each rule is a small, self-contained object with a `why`, a `fix` and a `check()`: see [CONTRIBUTING.md](CONTRIBUTING.md). Run `npm test` and add a fixture that the rule catches.

## License

[MIT](LICENSE) © Uday Kiran Talagana

*Not affiliated with Apple. App Store, iOS, Xcode and TestFlight are trademarks of Apple Inc.*
