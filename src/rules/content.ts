import type { Finding } from '../types.js';
import { anyCode, defineRule, dependency, find, lineOf, loc, skip, truncate, uiText } from './helpers.js';

type Out = Omit<Finding, 'rule' | 'title' | 'guideline'>;

/** Up to `max` hits of `re` across everything a user can read. */
function scanUi(ctx: Parameters<typeof uiText>[0], re: RegExp, max = 5): { file: string; line?: number; match: string; context: string }[] {
  const out: { file: string; line?: number; match: string; context: string }[] = [];
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  for (const { text, file } of uiText(ctx)) {
    g.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = g.exec(text)) && out.length < max) {
      const start = Math.max(0, m.index - 30);
      out.push({ file, line: file.includes('(compiled)') ? undefined : undefined, match: m[0], context: text.slice(start, m.index + m[0].length + 30).replace(/\s+/g, ' ') });
    }
    if (out.length >= max) break;
  }
  // Point at the real line in source files, then keep one hit per line.
  const seen = new Set<string>();
  return out
    .map((o) => {
      if (!ctx.source || o.file.includes('(compiled)')) return o;
      const t = ctx.source.read(o.file);
      const i = t.indexOf(o.match);
      return i >= 0 ? { ...o, line: lineOf(t, i) } : o;
    })
    .filter((o) => {
      const k = `${o.file}|${o.line ?? o.match.toLowerCase()}`;
      return !seen.has(k) && seen.add(k);
    });
}

export const placeholderContent = defineRule({
  id: 'content-placeholder',
  title: 'Placeholder text in the app',
  category: 'content',
  severity: 'warning',
  guideline: '2.1 / 2.3.3',
  why: 'Lorem ipsum, "coming soon" screens and empty placeholders read as an unfinished app. Apple rejects incomplete apps.',
  fix: 'Replace placeholder text with real content, and remove or hide features that aren\'t ready.',
  sources: ['project', 'ipa'],
  check(ctx) {
    return scanUi(ctx, /lorem ipsum|dolor sit amet|coming soon|under construction|placeholder text|sample text|\bTBD\b|\[insert [^\]]+\]/i).map<Out>((h) => ({
      severity: /coming soon|under construction/i.test(h.match) ? 'warning' : 'blocker',
      message: `"${truncate(h.context, 90)}"`,
      location: { file: h.file, line: h.line },
    }));
  },
});

export const betaContent = defineRule({
  id: 'content-beta',
  title: 'The app calls itself a beta, test or demo version',
  category: 'content',
  severity: 'blocker',
  guideline: '2.2',
  why: 'Beta, demo and trial-only builds belong in TestFlight. An App Store build that says "beta" or mentions TestFlight is rejected.',
  fix: 'Remove "beta", "TestFlight", "test build" and "demo version" wording from the app and its listing.',
  sources: ['project', 'ipa'],
  check(ctx) {
    return scanUi(ctx, /\b(beta (version|build|release|app)|public beta|this is a beta|testflight|test build|demo version|trial version only)\b/i).map<Out>((h) => ({
      severity: 'blocker',
      message: `"${truncate(h.context, 90)}"`,
      location: { file: h.file, line: h.line },
    }));
  },
});

export const otherPlatforms = defineRule({
  id: 'content-other-platforms',
  title: 'Mentions Android or Google Play',
  category: 'content',
  severity: 'warning',
  guideline: '2.3.10',
  why: 'Apps and their metadata shouldn\'t mention other mobile platforms (Android, Google Play) unless it\'s essential, e.g. cross-play.',
  fix: 'Remove Android / Google Play wording from iOS UI strings, or make it platform-specific.',
  sources: ['project', 'ipa'],
  check(ctx) {
    // Platform.OS checks and the like aren't user-visible: only flag phrases.
    return scanUi(ctx, /\b(google play|play store|available on android|download (it )?(on|for) android|android (app|users|version))\b/i, 3).map<Out>((h) => ({
      severity: 'warning',
      message: `"${truncate(h.context, 90)}"`,
      location: { file: h.file, line: h.line },
    }));
  },
});

/** Addresses libraries ship for their own dev tools (Metro, React DevTools, Sentry Spotlight, Expo, Flutter). */
const LIBRARY_DEV_DEFAULTS = /:(8081|8082|8097|8969|19000|19001|19002|19006|9090|9229|5037|8888)\b|localhost\/(symbolicate|status|message|debugger-ui|inspector|json|hot|logs|events)|\/stream\b|\.local$/;

const DEV_URL = /\b(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0|10\.0\.2\.2|192\.168\.\d+\.\d+|[\w-]+\.ngrok(-free)?\.(io|app)|[\w-]+\.loca\.lt|[\w.-]*\.local)(:\d+)?(\/[\w/.-]*)?/;

