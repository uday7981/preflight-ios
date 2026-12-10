import type { Finding } from '../types.js';
import { ascLoc, defineRule, dependency, plist, skip, truncate } from './helpers.js';

type Out = Omit<Finding, 'rule' | 'title' | 'guideline'>;
const needAsc = 'Needs App Store Connect (--asc or ASC_* env vars)';

export const listingComplete = defineRule({
  id: 'listing-complete',
  title: 'App Store listing is incomplete',
  category: 'metadata',
  severity: 'blocker',
  guideline: '2.3',
  why: 'Every localisation needs a description, keywords and a support URL, within Apple\'s length limits, before you can submit.',
  fix: 'Fill them in under Distribution > iOS App for each language.',
  sources: ['asc'],
  check(ctx) {
    const a = ctx.asc;
    if (!a) return skip(needAsc);
    if (!a.localizations.length) return [{ severity: 'blocker', message: 'The version has no localisations.', location: ascLoc('Distribution > iOS App') }];
    const out: Out[] = [];
    for (const l of a.localizations) {
      const where = ascLoc(`Distribution > iOS App > ${l.locale}`);
      if (!l.description?.trim()) out.push({ severity: 'blocker', message: `${l.locale}: no description.`, location: where });
      else if (l.description.length > 4000) out.push({ severity: 'blocker', message: `${l.locale}: description is ${l.description.length} characters (max 4000).`, location: where });
      if (!l.keywords?.trim()) out.push({ severity: 'blocker', message: `${l.locale}: no keywords.`, location: where });
      else if (l.keywords.length > 100) out.push({ severity: 'blocker', message: `${l.locale}: keywords are ${l.keywords.length} characters (max 100).`, location: where });
      if (!l.supportUrl) out.push({ severity: 'blocker', message: `${l.locale}: no support URL.`, location: where });
      if (l.promotionalText && l.promotionalText.length > 170) out.push({ severity: 'blocker', message: `${l.locale}: promotional text is over 170 characters.`, location: where });
      if (!a.firstVersion && !l.whatsNew?.trim()) out.push({ severity: 'blocker', message: `${l.locale}: "What's New" is empty (required for updates).`, location: where });
    }
    return out;
  },
});

const IPHONE_SETS = ['APP_IPHONE_67', 'APP_IPHONE_65', 'APP_IPHONE_69'];
const IPAD_SETS = ['APP_IPAD_PRO_3GEN_129', 'APP_IPAD_PRO_129', 'APP_IPAD_13'];

export const screenshots = defineRule({
  id: 'screenshots',
  title: 'Required screenshots missing',
  category: 'metadata',
  severity: 'blocker',
  guideline: '2.3.3',
  why: 'Each localisation needs 1 to 10 screenshots for the largest iPhone size (6.9" or 6.5"), and for 13" iPad if the app runs on iPad. Screenshots must show the app in use, not just splash or login screens.',
  fix: 'Upload screenshots taken on a 6.9" simulator (1320×2868 or 1290×2796) and, for iPad apps, a 13" iPad (2064×2752). Show the main features, not the sign-in screen.',
  sources: ['asc'],
  check(ctx) {
    const a = ctx.asc;
    if (!a) return skip(needAsc);
    const ipad = ((ctx.ipa?.info.UIDeviceFamily ?? plist(ctx, 'UIDeviceFamily') ?? [1]) as number[]).map(Number).includes(2);
    const out: Out[] = [];
    for (const l of a.localizations) {
      const where = ascLoc(`Distribution > iOS App > ${l.locale} > Previews and Screenshots`);
      const iphone = l.screenshotSets.filter((s) => IPHONE_SETS.includes(s.displayType) && s.count > 0);
      if (!iphone.length) out.push({ severity: 'blocker', message: `${l.locale}: no 6.9" or 6.5" iPhone screenshots.`, location: where });
      if (ipad && !l.screenshotSets.some((s) => IPAD_SETS.includes(s.displayType) && s.count > 0)) out.push({ severity: 'blocker', message: `${l.locale}: the app runs on iPad but has no 13" iPad screenshots.`, location: where });
      for (const s of l.screenshotSets) if (s.failed) out.push({ severity: 'blocker', message: `${l.locale}: ${s.failed} ${s.displayType} screenshot(s) failed to process.`, location: where });
    }
    return out;
  },
});

const TRADEMARKS = /\b(apple|iphone|ipad|ios|ipados|app store|siri|facetime|imessage|airpods|apple watch|macos)\b/i;

