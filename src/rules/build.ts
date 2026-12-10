import { readPng } from '../util/png.js';
import { ascLoc, defineRule, hasPlist, plist, plistLoc, skip } from './helpers.js';

export const launchScreen = defineRule({
  id: 'launch-screen',
  title: 'No launch screen',
  category: 'build',
  severity: 'blocker',
  guideline: 'ITMS-90096 / 4.0',
  why: 'Apps must have a launch storyboard or UILaunchScreen. Without one the app runs letterboxed and the upload is refused.',
  fix: 'Add a LaunchScreen.storyboard (set UILaunchStoryboardName) or a UILaunchScreen dictionary in Info.plist.',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (!hasPlist(ctx)) return skip('No Info.plist found');
    if (plist(ctx, 'UILaunchStoryboardName') || plist(ctx, 'UILaunchScreen') || plist(ctx, 'UILaunchScreen~iphone')) return [];
    return [{ severity: 'blocker', message: 'Info.plist has neither UILaunchStoryboardName nor UILaunchScreen.', location: plistLoc(ctx, 'CFBundleIdentifier') }];
  },
});

export const iconAlpha = defineRule({
  id: 'app-icon-alpha',
  title: 'App Store icon has transparency',
  category: 'build',
  severity: 'blocker',
  guideline: 'ITMS-90717',
  why: 'The 1024×1024 App Store icon can\'t have an alpha channel. App Store Connect refuses the upload.',
  fix: 'Export the icon as PNG without alpha (e.g. `sips -s format jpeg icon.png --out icon.jpg && sips -s format png icon.jpg --out icon.png`), sized exactly 1024×1024.',
  sources: ['project'],
  check(ctx) {
    const path = ctx.app?.marketingIcon;
    if (!path) return skip('No 1024px icon found in the project');
    const png = readPng(path);
    if (!png) return skip(`Couldn't read ${path}`);
    const out = [];
    if (png.alpha) out.push({ severity: 'blocker' as const, message: 'The App Store icon has an alpha channel.', location: { file: path.replace(ctx.root + '/', '') } });
    if (png.width !== 1024 || png.height !== 1024) out.push({ severity: 'blocker' as const, message: `The App Store icon is ${png.width}×${png.height}, not 1024×1024.`, location: { file: path.replace(ctx.root + '/', '') } });
    return out;
  },
});

export const ipadOrientations = defineRule({
  id: 'ipad-multitasking-orientations',
  title: 'iPad app without all four orientations',
  category: 'build',
  severity: 'blocker',
  guideline: 'ITMS-90474',
  why: 'If the app runs on iPad and supports multitasking, it must support all four orientations, or the upload is refused. Apps that support iPad also need iPad screenshots and get tested on iPad.',
  fix: 'Either support all four orientations on iPad (UISupportedInterfaceOrientations~ipad), set UIRequiresFullScreen to true, or make the app iPhone only (TARGETED_DEVICE_FAMILY = 1; Expo: ios.supportsTablet false).',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (!hasPlist(ctx)) return skip('No Info.plist found');
    const family = (plist(ctx, 'UIDeviceFamily') as number[] | undefined) ?? [1];
    if (!family.map(Number).includes(2)) return [];
    if (plist(ctx, 'UIRequiresFullScreen') === true || plist(ctx, 'UIRequiresFullScreen') === 'YES') return [];
    const o = (plist(ctx, 'UISupportedInterfaceOrientations~ipad') ?? plist(ctx, 'UISupportedInterfaceOrientations')) as string[] | string | undefined;
    const list = Array.isArray(o) ? o : typeof o === 'string' ? o.split(/\s+/) : [];
    const need = ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationPortraitUpsideDown', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'];
    const missing = need.filter((n) => !list.includes(n));
    if (!list.length && ctx.plist?.from === 'expo') return [{ severity: 'warning', message: 'The app supports iPad (supportsTablet). Make sure it works in every orientation, and add iPad screenshots.' }];
    return missing.length ? [{ severity: 'blocker', message: `The app supports iPad but not ${missing.map((m) => m.replace('UIInterfaceOrientation', '')).join(', ')}.`, location: plistLoc(ctx, 'UISupportedInterfaceOrientations~ipad') }] : [];
  },
});

export const encryptionFlag = defineRule({
  id: 'export-compliance',
  title: 'Export compliance not declared in Info.plist',
  category: 'build',
  severity: 'info',
  guideline: 'Export compliance',
  why: 'Without ITSAppUsesNonExemptEncryption, every build waits for you to answer the encryption question in App Store Connect before it can be tested or submitted.',
  fix: 'Add ITSAppUsesNonExemptEncryption = NO if the app only uses HTTPS and Apple\'s own encryption (most apps). Expo: ios.config.usesNonExemptEncryption = false.',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (!hasPlist(ctx)) return skip('No Info.plist found');
    return plist(ctx, 'ITSAppUsesNonExemptEncryption') === undefined ? [{ severity: 'info', message: 'ITSAppUsesNonExemptEncryption is not set.' }] : [];
  },
});

