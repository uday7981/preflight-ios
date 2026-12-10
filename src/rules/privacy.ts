import type { PlistValue } from '../util/plist.js';
import { anyCode, defineRule, dependency, entitlements, find, hasPlist, loc, manifests, plist, plistLoc, skip, type Patterns } from './helpers.js';

/** Apple's "required reason" API categories and how each shows up in code or a binary. */
export const REQUIRED_REASON: { category: string; label: string; uses: Patterns }[] = [
  {
    category: 'NSPrivacyAccessedAPICategoryUserDefaults',
    label: 'UserDefaults',
    uses: {
      swift: /UserDefaults|@AppStorage/,
      objc: /NSUserDefaults/,
      js: /AsyncStorage|@react-native-async-storage|react-native-mmkv|expo-secure-store|@capacitor\/preferences|localStorage/,
      dart: /shared_preferences/,
      binary: /\bNSUserDefaults\b/,
    },
  },
  {
    category: 'NSPrivacyAccessedAPICategoryFileTimestamp',
    label: 'file timestamps',
    uses: { swift: /\.(creationDate|modificationDate|contentModificationDate)Key|attributesOfItem/, objc: /NSFileCreationDate|NSFileModificationDate|getattrlist/, binary: /\bNSFileModificationDate\b|\bNSFileCreationDate\b/ },
  },
  {
    category: 'NSPrivacyAccessedAPICategorySystemBootTime',
    label: 'system boot time',
    uses: { swift: /systemUptime|mach_absolute_time/, objc: /systemUptime|mach_absolute_time/, binary: /\bsystemUptime\b|\bmach_absolute_time\b/ },
  },
  {
    category: 'NSPrivacyAccessedAPICategoryDiskSpace',
    label: 'disk space',
    uses: { swift: /volumeAvailableCapacity|systemFreeSize|volumeTotalCapacity/, objc: /NSFileSystemFreeSize|statfs\(|volumeAvailableCapacity/, js: /getFreeDiskStorage|getTotalDiskCapacity/, binary: /\bvolumeAvailableCapacity\w*Key\b|\bNSFileSystemFreeSize\b/ },
  },
  {
    category: 'NSPrivacyAccessedAPICategoryActiveKeyboards',
    label: 'active keyboards',
    uses: { swift: /activeInputModes/, objc: /activeInputModes/, binary: /\bactiveInputModes\b/ },
  },
];

/** SDKs Apple lists as "commonly used": each must ship its own privacy manifest and signature (ITMS-91061). */
export const SDKS_NEEDING_MANIFEST = [
  'Abseil', 'AFNetworking', 'Alamofire', 'AppAuth', 'BoringSSL-GRPC', 'Capacitor', 'Charts', 'connectivity_plus', 'Cordova',
  'device_info_plus', 'DKImagePickerController', 'DKPhotoGallery', 'FBAEMKit', 'FBLPromises', 'FBSDKCoreKit', 'FBSDKCoreKit_Basics',
  'FBSDKLoginKit', 'FBSDKShareKit', 'file_picker', 'FirebaseABTesting', 'FirebaseAuth', 'FirebaseCore', 'FirebaseCoreDiagnostics',
  'FirebaseCoreExtension', 'FirebaseCoreInternal', 'FirebaseCrashlytics', 'FirebaseDynamicLinks', 'FirebaseFirestore',
  'FirebaseInstallations', 'FirebaseMessaging', 'FirebaseRemoteConfig', 'Flutter', 'flutter_inappwebview', 'flutter_local_notifications',
  'fluttertoast', 'FMDB', 'geolocator_apple', 'GoogleDataTransport', 'GoogleSignIn', 'GoogleToolboxForMac', 'GoogleUtilities',
  'grpcpp', 'GTMAppAuth', 'GTMSessionFetcher', 'hermes', 'image_picker_ios', 'IQKeyboardManager', 'IQKeyboardManagerSwift',
  'Kingfisher', 'leveldb', 'Lottie', 'MBProgressHUD', 'nanopb', 'OneSignal', 'OneSignalCore', 'OneSignalExtension',
  'OneSignalOutcomes', 'OpenSSL', 'OrderedSet', 'package_info', 'package_info_plus', 'path_provider', 'path_provider_ios',
  'Promises', 'Protobuf', 'Reachability', 'RealmSwift', 'RxCocoa', 'RxRelay', 'RxSwift', 'SDWebImage', 'share_plus',
  'shared_preferences_ios', 'SnapKit', 'sqflite', 'Starscream', 'SVProgressHUD', 'SwiftyGif', 'SwiftyJSON', 'Toast',
  'UnityFramework', 'url_launcher', 'url_launcher_ios', 'video_player_avfoundation', 'wakelock', 'webview_flutter_wkwebview',
];

const declaredCategories = (ms: { data: Record<string, PlistValue> }[]) =>
  new Set(
    ms.flatMap((m) =>
      ((m.data.NSPrivacyAccessedAPITypes as PlistValue[] | undefined) ?? []).map((t) => String((t as Record<string, PlistValue>).NSPrivacyAccessedAPIType)),
    ),
  );

export const privacyManifestMissing = defineRule({
  id: 'privacy-manifest-missing',
  title: 'No app privacy manifest (PrivacyInfo.xcprivacy)',
  category: 'privacy',
  severity: 'warning',
  guideline: 'ITMS-91053',
  why: 'Every app that uses a "required reason" API (almost all do, through UserDefaults) needs a PrivacyInfo.xcprivacy declaring why. Apple emails a warning on upload and can refuse the build.',
  fix: 'Add PrivacyInfo.xcprivacy to the app target (Xcode: File > New > File > App Privacy). Expo: set ios.privacyManifests in app config. Flutter/RN: add it under ios/Runner or ios/<App>.',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (!hasPlist(ctx)) return skip('No app found');
    if (manifests(ctx).some((m) => m.app)) return [];
    // Expo SDK 50+ and recent RN templates generate one at build time.
    if (ctx.project?.frameworks.includes('expo') && !ctx.ipa) return [{ severity: 'info', message: 'Expo generates PrivacyInfo.xcprivacy at build time; declare your own API reasons in ios.privacyManifests, or check the built .ipa with --ipa.' }];
    return [{ severity: 'warning', message: 'The app has no PrivacyInfo.xcprivacy.' }];
  },
});