export const appName = defineRule({
  id: 'app-name',
  title: 'App name or subtitle breaks Apple\'s rules',
  category: 'metadata',
  severity: 'warning',
  guideline: '2.3.7 / 5.2.5',
  why: 'Names and subtitles are limited to 30 characters, can\'t include Apple trademarks ("for iPhone"), prices, or keyword stuffing, and shouldn\'t impersonate other brands.',
  fix: 'Keep the name to your brand plus a short descriptor, under 30 characters; put feature words in keywords.',
  sources: ['asc'],
  check(ctx) {
    const info = ctx.asc?.appInfo;
    if (!info) return skip(needAsc);
    const out: Out[] = [];
    for (const l of info.localizations) {
      const where = ascLoc(`App Information > ${l.locale}`);
      for (const [field, v] of [['Name', l.name], ['Subtitle', l.subtitle]] as const) {
        if (!v) continue;
        if (v.length > 30) out.push({ severity: 'blocker', message: `${l.locale} ${field} is ${v.length} characters (max 30).`, location: where });
        const tm = TRADEMARKS.exec(v);
        if (tm) out.push({ severity: 'warning', message: `${l.locale} ${field} "${v}" uses the Apple trademark "${tm[0]}".`, location: where });
        if (/\b(free|sale|\d+% off|\$\d|£\d|€\d|#1|best)\b/i.test(v)) out.push({ severity: 'warning', message: `${l.locale} ${field} "${v}" mentions price or ranking.`, location: where });
        if ((v.match(/,|\||-/g) ?? []).length >= 3) out.push({ severity: 'warning', message: `${l.locale} ${field} "${v}" looks like a keyword list.`, location: where });
      }
    }
    return out;
  },
});

export const metadataContent = defineRule({
  id: 'metadata-content',
  title: 'Listing text mentions beta, other platforms or placeholders',
  category: 'metadata',
  severity: 'blocker',
  guideline: '2.3.1 / 2.3.10',
  why: 'Metadata can\'t mention other platforms, beta or test status, placeholder text, or Apple products in a misleading way.',
  fix: 'Edit the description, keywords and promotional text.',
  sources: ['asc'],
  check(ctx) {
    const a = ctx.asc;
    if (!a) return skip(needAsc);
    const out: Out[] = [];
    const checks: [RegExp, string, 'blocker' | 'warning'][] = [
      [/\b(android|google play|play store|windows phone)\b/i, 'mentions another platform', 'blocker'],
      [/\b(beta|test build|testflight|demo version)\b/i, 'calls the app a beta or test', 'blocker'],
      [/lorem ipsum|coming soon|\[(insert|tbd|todo)[^\]]*\]|\bTBD\b/i, 'has placeholder text', 'blocker'],
      [/\b(free for a limited time|today only|price drop|\d+% off)\b/i, 'has time-limited price claims', 'warning'],
    ];
    for (const l of a.localizations) {
      for (const [field, v] of [['description', l.description], ['keywords', l.keywords], ['promotional text', l.promotionalText], ["what's new", l.whatsNew]] as const) {
        if (!v) continue;
        for (const [re, what, sev] of checks) {
          const m = re.exec(v);
          if (m) out.push({ severity: sev, message: `${l.locale} ${field} ${what}: "…${truncate(v.slice(Math.max(0, m.index - 20), m.index + 40), 70)}…"`, location: ascLoc(`Distribution > iOS App > ${l.locale}`) });
        }
      }
      const names = new Set(ctx.asc!.appInfo?.localizations.map((x) => x.name?.toLowerCase()));
      const kw = (l.keywords ?? '').split(',').map((k) => k.trim().toLowerCase()).filter(Boolean);
      const dup = kw.filter((k) => names.has(k));
      if (dup.length) out.push({ severity: 'info', message: `${l.locale} keywords repeat the app name (${dup.join(', ')}); it's already indexed.`, location: ascLoc(`Distribution > iOS App > ${l.locale}`) });
    }
    return out;
  },
});

export const appInformation = defineRule({
  id: 'app-information',
  title: 'App Information is incomplete',
  category: 'metadata',
  severity: 'blocker',
  guideline: '5.1.1(i) / 2.3',
  why: 'Submission needs a privacy policy URL, a primary category, a completed age rating questionnaire, copyright, a content rights answer, a price and at least one country.',
  fix: 'Complete App Information, Pricing and Availability, and the version\'s copyright field.',
  sources: ['asc'],
  check(ctx) {
    const a = ctx.asc;
    if (!a) return skip(needAsc);
    const out: Out[] = [];
    const info = a.appInfo;
    if (info) {
      for (const l of info.localizations) if (!l.privacyPolicyUrl) out.push({ severity: 'blocker', message: `${l.locale}: no privacy policy URL.`, location: ascLoc('App Privacy > Privacy Policy URL') });
      if (!info.primaryCategory) out.push({ severity: 'blocker', message: 'No primary category.', location: ascLoc('App Information > Category') });
      if (!info.ageDeclarationComplete) out.push({ severity: 'blocker', message: 'The age rating questionnaire is not complete.', location: ascLoc('App Information > Age Rating') });
    }
    if (!a.version?.copyright) out.push({ severity: 'blocker', message: 'No copyright on the version.', location: ascLoc('Distribution > iOS App > Copyright') });
    if (!a.app.contentRightsDeclaration) out.push({ severity: 'blocker', message: 'Content rights (third-party content) not answered.', location: ascLoc('App Information > Content Rights') });
    if (!a.hasPrice) out.push({ severity: 'blocker', message: 'No price set (choose Free or a price).', location: ascLoc('Pricing and Availability') });
    if (!a.territories.length) out.push({ severity: 'blocker', message: 'Not available in any country.', location: ascLoc('Pricing and Availability > App Availability') });
    return out;
  },
});

export const reviewContact = defineRule({
  id: 'review-contact',
  title: 'App Review contact details missing',
  category: 'metadata',
  severity: 'blocker',
  guideline: '2.1',
  why: 'Apple needs a name, phone number and email to reach you during review, and notes explaining anything non-obvious (logins, hardware, regional features, payments).',
  fix: 'Fill in App Review Information. In the notes, explain how to reach every feature, how payments work, and anything that only works in certain regions.',
  sources: ['asc'],
  check(ctx) {
    const a = ctx.asc;
    if (!a?.version) return skip(needAsc);
    const r = a.review;
    const where = ascLoc('Distribution > iOS App > App Review Information');
    if (!r) return [{ severity: 'blocker', message: 'No App Review Information yet.', location: where }];
    const missing = [['first name', r.contactFirstName], ['last name', r.contactLastName], ['phone', r.contactPhone], ['email', r.contactEmail]].filter(([, v]) => !v).map(([k]) => k);
    const out: Out[] = missing.length ? [{ severity: 'blocker', message: `Missing contact ${missing.join(', ')}.`, location: where }] : [];
    if (!r.notes || r.notes.trim().length < 40) out.push({ severity: 'warning', message: 'App Review notes are empty or very short. Notes that explain logins, payments and key features prevent most back-and-forth.', location: where });
    return out;
  },
});

const KIDS_UNSAFE = {
  npm: [/analytics/, /^@sentry/, /ads?$/, /admob/, 'react-native-fbsdk-next', 'posthog-react-native', '@segment/analytics-react-native', '@amplitude/analytics-react-native', 'mixpanel-react-native'],
  pub: ['firebase_analytics', 'google_mobile_ads', 'facebook_app_events', 'mixpanel_flutter', 'amplitude_flutter', 'posthog_flutter'],
  pods: ['FirebaseAnalytics', 'Google-Mobile-Ads-SDK', /^FBSDK/, 'Mixpanel', 'Amplitude', 'Segment'],
};

export const kidsCategory = defineRule({
  id: 'kids-category',
  title: 'Kids Category app with third-party analytics or ads',
  category: 'legal',
  severity: 'blocker',
  guideline: '1.3 / 5.1.4',
  why: 'Apps in the Kids Category can\'t include third-party analytics or advertising (with narrow exceptions), and need a parental gate before links, purchases or asking for permissions.',
  fix: 'Remove analytics and ad SDKs (or use only ones that send no identifiable data and are approved for kids), and add a parental gate in front of external links and purchases.',
  sources: ['asc'],
  check(ctx) {
    if (!ctx.asc?.appInfo) return skip(needAsc);
    if (!ctx.asc.appInfo.kidsAgeBand) return [];
    const sdk = dependency(ctx, KIDS_UNSAFE);
    return sdk ? [{ severity: 'blocker', message: `In the Kids Category (${ctx.asc.appInfo.kidsAgeBand}) but includes ${sdk}.` }] : [];
  },
});

const REGULATED = new Set(['FINANCE', 'MEDICAL', 'HEALTH_AND_FITNESS']);

export const regulatedCategory = defineRule({
  id: 'regulated-seller',
  title: 'Regulated category: seller must be the responsible organisation',
  category: 'legal',
  severity: 'info',
  guideline: '5.1.1(ix) / 3.2.1',
  why: 'Banking, lending, crypto exchanges, insurance, healthcare and similar apps must be published by the regulated organisation itself, not an agency or individual.',
  fix: 'Publish from the company\'s own Apple Developer account, or be ready to show you\'re authorised.',
  sources: ['asc'],
  check(ctx) {
    const c = ctx.asc?.appInfo?.primaryCategory;
    if (!c) return skip(needAsc);
    return REGULATED.has(c) ? [{ severity: 'info', message: `Primary category is ${c}. If the app offers regulated services, the developer account must belong to the regulated company.` }] : [];
  },
});

export const metadataRules = [listingComplete, screenshots, appName, metadataContent, appInformation, reviewContact, kidsCategory, regulatedCategory];