export const devSigned = defineRule({
  id: 'build-distribution-signing',
  title: 'Build isn\'t signed for App Store distribution',
  category: 'build',
  severity: 'blocker',
  guideline: 'ITMS-90161',
  why: 'Development and ad hoc builds (get-task-allow, a list of devices) are refused by App Store Connect.',
  fix: 'Archive with the App Store distribution profile (Xcode: Distribute App > App Store Connect; EAS: the production profile; Flutter: flutter build ipa).',
  sources: ['ipa'],
  check(ctx) {
    const p = ctx.ipa?.provision;
    if (!ctx.ipa) return skip('Needs a built .ipa');
    if (!p) return [{ severity: 'warning', message: 'The .ipa has no embedded.mobileprovision; it may be unsigned or a simulator build.' }];
    const out = [];
    if (p.getTaskAllow) out.push({ severity: 'blocker' as const, message: `Signed with a development profile (${p.name ?? 'unnamed'}): get-task-allow is true.` });
    if (p.hasDevices) out.push({ severity: 'blocker' as const, message: `Signed with an ad hoc or development profile (${p.name ?? 'unnamed'}): it lists test devices.` });
    if (p.expires && p.expires.getTime() < Date.now()) out.push({ severity: 'blocker' as const, message: `The provisioning profile expired on ${p.expires.toISOString().slice(0, 10)}.` });
    return out;
  },
});

export const versionMatch = defineRule({
  id: 'version-matches-store',
  title: 'App version doesn\'t match the App Store version',
  category: 'build',
  severity: 'blocker',
  guideline: 'ITMS-90062',
  why: 'A build can only be attached to the App Store version with the same version string. "1.0" and "1.0.0" are different.',
  fix: 'Make CFBundleShortVersionString (Xcode MARKETING_VERSION, Expo "version", Flutter pubspec version) equal the version in App Store Connect, or rename the App Store version.',
  sources: ['asc'],
  check(ctx) {
    if (!ctx.asc?.version) return skip('No App Store version to compare');
    const local = (ctx.ipa?.info.CFBundleShortVersionString ?? ctx.plist?.values.CFBundleShortVersionString) as string | undefined;
    const attached = ctx.asc.build?.version;
    const store = ctx.asc.version.versionString;
    const out = [];
    if (local && local !== store && !/\$\(/.test(local)) out.push({ severity: 'blocker' as const, message: `The app's version is ${local}; App Store Connect is preparing ${store}.`, location: plistLoc(ctx, 'CFBundleShortVersionString') });
    if (attached && attached !== store) out.push({ severity: 'blocker' as const, message: `The attached build is version ${attached}; the App Store version is ${store}.`, location: ascLoc('Distribution > iOS App > Build') });
    return out;
  },
});

export const buildNumberUsed = defineRule({
  id: 'build-number-unique',
  title: 'Build number already uploaded',
  category: 'build',
  severity: 'blocker',
  guideline: 'ITMS-90189',
  why: 'Each upload for a version needs a higher build number (CFBundleVersion). Reusing one is refused.',
  fix: 'Increase the build number (Xcode CURRENT_PROJECT_VERSION, Expo ios.buildNumber or EAS autoIncrement, Flutter the +N in pubspec version).',
  sources: ['asc', 'ipa'],
  check(ctx) {
    if (!ctx.asc || !ctx.ipa) return skip('Needs App Store Connect and an .ipa');
    const n = String(ctx.ipa.info.CFBundleVersion ?? '');
    if (!n || ctx.asc.build?.number === n) return [];
    return ctx.asc.uploadedBuilds.includes(n) ? [{ severity: 'blocker', message: `Build ${n} was already uploaded for ${ctx.asc.version?.versionString}.` }] : [];
  },
});

export const buildAttached = defineRule({
  id: 'build-attached',
  title: 'No usable build attached to the version',
  category: 'build',
  severity: 'blocker',
  guideline: 'Submission',
  why: 'You can\'t submit without a processed, unexpired build on the version.',
  fix: 'Upload a build, wait for it to finish processing, then select it in the version\'s Build section.',
  sources: ['asc'],
  check(ctx) {
    if (!ctx.asc?.version) return skip('No App Store version');
    const b = ctx.asc.build;
    if (!b) return [{ severity: 'blocker', message: `Version ${ctx.asc.version.versionString} has no build attached.`, location: ascLoc('Distribution > iOS App > Build') }];
    if (b.processingState !== 'VALID') return [{ severity: 'blocker', message: `Build ${b.number} is ${b.processingState.toLowerCase()}.`, location: ascLoc('TestFlight > iOS Builds') }];
    if (b.expired) return [{ severity: 'blocker', message: `Build ${b.number} has expired.` }];
    if (b.usesNonExemptEncryption === null || b.usesNonExemptEncryption === undefined)
      return [{ severity: 'warning', message: `Build ${b.number} has no export compliance answer yet.`, location: ascLoc('TestFlight > the build > Export Compliance') }];
    return [];
  },
});

export const buildRules = [launchScreen, iconAlpha, ipadOrientations, encryptionFlag, devSigned, versionMatch, buildNumberUsed, buildAttached];
