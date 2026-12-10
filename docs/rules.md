# Rules

preflight-ios has 55 rules. Each one comes from an App Review Guideline or an App Store Connect upload error.

- 🔴 **blocker**: Apple rejects the app or refuses the upload.
- 🟡 **warning**: Often rejected, or needs a human to judge.
- 🔵 **info**: Worth knowing before you submit.

Run `npx preflight-ios explain <rule>` for the same text in your terminal. Turn a rule off with `"ignore": ["rule-id"]` in `preflight.config.json`.

| Rule | Severity | Checks | Guideline |
|---|---|---|---|
| [launch-screen](#launch-screen) | 🔴 blocker | source, .ipa | ITMS-90096 / 4.0 |
| [app-icon-alpha](#app-icon-alpha) | 🔴 blocker | source | ITMS-90717 |
| [ipad-multitasking-orientations](#ipad-multitasking-orientations) | 🔴 blocker | source, .ipa | ITMS-90474 |
| [export-compliance](#export-compliance) | 🔵 info | source, .ipa | Export compliance |
| [build-distribution-signing](#build-distribution-signing) | 🔴 blocker | .ipa | ITMS-90161 |
| [version-matches-store](#version-matches-store) | 🔴 blocker | App Store Connect | ITMS-90062 |
| [build-number-unique](#build-number-unique) | 🔴 blocker | App Store Connect, .ipa | ITMS-90189 |
| [build-attached](#build-attached) | 🔴 blocker | App Store Connect | Submission |
| [permission-missing](#permission-missing) | 🔴 blocker | source, .ipa | 5.1.1(ii) / ITMS-90683 |
| [permission-vague](#permission-vague) | 🟡 warning | source, .ipa | 5.1.1(ii) |
| [permission-unused](#permission-unused) | 🔵 info | source | 5.1.1(ii) |
| [permission-background-location](#permission-background-location) | 🟡 warning | source, .ipa | 2.5.4 / 5.1.1 |
| [background-mode-unjustified](#background-mode-unjustified) | 🟡 warning | source, .ipa | 2.5.4 |
| [privacy-manifest-missing](#privacy-manifest-missing) | 🟡 warning | source, .ipa | ITMS-91053 |
| [privacy-required-reason-api](#privacy-required-reason-api) | 🔴 blocker | source, .ipa | ITMS-91053 |
| [privacy-sdk-manifest](#privacy-sdk-manifest) | 🔴 blocker | .ipa | ITMS-91061 |
| [privacy-tracking-att](#privacy-tracking-att) | 🔴 blocker | source, .ipa | 5.1.2 |
| [privacy-tracking-domains](#privacy-tracking-domains) | 🟡 warning | source, .ipa | 5.1.2 |
| [privacy-ats-arbitrary-loads](#privacy-ats-arbitrary-loads) | 🟡 warning | source, .ipa | 2.5.1 / 5.1 |
| [privacy-policy-in-app](#privacy-policy-in-app) | 🟡 warning | source | 5.1.1(i) |
| [push-entitlement](#push-entitlement) | 🟡 warning | source, .ipa | ITMS-90078 |
| [account-deletion](#account-deletion) | 🔴 blocker | source, .ipa | 5.1.1(v) |
| [sign-in-with-apple](#sign-in-with-apple) | 🔴 blocker | source, .ipa | 4.8 |
| [sign-in-with-apple-entitlement](#sign-in-with-apple-entitlement) | 🔴 blocker | source, .ipa | 2.1 |
| [sign-in-with-apple-revoke](#sign-in-with-apple-revoke) | 🟡 warning | source | 5.1.1(v) |
| [review-demo-account](#review-demo-account) | 🔴 blocker | App Store Connect | 2.1 |
| [iap-digital-goods-external](#iap-digital-goods-external) | 🔴 blocker | source, .ipa | 3.1.1 |
| [iap-restore-purchases](#iap-restore-purchases) | 🔴 blocker | source, .ipa | 3.1.1 |
| [iap-subscription-disclosures](#iap-subscription-disclosures) | 🔴 blocker | source | 3.1.2 |
| [iap-subscription-terms-metadata](#iap-subscription-terms-metadata) | 🔴 blocker | App Store Connect | 3.1.2 |
| [iap-products-ready](#iap-products-ready) | 🔴 blocker | App Store Connect | 2.1 |
| [iap-code-without-products](#iap-code-without-products) | 🔴 blocker | App Store Connect | 2.1 |
| [iap-product-ids-match](#iap-product-ids-match) | 🟡 warning | App Store Connect, source | 2.1 |
| [apple-pay-merchant](#apple-pay-merchant) | 🔴 blocker | source, .ipa | 2.1 |
| [loot-box-odds](#loot-box-odds) | 🟡 warning | source, .ipa | 3.1.1 |
| [content-placeholder](#content-placeholder) | 🟡 warning | source, .ipa | 2.1 / 2.3.3 |
| [content-beta](#content-beta) | 🔴 blocker | source, .ipa | 2.2 |
| [content-other-platforms](#content-other-platforms) | 🟡 warning | source, .ipa | 2.3.10 |
| [debug-urls](#debug-urls) | 🟡 warning | source, .ipa | 2.1 |
| [ugc-moderation](#ugc-moderation) | 🟡 warning | source | 1.2 |
| [minimum-functionality-webview](#minimum-functionality-webview) | 🟡 warning | source | 4.2 |
| [emergency-features](#emergency-features) | 🟡 warning | source, .ipa | 1.4 / 5.1.1 |
| [remote-feature-flags](#remote-feature-flags) | 🔵 info | source | 2.3.1 |
| [listing-complete](#listing-complete) | 🔴 blocker | App Store Connect | 2.3 |
| [screenshots](#screenshots) | 🔴 blocker | App Store Connect | 2.3.3 |
| [app-name](#app-name) | 🟡 warning | App Store Connect | 2.3.7 / 5.2.5 |
| [metadata-content](#metadata-content) | 🔴 blocker | App Store Connect | 2.3.1 / 2.3.10 |
| [app-information](#app-information) | 🔴 blocker | App Store Connect | 5.1.1(i) / 2.3 |
| [review-contact](#review-contact) | 🔴 blocker | App Store Connect | 2.1 |
| [kids-category](#kids-category) | 🔴 blocker | App Store Connect | 1.3 / 5.1.4 |
| [regulated-seller](#regulated-seller) | 🔵 info | App Store Connect | 5.1.1(ix) / 3.2.1 |
| [privacy-policy-live](#privacy-policy-live) | 🔴 blocker | live URLs | 5.1.1(i) |
| [support-url-live](#support-url-live) | 🔴 blocker | live URLs | 1.5 |
| [terms-live](#terms-live) | 🔴 blocker | live URLs | 3.1.2 / 5.1.1 |
| [live-probes](#live-probes) | 🔴 blocker | live URLs | 2.1 |

## Build and binary

### launch-screen

**No launch screen**  
🔴 blocker · checks source, .ipa · Guideline ITMS-90096 / 4.0

**Why:** Apps must have a launch storyboard or UILaunchScreen. Without one the app runs letterboxed and the upload is refused.

**Fix:** Add a LaunchScreen.storyboard (set UILaunchStoryboardName) or a UILaunchScreen dictionary in Info.plist.

### app-icon-alpha

**App Store icon has transparency**  
🔴 blocker · checks source · Guideline ITMS-90717

**Why:** The 1024×1024 App Store icon can't have an alpha channel. App Store Connect refuses the upload.

**Fix:** Export the icon as PNG without alpha (e.g. `sips -s format jpeg icon.png --out icon.jpg && sips -s format png icon.jpg --out icon.png`), sized exactly 1024×1024.

### ipad-multitasking-orientations

**iPad app without all four orientations**  
🔴 blocker · checks source, .ipa · Guideline ITMS-90474

**Why:** If the app runs on iPad and supports multitasking, it must support all four orientations, or the upload is refused. Apps that support iPad also need iPad screenshots and get tested on iPad.

**Fix:** Either support all four orientations on iPad (UISupportedInterfaceOrientations~ipad), set UIRequiresFullScreen to true, or make the app iPhone only (TARGETED_DEVICE_FAMILY = 1; Expo: ios.supportsTablet false).

### export-compliance

**Export compliance not declared in Info.plist**  
🔵 info · checks source, .ipa · Guideline Export compliance

**Why:** Without ITSAppUsesNonExemptEncryption, every build waits for you to answer the encryption question in App Store Connect before it can be tested or submitted.

**Fix:** Add ITSAppUsesNonExemptEncryption = NO if the app only uses HTTPS and Apple's own encryption (most apps). Expo: ios.config.usesNonExemptEncryption = false.

### build-distribution-signing

**Build isn't signed for App Store distribution**  
🔴 blocker · checks .ipa · Guideline ITMS-90161

**Why:** Development and ad hoc builds (get-task-allow, a list of devices) are refused by App Store Connect.

**Fix:** Archive with the App Store distribution profile (Xcode: Distribute App > App Store Connect; EAS: the production profile; Flutter: flutter build ipa).

### version-matches-store

**App version doesn't match the App Store version**  
🔴 blocker · checks App Store Connect · Guideline ITMS-90062

**Why:** A build can only be attached to the App Store version with the same version string. "1.0" and "1.0.0" are different.

**Fix:** Make CFBundleShortVersionString (Xcode MARKETING_VERSION, Expo "version", Flutter pubspec version) equal the version in App Store Connect, or rename the App Store version.

### build-number-unique

**Build number already uploaded**  
🔴 blocker · checks App Store Connect, .ipa · Guideline ITMS-90189

**Why:** Each upload for a version needs a higher build number (CFBundleVersion). Reusing one is refused.

**Fix:** Increase the build number (Xcode CURRENT_PROJECT_VERSION, Expo ios.buildNumber or EAS autoIncrement, Flutter the +N in pubspec version).

### build-attached

**No usable build attached to the version**  
🔴 blocker · checks App Store Connect · Guideline Submission

**Why:** You can't submit without a processed, unexpired build on the version.

**Fix:** Upload a build, wait for it to finish processing, then select it in the version's Build section.

## Permissions

### permission-missing

**Privacy-sensitive API used without a purpose string**  
🔴 blocker · checks source, .ipa · Guideline 5.1.1(ii) / ITMS-90683

**Why:** iOS crashes the app the first time it touches the camera, location, contacts and so on if Info.plist has no purpose string for it, and App Store Connect rejects the upload.

**Fix:** Add the Info.plist key with a specific sentence saying what the app uses it for, e.g. "Scan your receipts so you don't have to type them."

### permission-vague

**Purpose string is vague or a placeholder**  
🟡 warning · checks source, .ipa · Guideline 5.1.1(ii)

**Why:** Reviewers read every permission prompt. "This app needs access to your camera" or a framework default gets rejected; Apple wants the specific reason and an example of how the data is used.

**Fix:** Rewrite it as one specific sentence: what feature uses it and what the user gets, e.g. "Take a photo of your meter so we can log the reading."

### permission-unused

**Purpose string for a capability the app never uses**  
🔵 info · checks source · Guideline 5.1.1(ii)

**Why:** Libraries and templates add purpose strings (Face ID, motion, "always" location) the app never uses. Reviewers sometimes ask why, and a vague one counts against you even if it never shows.

**Fix:** Remove the key, or turn it off in the plugin config that adds it (e.g. Expo plugin options set to false).

### permission-background-location

**Background ("Always") location needs a clear user benefit**  
🟡 warning · checks source, .ipa · Guideline 2.5.4 / 5.1.1

**Why:** Apple rejects apps that ask for location "Always" or declare the location background mode unless a visible feature needs it (navigation, fitness tracking, geofenced reminders). Templates often add these keys by default.

**Fix:** If the app only needs location while open, remove NSLocationAlwaysAndWhenInUseUsageDescription, NSLocationAlwaysUsageDescription and the "location" background mode. If it really needs it, explain the feature in the purpose string and in the App Review notes.

### background-mode-unjustified

**Background mode declared without the feature that needs it**  
🟡 warning · checks source, .ipa · Guideline 2.5.4

**Why:** Apps may only use background modes for their intended purpose: audio for playback, VoIP for calls, and so on. Declaring one the app doesn't visibly use is a common rejection.

**Fix:** Remove unused entries from UIBackgroundModes, or explain the feature in the App Review notes.

## Privacy

### privacy-manifest-missing

**No app privacy manifest (PrivacyInfo.xcprivacy)**  
🟡 warning · checks source, .ipa · Guideline ITMS-91053

**Why:** Every app that uses a "required reason" API (almost all do, through UserDefaults) needs a PrivacyInfo.xcprivacy declaring why. Apple emails a warning on upload and can refuse the build.

**Fix:** Add PrivacyInfo.xcprivacy to the app target (Xcode: File > New > File > App Privacy). Expo: set ios.privacyManifests in app config. Flutter/RN: add it under ios/Runner or ios/<App>.

### privacy-required-reason-api

**Required-reason API used but not declared**  
🔴 blocker · checks source, .ipa · Guideline ITMS-91053

**Why:** Since May 2024 App Store Connect rejects uploads that use UserDefaults, file timestamps, boot time, disk space or active keyboard APIs without declaring an approved reason in a privacy manifest.

**Fix:** In PrivacyInfo.xcprivacy add NSPrivacyAccessedAPITypes entries for each category with an approved reason code (e.g. CA92.1 for UserDefaults read/written by the app itself).

### privacy-sdk-manifest

**Commonly used SDK without its own privacy manifest**  
🔴 blocker · checks .ipa · Guideline ITMS-91061

**Why:** Since February 2025 Apple rejects uploads containing SDKs from its "commonly used" list unless each one ships its own PrivacyInfo.xcprivacy. Old SDK versions predate this.

**Fix:** Update the SDK to a version that includes a privacy manifest (most did in 2024). For CocoaPods run `pod update <name>`; Flutter `flutter pub upgrade`; React Native update the package.

### privacy-tracking-att

**Ads or attribution SDK without App Tracking Transparency**  
🔴 blocker · checks source, .ipa · Guideline 5.1.2

**Why:** If the app (or an SDK in it) tracks users across other companies' apps or websites, including for ads or attribution, it must ask permission with the ATT prompt first and say so in App Privacy.

**Fix:** Add NSUserTrackingUsageDescription and call requestTrackingAuthorization before the SDK starts (expo-tracking-transparency, app_tracking_transparency, ATTrackingManager). If you don't track, turn off the SDK's IDFA collection and answer "No" to tracking in App Privacy.

### privacy-tracking-domains

**Privacy manifest says it tracks but lists no tracking domains**  
🟡 warning · checks source, .ipa · Guideline 5.1.2

**Why:** With NSPrivacyTracking true, iOS blocks requests to tracking domains until the user allows tracking, but only the domains you list. Leaving the list empty is flagged.

**Fix:** List each tracking domain in NSPrivacyTrackingDomains, or set NSPrivacyTracking to false if the app doesn't track.

### privacy-ats-arbitrary-loads

**App Transport Security turned off**  
🟡 warning · checks source, .ipa · Guideline 2.5.1 / 5.1

**Why:** NSAllowsArbitraryLoads lets the app load anything over plain HTTP. Apple asks for a justification and may reject without one.

**Fix:** Remove NSAllowsArbitraryLoads and use HTTPS. If one server can't, add a narrow NSExceptionDomains entry for it and explain in the review notes.

### privacy-policy-in-app

**No privacy policy link inside the app**  
🟡 warning · checks source · Guideline 5.1.1(i)

**Why:** The privacy policy must be easy to find inside the app as well as on the App Store page. Reviewers look for it in settings or the sign-up screen.

**Fix:** Add a "Privacy policy" link in settings/profile and on any sign-up or paywall screen, opening your policy URL.

### push-entitlement

**Push notifications used without the push entitlement**  
🟡 warning · checks source, .ipa · Guideline ITMS-90078

**Why:** If the app registers for remote notifications but the build has no aps-environment entitlement, App Store Connect warns on upload and pushes never arrive for the reviewer.

**Fix:** Enable the Push Notifications capability for the app ID and target (Expo: the expo-notifications plugin does it), then rebuild.

## Accounts and sign-in

### account-deletion

**Account sign-up without in-app account deletion**  
🔴 blocker · checks source, .ipa · Guideline 5.1.1(v)

**Why:** Any app that lets people create an account must let them start deleting it from inside the app. A link to email support or a website form is not enough (except for highly regulated industries).

**Fix:** Add "Delete account" in settings: confirm, delete the account and its data on your server (or start deletion), then sign out. If you use Sign in with Apple, revoke the token too.

### sign-in-with-apple

**Third-party login without Sign in with Apple (or an equivalent)**  
🔴 blocker · checks source, .ipa · Guideline 4.8

**Why:** Apps that offer Google, Facebook or other third-party login must also offer a login that limits data to name and email, lets people hide their email, and doesn't track them. Sign in with Apple meets all three.

**Fix:** Add Sign in with Apple next to the other login buttons, with the same prominence. Exempt: logins only with your own accounts, education or enterprise accounts, government ID, or a client for a specific third-party service.

### sign-in-with-apple-entitlement

**Sign in with Apple without its entitlement**  
🔴 blocker · checks source, .ipa · Guideline 2.1

**Why:** Without the com.apple.developer.applesignin entitlement the Apple button fails with an error, and the reviewer will try it.

**Fix:** Enable the Sign In with Apple capability on the App ID and target (Expo: ios.usesAppleSignIn = true), then rebuild with a fresh provisioning profile.

### sign-in-with-apple-revoke

**Account deletion doesn't revoke Sign in with Apple**  
🟡 warning · checks source · Guideline 5.1.1(v)

**Why:** Apple requires apps with Sign in with Apple to revoke the user's Apple token (REST endpoint /auth/revoke) when they delete their account, so the app disappears from their Apple ID settings.

**Fix:** Send the authorizationCode from the Apple credential to your server, exchange it at https://appleid.apple.com/auth/token for a refresh token, keep it, and call /auth/revoke with it when the account is deleted. Firebase: use revokeAccessToken / revokeTokenWithAuthorizationCode.

### review-demo-account

**Login required but no demo account for App Review**  
🔴 blocker · checks App Store Connect · Guideline 2.1

**Why:** Reviewers must be able to see everything behind a login. Without working demo credentials (or a demo mode) the app is rejected as incomplete. SMS-code logins need a number that accepts a fixed code, since reviewers can't receive texts.

**Fix:** In App Store Connect > App Review Information, tick "Sign-in required" and give a working account. For phone or email-code logins, set up a review number with a fixed code and explain it in the notes. Make sure it works against production.

### live-probes

**Your live checks (demo login, API health)**  
🔴 blocker · checks live URLs · Guideline 2.1

**Why:** Reviewers use production. If the demo account stopped working, or the API is down, the app is rejected as broken. These are the requests you listed in preflight.config.json "probes".

**Fix:** Fix the endpoint or the demo account, then run again.

## Payments and in-app purchases

### iap-digital-goods-external

**Digital content or features sold outside in-app purchase**  
🔴 blocker · checks source, .ipa · Guideline 3.1.1

**Why:** Unlocking features, subscriptions, premium content, coins or ad removal must use Apple's in-app purchase. Paying for physical goods or real-world services (3.1.3(e)), person-to-person services (3.1.3(d)) or reader-app content (3.1.3(a)) may use other payment methods. In the US, apps may link out to web purchases with the right entitlement, but must still also offer IAP elsewhere.

**Fix:** Sell digital goods with StoreKit (or RevenueCat, react-native-iap, in_app_purchase). If your payments are for physical goods or services, set "app": { "physicalGoodsOrServices": true } in preflight.config.json and say so in the App Review notes.

### iap-restore-purchases

**In-app purchases without a Restore Purchases option**  
🔴 blocker · checks source, .ipa · Guideline 3.1.1

**Why:** Apps selling non-consumables or subscriptions must give users a way to restore them (e.g. after reinstalling or on a new device). Reviewers look for a visible "Restore Purchases" button.

**Fix:** Add a "Restore Purchases" button on the paywall and in settings that calls AppStore.sync() (StoreKit 2), restoreCompletedTransactions (StoreKit 1), Purchases.restorePurchases (RevenueCat) or your library's restore.

### iap-subscription-disclosures

**Subscription paywall is missing required information**  
🔴 blocker · checks source · Guideline 3.1.2

**Why:** Before someone subscribes, the app must clearly show the title, length and price of the subscription (and price per unit if shown), plus working links to the Terms of Use (EULA) and Privacy Policy. Missing links are one of the most common subscription rejections.

**Fix:** On the paywall show: price from StoreKit (displayPrice), period ("per month"), what's included, that it renews automatically until cancelled, and tappable "Terms of Use" and "Privacy Policy" links. Free trials must say what happens when they end.

### iap-subscription-terms-metadata

**Subscription app without Terms of Use in the App Store listing**  
🔴 blocker · checks App Store Connect · Guideline 3.1.2

**Why:** Apps with auto-renewing subscriptions must link the Terms of Use (EULA) in the App Store metadata too: either a link in the description or a custom EULA in App Store Connect. Apple's standard EULA counts if you link to it.

**Fix:** Add a line to the description like "Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" (or your own terms URL), or add a custom EULA under App Information.

### iap-products-ready

**In-app purchases not ready for review**  
🔴 blocker · checks App Store Connect · Guideline 2.1

**Why:** New in-app purchases and subscriptions are reviewed with the app version. If one is missing metadata (often the review screenshot) or isn't added to the version, the reviewer can't buy it and rejects the app as incomplete.

**Fix:** In App Store Connect open each product, add the missing pieces (localised name, price, review screenshot, review notes) until it shows "Ready to Submit", then select it in the version's "In-App Purchases and Subscriptions" section before submitting.

### iap-code-without-products

**In-app purchase code but no products in App Store Connect**  
🔴 blocker · checks App Store Connect · Guideline 2.1

**Why:** If the app shows a paywall or buy button but App Store Connect has no products, the reviewer sees an empty or broken store and rejects the app.

**Fix:** Create the products in App Store Connect with the same product IDs the app requests, or remove the purchase UI from this version.

### iap-product-ids-match

**App asks for product IDs that don't exist in App Store Connect**  
🟡 warning · checks App Store Connect, source · Guideline 2.1

**Why:** A typo in a product ID means StoreKit returns nothing and the paywall shows no prices: an instant rejection.

**Fix:** Make the IDs in code match App Store Connect exactly (they are case-sensitive).

### apple-pay-merchant

**Apple Pay without a merchant ID entitlement**  
🔴 blocker · checks source, .ipa · Guideline 2.1

**Why:** Without com.apple.developer.in-app-payments the Apple Pay sheet fails to open.

**Fix:** Create a Merchant ID, enable Apple Pay on the App ID, add the merchant ID to the target's entitlements and rebuild. Apple Pay may only be used for physical goods and services, not digital ones.

### loot-box-odds

**Random paid rewards without published odds**  
🟡 warning · checks source, .ipa · Guideline 3.1.1

**Why:** Apps offering loot boxes or other paid random items must show the odds of each item type before purchase.

**Fix:** Show the odds for each reward tier on the purchase screen.

## Content

### content-placeholder

**Placeholder text in the app**  
🟡 warning · checks source, .ipa · Guideline 2.1 / 2.3.3

**Why:** Lorem ipsum, "coming soon" screens and empty placeholders read as an unfinished app. Apple rejects incomplete apps.

**Fix:** Replace placeholder text with real content, and remove or hide features that aren't ready.

### content-beta

**The app calls itself a beta, test or demo version**  
🔴 blocker · checks source, .ipa · Guideline 2.2

**Why:** Beta, demo and trial-only builds belong in TestFlight. An App Store build that says "beta" or mentions TestFlight is rejected.

**Fix:** Remove "beta", "TestFlight", "test build" and "demo version" wording from the app and its listing.

### content-other-platforms

**Mentions Android or Google Play**  
🟡 warning · checks source, .ipa · Guideline 2.3.10

**Why:** Apps and their metadata shouldn't mention other mobile platforms (Android, Google Play) unless it's essential, e.g. cross-play.

**Fix:** Remove Android / Google Play wording from iOS UI strings, or make it platform-specific.

### debug-urls

**Development server addresses in the app**  
🟡 warning · checks source, .ipa · Guideline 2.1

**Why:** A release build that talks to localhost, a LAN address or a tunnel won't work for the reviewer: screens fail to load and the app is rejected as broken.

**Fix:** Point release builds at production (build-time env vars, Xcode configurations, --dart-define). Keep dev URLs behind DEBUG / __DEV__ / kDebugMode checks.

### remote-feature-flags

**Remote feature flags**  
🔵 info · checks source · Guideline 2.3.1

**Why:** Features hidden from the reviewer and switched on later count as hidden features, which can get the developer account terminated. Flags for gradual rollouts of reviewed features are fine.

**Fix:** Turn on, during review, every feature users will get, and describe it in the review notes. Ship unfinished features in a later version instead.

## Safety

### ugc-moderation

**User-generated content without report and block**  
🟡 warning · checks source · Guideline 1.2

**Why:** Apps where people post content others can see (chat, comments, profiles, uploads) must filter objectionable content, let users report it and block abusive users, and publish contact details. Reviewers test for these.

**Fix:** Add "Report" on every post, comment and profile, "Block user", a way to act on reports within 24 hours, and terms that forbid objectionable content (agreed at sign-up).

### emergency-features

**Emergency or safety feature without pointing to emergency services**  
🟡 warning · checks source, .ipa · Guideline 1.4 / 5.1.1

**Why:** Panic buttons, SOS and personal safety features must not suggest they replace emergency services. Reviewers expect clear wording to call 911 / 999 / 112, and they test what happens offline.

**Fix:** Next to the feature say "In an emergency, call 999" (or the local number), offer a Call button, handle failures visibly, and explain the feature in the review notes. If it's not ready, ship it in a later update instead of hiding it behind a flag.

## Design

### minimum-functionality-webview

**The app may be a website in a wrapper**  
🟡 warning · checks source · Guideline 4.2

**Why:** Apps that are mostly a web view of an existing website, without native features, are rejected for minimum functionality.

**Fix:** Add things a website can't do: offline use, push notifications, native navigation, device features (camera, widgets, Sign in with Apple, Wallet). Describe them in the review notes.

## App Store listing

### listing-complete

**App Store listing is incomplete**  
🔴 blocker · checks App Store Connect · Guideline 2.3

**Why:** Every localisation needs a description, keywords and a support URL, within Apple's length limits, before you can submit.

**Fix:** Fill them in under Distribution > iOS App for each language.

### screenshots

**Required screenshots missing**  
🔴 blocker · checks App Store Connect · Guideline 2.3.3

**Why:** Each localisation needs 1 to 10 screenshots for the largest iPhone size (6.9" or 6.5"), and for 13" iPad if the app runs on iPad. Screenshots must show the app in use, not just splash or login screens.

**Fix:** Upload screenshots taken on a 6.9" simulator (1320×2868 or 1290×2796) and, for iPad apps, a 13" iPad (2064×2752). Show the main features, not the sign-in screen.

### app-name

**App name or subtitle breaks Apple's rules**  
🟡 warning · checks App Store Connect · Guideline 2.3.7 / 5.2.5

**Why:** Names and subtitles are limited to 30 characters, can't include Apple trademarks ("for iPhone"), prices, or keyword stuffing, and shouldn't impersonate other brands.

**Fix:** Keep the name to your brand plus a short descriptor, under 30 characters; put feature words in keywords.

### metadata-content

**Listing text mentions beta, other platforms or placeholders**  
🔴 blocker · checks App Store Connect · Guideline 2.3.1 / 2.3.10

**Why:** Metadata can't mention other platforms, beta or test status, placeholder text, or Apple products in a misleading way.

**Fix:** Edit the description, keywords and promotional text.

### app-information

**App Information is incomplete**  
🔴 blocker · checks App Store Connect · Guideline 5.1.1(i) / 2.3

**Why:** Submission needs a privacy policy URL, a primary category, a completed age rating questionnaire, copyright, a content rights answer, a price and at least one country.

**Fix:** Complete App Information, Pricing and Availability, and the version's copyright field.

### review-contact

**App Review contact details missing**  
🔴 blocker · checks App Store Connect · Guideline 2.1

**Why:** Apple needs a name, phone number and email to reach you during review, and notes explaining anything non-obvious (logins, hardware, regional features, payments).

**Fix:** Fill in App Review Information. In the notes, explain how to reach every feature, how payments work, and anything that only works in certain regions.

### support-url-live

**Support or marketing URL doesn't work**  
🔴 blocker · checks live URLs · Guideline 1.5

**Why:** The support URL must lead to a working page where people can contact you. Reviewers open it.

**Fix:** Point it at a live page with a contact email, form or phone number.

## Legal

### kids-category

**Kids Category app with third-party analytics or ads**  
🔴 blocker · checks App Store Connect · Guideline 1.3 / 5.1.4

**Why:** Apps in the Kids Category can't include third-party analytics or advertising (with narrow exceptions), and need a parental gate before links, purchases or asking for permissions.

**Fix:** Remove analytics and ad SDKs (or use only ones that send no identifiable data and are approved for kids), and add a parental gate in front of external links and purchases.

### regulated-seller

**Regulated category: seller must be the responsible organisation**  
🔵 info · checks App Store Connect · Guideline 5.1.1(ix) / 3.2.1

**Why:** Banking, lending, crypto exchanges, insurance, healthcare and similar apps must be published by the regulated organisation itself, not an agency or individual.

**Fix:** Publish from the company's own Apple Developer account, or be ready to show you're authorised.

### privacy-policy-live

**Privacy policy page is missing, broken or a placeholder**  
🔴 blocker · checks live URLs · Guideline 5.1.1(i)

**Why:** Every app needs a public privacy policy that says what data is collected, how it's used, who it's shared with, how long it's kept and how to delete it. A 404, a login wall, a template or a draft notice gets rejected.

**Fix:** Publish a real policy covering: data collected, purposes, third parties (name your SDKs), retention, deletion and contact. Make it load without login.

### terms-live

**Terms of use page is broken or a placeholder**  
🔴 blocker · checks live URLs · Guideline 3.1.2 / 5.1.1

**Why:** If the app links to terms (required for subscriptions), the page must load and be real.

**Fix:** Publish real terms, or link to Apple's standard EULA: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