export const requiredReasonApis = defineRule({
  id: 'privacy-required-reason-api',
  title: 'Required-reason API used but not declared',
  category: 'privacy',
  severity: 'blocker',
  guideline: 'ITMS-91053',
  why: 'Since May 2024 App Store Connect rejects uploads that use UserDefaults, file timestamps, boot time, disk space or active keyboard APIs without declaring an approved reason in a privacy manifest.',
  fix: 'In PrivacyInfo.xcprivacy add NSPrivacyAccessedAPITypes entries for each category with an approved reason code (e.g. CA92.1 for UserDefaults read/written by the app itself).',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (!hasPlist(ctx)) return skip('No app found');
    if (ctx.project?.frameworks.includes('expo') && !ctx.ipa) return skip('Expo adds its own reasons at build time; run with --ipa to check the result');
    const declared = declaredCategories(manifests(ctx));
    return REQUIRED_REASON.filter((r) => !declared.has(r.category))
      .map((r) => ({ r, m: find(ctx, r.uses) }))
      .filter((x) => x.m)
      .map(({ r, m }) => ({ severity: 'blocker' as const, message: `Uses ${r.label} (\`${m!.match}\`) but no privacy manifest declares ${r.category}.`, location: loc(m) }));
  },
});

export const sdkManifests = defineRule({
  id: 'privacy-sdk-manifest',
  title: 'Commonly used SDK without its own privacy manifest',
  category: 'privacy',
  severity: 'blocker',
  guideline: 'ITMS-91061',
  why: 'Since February 2025 Apple rejects uploads containing SDKs from its "commonly used" list unless each one ships its own PrivacyInfo.xcprivacy. Old SDK versions predate this.',
  fix: 'Update the SDK to a version that includes a privacy manifest (most did in 2024). For CocoaPods run `pod update <name>`; Flutter `flutter pub upgrade`; React Native update the package.',
  sources: ['ipa'],
  check(ctx) {
    if (!ctx.ipa) return skip('Needs a built .ipa (--ipa)');
    const withManifest = new Set(ctx.ipa.manifests.map((m) => /([^/]+)\.(framework|bundle)\//.exec(m.path)?.[1]).filter(Boolean));
    // Some toolchains (Expo, recent CocoaPods setups) merge SDK declarations into the app's own manifest,
    // and Apple accepts those builds; without an app manifest it's a hard rejection.
    const appManifest = ctx.ipa.manifests.some((m) => m.app);
    return ctx.ipa.frameworks
      .filter((f) => SDKS_NEEDING_MANIFEST.some((s) => s.toLowerCase() === f.toLowerCase().replace(/_privacy$/, '')))
      .filter((f) => !withManifest.has(f) && !withManifest.has(`${f}_privacy`) && !withManifest.has(`${f}Privacy`))
      .map((f) => ({
        severity: appManifest ? ('warning' as const) : ('blocker' as const),
        message: appManifest
          ? `${f}.framework has no PrivacyInfo.xcprivacy of its own. The app's manifest may cover it (Expo merges them), but updating the SDK is safer.`
          : `${f}.framework has no PrivacyInfo.xcprivacy, and neither does the app. Update it to a release that includes one.`,
      }));
  },
});

const TRACKING_SDKS = {
  npm: [/^react-native-fbsdk/, 'react-native-google-mobile-ads', 'react-native-appsflyer', 'react-native-adjust', 'react-native-branch', '@react-native-firebase/analytics', 'expo-ads-admob', 'react-native-applovin-max', 'react-native-unity-ads', '@capacitor-community/admob'],
  pub: ['google_mobile_ads', 'facebook_app_events', 'appsflyer_sdk', 'adjust_sdk', 'applovin_max', 'unity_ads_plugin', 'firebase_analytics', 'flutter_branch_sdk'],
  pods: [/^FBSDK/, /^FBAudienceNetwork/, 'Google-Mobile-Ads-SDK', /^AppsFlyer/, 'Adjust', /^AppLovinSDK/, 'UnityAds', 'FirebaseAnalytics', 'Branch'],
  frameworks: /^(FBSDKCoreKit|FBAudienceNetwork|GoogleMobileAds|AppsFlyerLib|AdjustSdk|AppLovinSDK|UnityAds|FirebaseAnalytics|Branch)$/,
};

export const trackingWithoutAtt = defineRule({
  id: 'privacy-tracking-att',
  title: 'Ads or attribution SDK without App Tracking Transparency',
  category: 'privacy',
  severity: 'blocker',
  guideline: '5.1.2',
  why: 'If the app (or an SDK in it) tracks users across other companies\' apps or websites, including for ads or attribution, it must ask permission with the ATT prompt first and say so in App Privacy.',
  fix: 'Add NSUserTrackingUsageDescription and call requestTrackingAuthorization before the SDK starts (expo-tracking-transparency, app_tracking_transparency, ATTrackingManager). If you don\'t track, turn off the SDK\'s IDFA collection and answer "No" to tracking in App Privacy.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const sdk = dependency(ctx, TRACKING_SDKS) ?? find(ctx, { swift: /ASIdentifierManager|advertisingIdentifier/, objc: /ASIdentifierManager|advertisingIdentifier/, binary: /\bASIdentifierManager\b/ })?.match;
    if (!sdk) return [];
    const str = plist(ctx, 'NSUserTrackingUsageDescription');
    const prompt = find(ctx, { swift: /requestTrackingAuthorization/, objc: /requestTrackingAuthorization/, js: /requestTrackingPermissions?Async|requestTrackingPermission/, dart: /requestTrackingAuthorization/, binary: /requestTrackingAuthorization/ });
    if (str && prompt) return [];
    return [
      {
        severity: str ? 'warning' : 'blocker',
        message: `${sdk} is in the app, but ${!str ? 'Info.plist has no NSUserTrackingUsageDescription' : 'nothing calls requestTrackingAuthorization'}.`,
        location: plistLoc(ctx, 'NSUserTrackingUsageDescription'),
      },
    ];
  },
});

export const trackingDomains = defineRule({
  id: 'privacy-tracking-domains',
  title: 'Privacy manifest says it tracks but lists no tracking domains',
  category: 'privacy',
  severity: 'warning',
  guideline: '5.1.2',
  why: 'With NSPrivacyTracking true, iOS blocks requests to tracking domains until the user allows tracking, but only the domains you list. Leaving the list empty is flagged.',
  fix: 'List each tracking domain in NSPrivacyTrackingDomains, or set NSPrivacyTracking to false if the app doesn\'t track.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const m = manifests(ctx).find((x) => x.app && x.data.NSPrivacyTracking === true);
    if (!m) return [];
    const domains = (m.data.NSPrivacyTrackingDomains as unknown[] | undefined) ?? [];
    return domains.length ? [] : [{ severity: 'warning', message: 'NSPrivacyTracking is true but NSPrivacyTrackingDomains is empty.', location: { file: m.path } }];
  },
});