export const devUrls = defineRule({
  id: 'debug-urls',
  title: 'Development server addresses in the app',
  category: 'content',
  severity: 'warning',
  guideline: '2.1',
  why: 'A release build that talks to localhost, a LAN address or a tunnel won\'t work for the reviewer: screens fail to load and the app is rejected as broken.',
  fix: 'Point release builds at production (build-time env vars, Xcode configurations, --dart-define). Keep dev URLs behind DEBUG / __DEV__ / kDebugMode checks.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const out: Out[] = [];
    if (ctx.ipa) {
      // Compiled bundles run strings together, so only full URLs (scheme + host + port) count, like an API base URL.
      const g = /https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+|[\w-]+\.ngrok(-free)?\.(io|app)|[\w-]+\.loca\.lt):\d{2,5}(\/[\w/.-]*)?/g;
      const seen = new Set<string>();
      for (const m of ctx.ipa.strings.matchAll(g)) {
        const url = m[0];
        if (LIBRARY_DEV_DEFAULTS.test(url) || /apple|example|mozilla|w3\.org/i.test(url) || seen.has(url)) continue;
        seen.add(url);
        // With the source at hand, a URL that isn't in the app's own code came from a library default.
        if (ctx.source && !ctx.source.has(new RegExp(url.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')))) continue;
        out.push({ severity: 'warning', message: `The built app contains "${url}". If it's your API, release builds can't reach it.`, location: { file: `${ctx.ipa.appName} (compiled)` } });
        if (out.length >= 3) break;
      }
      return out;
    }
    if (!ctx.source) return skip('Needs project or .ipa');
    for (const m of ctx.source.search(new RegExp(`['"\`]${DEV_URL.source}`), ['swift', 'objc', 'js', 'dart', 'kotlin', 'csharp'], 20)) {
      const text = ctx.source.read(m.file);
      const lines = text.split('\n');
      const around = lines.slice(Math.max(0, m.line - 4), m.line).join('\n');
      if (/__DEV__|#if DEBUG|kDebugMode|isDevelopment|process\.env\.\w+\s*(\?\?|\|\|)|import\.meta\.env|NODE_ENV|Debug\b/.test(around + lines[m.line - 1])) continue;
      if (/(test|spec|mock|stories|e2e)/i.test(m.file)) continue;
      out.push({ severity: 'warning', message: `"${truncate(m.match.replace(/^['"`]/, ''), 60)}" isn't behind a debug check. Make sure release builds don't use it.`, location: loc(m) });
      if (out.length >= 5) break;
    }
    return out;
  },
});

const UGC = {
  npm: ['stream-chat-react-native', 'stream-chat-expo', '@sendbird/uikit-react-native', 'react-native-gifted-chat', '@cometchat/chat-uikit-react-native', 'getstream'],
  pub: ['stream_chat_flutter', 'sendbird_chat_sdk', 'flutter_chat_ui', 'dash_chat_2'],
  pods: [/^StreamChat/, /^SendbirdChat/, 'MessageKit', 'ExyteChat'],
};