export const atsArbitraryLoads = defineRule({
  id: 'privacy-ats-arbitrary-loads',
  title: 'App Transport Security turned off',
  category: 'privacy',
  severity: 'warning',
  guideline: '2.5.1 / 5.1',
  why: 'NSAllowsArbitraryLoads lets the app load anything over plain HTTP. Apple asks for a justification and may reject without one.',
  fix: 'Remove NSAllowsArbitraryLoads and use HTTPS. If one server can\'t, add a narrow NSExceptionDomains entry for it and explain in the review notes.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const ats = plist(ctx, 'NSAppTransportSecurity') as Record<string, unknown> | undefined;
    if (!ats?.NSAllowsArbitraryLoads) return [];
    return [{ severity: 'warning', message: 'NSAppTransportSecurity.NSAllowsArbitraryLoads is true.', location: plistLoc(ctx, 'NSAppTransportSecurity') }];
  },
});

export const privacyLinkInApp = defineRule({
  id: 'privacy-policy-in-app',
  title: 'No privacy policy link inside the app',
  category: 'privacy',
  severity: 'warning',
  guideline: '5.1.1(i)',
  why: 'The privacy policy must be easy to find inside the app as well as on the App Store page. Reviewers look for it in settings or the sign-up screen.',
  fix: 'Add a "Privacy policy" link in settings/profile and on any sign-up or paywall screen, opening your policy URL.',
  sources: ['project'],
  check(ctx) {
    if (!ctx.source) return skip('Needs project source');
    const m = find(ctx, anyCode(/privacy[\s_-]*policy|\/privacy\b|privacyPolicy|privacy_policy/i));
    return m ? [] : [{ severity: 'warning', message: 'No link or screen named "privacy policy" found in the app\'s code.' }];
  },
});