export const ugcSafety = defineRule({
  id: 'ugc-moderation',
  title: 'User-generated content without report and block',
  category: 'safety',
  severity: 'warning',
  guideline: '1.2',
  why: 'Apps where people post content others can see (chat, comments, profiles, uploads) must filter objectionable content, let users report it and block abusive users, and publish contact details. Reviewers test for these.',
  fix: 'Add "Report" on every post, comment and profile, "Block user", a way to act on reports within 24 hours, and terms that forbid objectionable content (agreed at sign-up).',
  sources: ['project'],
  check(ctx) {
    if (!ctx.source) return skip('Needs project source');
    const sdk = dependency(ctx, UGC);
    const code = find(ctx, anyCode(/\b(createPost|addComment|postComment|sendMessage|uploadPost|createThread|newPost|submitPost|publishPost)\b|collection\(['"](posts|comments|messages|chats)['"]\)/));
    if (!sdk && !code) return [];
    const report = find(ctx, anyCode(/\breport(Post|User|Content|Comment|Message|Abuse)?\b.{0,20}(abuse|post|user|content|comment)|reportContent|flagContent|"Report"|'Report'/i));
    const block = find(ctx, anyCode(/block(ed)?[\s_-]*(user|account)|blockUser|"Block"|'Block'/i));
    const missing = [!report && 'reporting', !block && 'blocking'].filter(Boolean);
    if (!missing.length) return [];
    return [{ severity: 'warning', message: `Users can post content (${sdk ?? code!.match}) but the app has no ${missing.join(' or ')}.`, location: loc(code) }];
  },
});

export const webWrapper = defineRule({
  id: 'minimum-functionality-webview',
  title: 'The app may be a website in a wrapper',
  category: 'design',
  severity: 'warning',
  guideline: '4.2',
  why: 'Apps that are mostly a web view of an existing website, without native features, are rejected for minimum functionality.',
  fix: 'Add things a website can\'t do: offline use, push notifications, native navigation, device features (camera, widgets, Sign in with Apple, Wallet). Describe them in the review notes.',
  sources: ['project'],
  check(ctx) {
    if (!ctx.source) return skip('Needs project source');
    const code = ctx.source.filesFor(['swift', 'objc', 'js', 'dart', 'kotlin', 'csharp']);
    const web = find(ctx, { swift: /WKWebView|SFSafariViewController/, js: /<WebView[\s\S]{0,200}source=\{\{\s*uri:\s*['"]https?:/, dart: /WebView\(|InAppWebView\(|WebViewWidget/ });
    if (!web) return [];
    if (ctx.project?.frameworks.includes('capacitor') || ctx.project?.frameworks.includes('cordova')) {
      const native = Object.keys(ctx.project.npm).filter((d) => /^@capacitor\/(push-notifications|camera|geolocation|local-notifications|haptics|share|filesystem)|^cordova-plugin-/.test(d));
      if (native.length < 2) return [{ severity: 'warning', message: `A ${ctx.project.frameworks.includes('capacitor') ? 'Capacitor' : 'Cordova'} app with few native plugins (${native.join(', ') || 'none'}). Make sure it does more than the website.` }];
      return [];
    }
    if (code.length > 25) return [];
    return [{ severity: 'warning', message: `The app is small (${code.length} source files) and shows a web view (\`${web.match}\`). Make sure it offers more than the website.`, location: loc(web) }];
  },
});

export const emergencyClaims = defineRule({
  id: 'emergency-features',
  title: 'Emergency or safety feature without pointing to emergency services',
  category: 'safety',
  severity: 'warning',
  guideline: '1.4 / 5.1.1',
  why: 'Panic buttons, SOS and personal safety features must not suggest they replace emergency services. Reviewers expect clear wording to call 911 / 999 / 112, and they test what happens offline.',
  fix: 'Next to the feature say "In an emergency, call 999" (or the local number), offer a Call button, handle failures visibly, and explain the feature in the review notes. If it\'s not ready, ship it in a later update instead of hiding it behind a flag.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const hits = scanUi(ctx, /\b(panic button|sos alert|emergency (alert|button|mode)|send (an )?sos|personal alarm)\b/i, 1);
    if (!hits.length) return [];
    const ok = scanUi(ctx, /\b(call|dial|phone) (911|999|112|000|emergency services)\b|emergency services/i, 1);
    return ok.length ? [] : [{ severity: 'warning', message: `Has "${hits[0].match}" but nothing tells people to call emergency services.`, location: { file: hits[0].file, line: hits[0].line } }];
  },
});

export const hiddenFeatures = defineRule({
  id: 'remote-feature-flags',
  title: 'Remote feature flags',
  category: 'content',
  severity: 'info',
  guideline: '2.3.1',
  why: 'Features hidden from the reviewer and switched on later count as hidden features, which can get the developer account terminated. Flags for gradual rollouts of reviewed features are fine.',
  fix: 'Turn on, during review, every feature users will get, and describe it in the review notes. Ship unfinished features in a later version instead.',
  sources: ['project'],
  check(ctx) {
    const sdk = dependency(ctx, {
      npm: ['@react-native-firebase/remote-config', 'launchdarkly-react-native-client-sdk', '@launchdarkly/react-native-client-sdk', 'statsig-react-native', '@statsig/react-native-bindings', 'configcat-js', 'react-native-config-cat', 'posthog-react-native', 'flagsmith', '@growthbook/growthbook-react', 'unleash-proxy-client'],
      pub: ['firebase_remote_config', 'launchdarkly_flutter_client_sdk', 'statsig', 'flagsmith', 'growthbook_sdk_flutter', 'unleash_proxy_client_flutter'],
      pods: ['FirebaseRemoteConfig', 'LaunchDarkly', 'Statsig', 'ConfigCat', 'Flagsmith'],
    });
    const code = find(ctx, anyCode(/useFeatureFlag|isFeatureEnabled|featureFlag\(|getFeatureFlag|remoteConfig\(\)\.getValue|RemoteConfig\.remoteConfig\(\)/));
    if (!sdk && !code) return [];
    return [{ severity: 'info', message: `Uses remote flags (${sdk ?? code!.match}). Have every user-facing feature switched on during review.`, location: loc(code) }];
  },
});

export const contentRules = [placeholderContent, betaContent, otherPlatforms, devUrls, ugcSafety, webWrapper, emergencyClaims, hiddenFeatures];