export const entitlementsUnusedPush = defineRule({
  id: 'push-entitlement',
  title: 'Push notifications used without the push entitlement',
  category: 'privacy',
  severity: 'warning',
  guideline: 'ITMS-90078',
  why: 'If the app registers for remote notifications but the build has no aps-environment entitlement, App Store Connect warns on upload and pushes never arrive for the reviewer.',
  fix: 'Enable the Push Notifications capability for the app ID and target (Expo: the expo-notifications plugin does it), then rebuild.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const m = find(ctx, {
      swift: /registerForRemoteNotifications/,
      objc: /registerForRemoteNotifications/,
      js: /getExpoPushTokenAsync|getDevicePushTokenAsync|messaging\(\)\.getToken|PushNotificationIOS\.requestPermissions|@react-native-firebase\/messaging|OneSignal\.|@capacitor\/push-notifications/,
      dart: /FirebaseMessaging\.instance|package:onesignal_flutter/,
    });
    if (!m) return [];
    if (entitlements(ctx)['aps-environment']) return [];
    if (ctx.project?.frameworks.includes('expo') && !ctx.ipa && ctx.project.npm['expo-notifications']) return [];
    return [{ severity: 'warning', message: `The app registers for push (\`${m.match}\`) but the entitlements have no aps-environment.`, location: loc(m) }];
  },
});

export const privacyRules = [privacyManifestMissing, requiredReasonApis, sdkManifests, trackingWithoutAtt, trackingDomains, atsArbitraryLoads, privacyLinkInApp, entitlementsUnusedPush];
