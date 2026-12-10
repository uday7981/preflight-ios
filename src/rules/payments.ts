import { anyCode, ascLoc, defineRule, dependency, entitlements, find, findAll, loc, skip, uiText, type Patterns } from './helpers.js';

/** In-app purchase through Apple, in each framework and the popular wrappers. */
export const STOREKIT: Patterns = {
  swift: /import StoreKit|Product\.products\(|SKProductsRequest|SKPaymentQueue|\.purchase\(\)|SubscriptionStoreView|ProductView\(|StoreView\(|Purchases\.shared|import RevenueCat/,
  objc: /SKProductsRequest|SKPaymentQueue|RCPurchases/,
  js: /from ['"](react-native-iap|expo-iap|react-native-purchases|@revenuecat\/purchases-capacitor|cordova-plugin-purchase|@adapty\/react-native|react-native-adapty|react-native-qonversion|expo-in-app-purchases)['"]/,
  dart: /package:(in_app_purchase|purchases_flutter|flutter_inapp_purchase|adapty_flutter|qonversion_flutter)\//,
  csharp: /Plugin\.InAppBilling|UnityEngine\.Purchasing/,
  binary: /\bSKPaymentQueue\b|\bStoreKit\b.*Product|RCPurchases|RevenueCat/,
};

const SUBSCRIPTION: Patterns = {
  swift: /subscriptionPeriod|\.autoRenewable|SubscriptionStoreView|Product\.SubscriptionInfo|isEligibleForIntroOffer|SKProductSubscriptionPeriod/,
  objc: /subscriptionPeriod|SKProductSubscriptionPeriod/,
  js: /getSubscriptions|requestSubscription|fetchProducts\(\{[^}]*type:\s*['"]subs|subscriptionPeriod|PACKAGE_TYPE\.(MONTHLY|ANNUAL|WEEKLY)|getOfferings|subscriptionGroupIdentifier/,
  dart: /subscriptionPeriod|getOfferings|PackageType\.(monthly|annual|weekly)|buyNonConsumable\(.*subscri/i,
  binary: /subscriptionPeriod|SKProductSubscriptionPeriod/,
};

const RESTORE: Patterns = {
  swift: /AppStore\.sync\(\)|restoreCompletedTransactions|restorePurchases|Transaction\.currentEntitlements|\.storeButton\(\.visible,\s*for:\s*\.restorePurchases/,
  objc: /restoreCompletedTransactions|restorePurchases/,
  js: /restorePurchases|getAvailablePurchases|restoreTransactions|Purchases\.restore|syncPurchases|store\.restorePurchases/,
  dart: /restorePurchases|restoreTransactions/,
  csharp: /RestorePurchases|RestoreTransactions/,
  binary: /restoreCompletedTransactions|restorePurchases|AppStore.*sync/,
};

/** Payment SDKs and checkout links that take money outside Apple. */
const EXTERNAL_PAYMENT = {
  npm: ['@stripe/stripe-react-native', 'react-native-paypal', 'react-native-braintree-dropin-ui', 'react-native-razorpay', '@paddle/paddle-js', 'react-native-square-in-app-payments', '@capacitor-community/stripe'],
  pub: ['flutter_stripe', 'stripe_payment', 'razorpay_flutter', 'flutter_braintree', 'flutter_paypal', 'pay', 'square_in_app_payments'],
  pods: [/^Stripe/, /^Braintree/, 'PayPalCheckout', 'razorpay-pod', /^SquareInAppPayments/, 'Adyen'],
  frameworks: /^(Stripe\w*|Braintree\w*|PayPalCheckout|Razorpay|Adyen\w*)$/,
};
const CHECKOUT_LINK = anyCode(/https?:\/\/(buy\.stripe\.com|checkout\.stripe\.com|paypal\.me|www\.paypal\.com\/(checkout|paypalme)|[\w.-]*lemonsqueezy\.com\/checkout|[\w.-]*gumroad\.com|checkout\.paddle\.com|pay\.gocardless\.com)/i);

/** Words that suggest digital goods or premium features rather than physical goods or services. */
const DIGITAL = /\b(go premium|premium (plan|features|membership|access)|pro (plan|version|features|membership)|upgrade to (pro|premium|plus)|unlock (all|premium|pro|full|unlimited)|remove ads|ad[- ]free|coins|gems|credits pack|subscribe to (unlock|access)|lifetime access|unlimited (access|usage|messages|generations))\b/i;

export const digitalGoodsOutsideIap = defineRule({
  id: 'iap-digital-goods-external',
  title: 'Digital content or features sold outside in-app purchase',
  category: 'payments',
  severity: 'blocker',
  guideline: '3.1.1',
  why: 'Unlocking features, subscriptions, premium content, coins or ad removal must use Apple\'s in-app purchase. Paying for physical goods or real-world services (3.1.3(e)), person-to-person services (3.1.3(d)) or reader-app content (3.1.3(a)) may use other payment methods. In the US, apps may link out to web purchases with the right entitlement, but must still also offer IAP elsewhere.',
  fix: 'Sell digital goods with StoreKit (or RevenueCat, react-native-iap, in_app_purchase). If your payments are for physical goods or services, set "app": { "physicalGoodsOrServices": true } in preflight.config.json and say so in the App Review notes.',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (ctx.config.app.physicalGoodsOrServices || ctx.config.app.readerApp) return skip('Config says payments are for physical goods / services or a reader app');
    const sdk = dependency(ctx, EXTERNAL_PAYMENT);
    const link = find(ctx, CHECKOUT_LINK);
    if (!sdk && !link) return [];
    const digital = uiText(ctx).map((t) => ({ t, m: DIGITAL.exec(t.text) })).find((x) => x.m);
    const iap = find(ctx, STOREKIT);
    const what = sdk ? `${sdk}` : `a checkout link (${link!.match})`;
    if (digital && !iap) {
      return [{ severity: 'blocker', message: `Takes payment with ${what} and the app talks about "${digital.m![0]}" (in ${digital.t.file}), with no in-app purchase. Digital features must be sold with IAP.`, location: link ? loc(link) : { file: digital.t.file } }];
    }
    return [
      {
        severity: digital ? 'warning' : 'info',
        message: `Takes payment outside Apple with ${what}. Fine for physical goods and real-world services (3.1.3(e)); not for digital content or features. Say which in the App Review notes.`,
        location: link ? loc(link) : undefined,
      },
    ];
  },
});

export const restorePurchases = defineRule({
  id: 'iap-restore-purchases',
  title: 'In-app purchases without a Restore Purchases option',
  category: 'payments',
  severity: 'blocker',
  guideline: '3.1.1',
  why: 'Apps selling non-consumables or subscriptions must give users a way to restore them (e.g. after reinstalling or on a new device). Reviewers look for a visible "Restore Purchases" button.',
  fix: 'Add a "Restore Purchases" button on the paywall and in settings that calls AppStore.sync() (StoreKit 2), restoreCompletedTransactions (StoreKit 1), Purchases.restorePurchases (RevenueCat) or your library\'s restore.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const iap = find(ctx, STOREKIT);
    if (!iap) return [];
    const onlyConsumables = ctx.asc?.products.length && ctx.asc.products.every((p) => p.type === 'CONSUMABLE');
    if (onlyConsumables) return skip('Only consumable products');
    if (find(ctx, RESTORE)) return [];
    if (find(ctx, { swift: /SubscriptionStoreView|StoreView\(/ })) return [];
    return [{ severity: 'blocker', message: 'The app sells in-app purchases but has no restore purchases action.', location: loc(iap) }];
  },
});

const TERMS_LINK = anyCode(/terms[\s_-]*(of[\s_-]*(use|service)|and[\s_-]*conditions)|\bEULA\b|termsOfUse|termsOfService|terms_of_use|\/terms\b|apple\.com\/legal\/internet-services\/itunes\/dev\/stdeula/i);
const PRIVACY_LINK = anyCode(/privacy[\s_-]*policy|privacyPolicy|privacy_policy|\/privacy\b/i);
const PRICE_DISPLAY = anyCode(/displayPrice|localizedPrice|priceString|\.price\b|priceFormatter|localizedPriceString|formattedPrice|priceLocale|product\.price/i);
const RENEW_WORDING = anyCode(/auto[\s-]*renew|renews (automatically|monthly|yearly|annually|weekly)|cancel (any ?time|at least 24)|until cancell?ed|subscription (automatically )?renews/i);

export const subscriptionDisclosures = defineRule({
  id: 'iap-subscription-disclosures',
  title: 'Subscription paywall is missing required information',
  category: 'payments',
  severity: 'blocker',
  guideline: '3.1.2',
  why: 'Before someone subscribes, the app must clearly show the title, length and price of the subscription (and price per unit if shown), plus working links to the Terms of Use (EULA) and Privacy Policy. Missing links are one of the most common subscription rejections.',
  fix: 'On the paywall show: price from StoreKit (displayPrice), period ("per month"), what\'s included, that it renews automatically until cancelled, and tappable "Terms of Use" and "Privacy Policy" links. Free trials must say what happens when they end.',
  sources: ['project'],
  check(ctx) {
    if (!ctx.source) return skip('Needs project source');
    const sub = find(ctx, SUBSCRIPTION) ?? (ctx.asc?.products.some((p) => p.type === 'AUTO_RENEWABLE') ? { file: 'App Store Connect', match: 'subscriptions' } : undefined);
    if (!sub) return [];
    const missing: string[] = [];
    if (!find(ctx, TERMS_LINK)) missing.push('Terms of Use (EULA) link');
    if (!find(ctx, PRIVACY_LINK)) missing.push('Privacy Policy link');
    if (!find(ctx, PRICE_DISPLAY)) missing.push('price from StoreKit');
    if (!find(ctx, RENEW_WORDING)) missing.push('auto-renewal wording ("renews automatically until cancelled")');
    if (!missing.length) return [];
    return [{ severity: missing.some((m) => m.includes('link')) ? 'blocker' : 'warning', message: `The app sells subscriptions, but the paywall code is missing: ${missing.join('; ')}.`, location: 'line' in sub ? loc(sub as { file: string; line: number }) : undefined }];
  },
});

export const subscriptionMetadataTerms = defineRule({
  id: 'iap-subscription-terms-metadata',
  title: 'Subscription app without Terms of Use in the App Store listing',
  category: 'payments',
  severity: 'blocker',
  guideline: '3.1.2',
  why: 'Apps with auto-renewing subscriptions must link the Terms of Use (EULA) in the App Store metadata too: either a link in the description or a custom EULA in App Store Connect. Apple\'s standard EULA counts if you link to it.',
  fix: 'Add a line to the description like "Terms of Use: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" (or your own terms URL), or add a custom EULA under App Information.',
  sources: ['asc'],
  check(ctx) {
    if (!ctx.asc) return skip('Needs App Store Connect');
    const subs = ctx.asc.products.filter((p) => p.type === 'AUTO_RENEWABLE');
    if (!subs.length) return [];
    if (ctx.asc.customEula) return [];
    const desc = ctx.asc.localizations.map((l) => l.description ?? '').join('\n');
    if (/terms of (use|service)|EULA|stdeula/i.test(desc) && /https?:\/\//.test(desc)) return [];
    return [{ severity: 'blocker', message: `${subs.length} subscription(s), but the description has no Terms of Use link and there's no custom EULA.`, location: ascLoc('Distribution > iOS App > Description') }];
  },
});

const BAD_STATES: Record<string, string> = {
  MISSING_METADATA: 'is missing metadata (name, price, review screenshot or description)',
  DEVELOPER_ACTION_NEEDED: 'needs changes before it can be reviewed',
  REJECTED: 'was rejected',
  DEVELOPER_REMOVED_FROM_SALE: 'is removed from sale',
};

export const iapProductState = defineRule({
  id: 'iap-products-ready',
  title: 'In-app purchases not ready for review',
  category: 'payments',
  severity: 'blocker',
  guideline: '2.1',
  why: 'New in-app purchases and subscriptions are reviewed with the app version. If one is missing metadata (often the review screenshot) or isn\'t added to the version, the reviewer can\'t buy it and rejects the app as incomplete.',
  fix: 'In App Store Connect open each product, add the missing pieces (localised name, price, review screenshot, review notes) until it shows "Ready to Submit", then select it in the version\'s "In-App Purchases and Subscriptions" section before submitting.',
  sources: ['asc'],
  check(ctx) {
    if (!ctx.asc) return skip('Needs App Store Connect');
    const out = ctx.asc.products
      .filter((p) => BAD_STATES[p.state])
      .map((p) => ({ severity: 'blocker' as const, message: `${p.type === 'AUTO_RENEWABLE' ? 'Subscription' : 'In-app purchase'} "${p.name}" (${p.productId}) ${BAD_STATES[p.state]}.`, location: ascLoc('Monetization > In-App Purchases / Subscriptions') }));
    const ready = ctx.asc.products.filter((p) => p.state === 'READY_TO_SUBMIT');
    if (ready.length)
      out.push({ severity: 'blocker' as const, message: `${ready.length} product(s) are "Ready to Submit" but not yet submitted: ${ready.map((p) => p.productId).join(', ')}. Add them to this version before you submit.`, location: ascLoc('Distribution > iOS App > In-App Purchases and Subscriptions') });
    return out;
  },
});

export const iapCodeWithoutProducts = defineRule({
  id: 'iap-code-without-products',
  title: 'In-app purchase code but no products in App Store Connect',
  category: 'payments',
  severity: 'blocker',
  guideline: '2.1',
  why: 'If the app shows a paywall or buy button but App Store Connect has no products, the reviewer sees an empty or broken store and rejects the app.',
  fix: 'Create the products in App Store Connect with the same product IDs the app requests, or remove the purchase UI from this version.',
  sources: ['asc'],
  check(ctx) {
    if (!ctx.asc) return skip('Needs App Store Connect');
    if (!ctx.source && !ctx.ipa) return skip('Needs the project or .ipa');
    const iap = find(ctx, STOREKIT);
    if (!iap || ctx.asc.products.length) return [];
    return [{ severity: 'blocker', message: 'The app uses in-app purchase but App Store Connect has no in-app purchases or subscriptions.', location: loc(iap) }];
  },
});

export const productIdsMatch = defineRule({
  id: 'iap-product-ids-match',
  title: 'App asks for product IDs that don\'t exist in App Store Connect',
  category: 'payments',
  severity: 'warning',
  guideline: '2.1',
  why: 'A typo in a product ID means StoreKit returns nothing and the paywall shows no prices: an instant rejection.',
  fix: 'Make the IDs in code match App Store Connect exactly (they are case-sensitive).',
  sources: ['asc', 'project'],
  check(ctx) {
    if (!ctx.asc || !ctx.source) return skip('Needs App Store Connect and project source');
    if (!ctx.asc.products.length) return [];
    const known = new Set(ctx.asc.products.map((p) => p.productId));
    const prefix = [...known][0].split('.').slice(0, -1).join('.');
    if (!prefix) return [];
    const re = new RegExp(`["'\`](${prefix.replace(/\./g, '\\.')}\\.[\\w.]+)["'\`]`);
    const seen = new Set<string>();
    return findAll(ctx, anyCode(re), 100)
      .map((m) => ({ m, id: re.exec(m.text)?.[1] }))
      .filter((x) => x.id && !known.has(x.id) && !seen.has(x.id) && seen.add(x.id))
      .map(({ m, id }) => ({ severity: 'warning' as const, message: `"${id}" isn't a product in App Store Connect.`, location: loc(m) }));
  },
});

export const applePayMerchant = defineRule({
  id: 'apple-pay-merchant',
  title: 'Apple Pay without a merchant ID entitlement',
  category: 'payments',
  severity: 'blocker',
  guideline: '2.1',
  why: 'Without com.apple.developer.in-app-payments the Apple Pay sheet fails to open.',
  fix: 'Create a Merchant ID, enable Apple Pay on the App ID, add the merchant ID to the target\'s entitlements and rebuild. Apple Pay may only be used for physical goods and services, not digital ones.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const m = find(ctx, { swift: /PKPaymentRequest|PKPaymentButton|PayWithApplePayButton/, objc: /PKPaymentRequest/, js: /isPlatformPaySupported|presentApplePay|confirmPlatformPayPayment|ApplePayButton/, dart: /ApplePayButton|applePay/i, binary: /\bPKPaymentRequest\b/ });
    if (!m) return [];
    if (entitlements(ctx)['com.apple.developer.in-app-payments']) return [];
    if (ctx.project?.frameworks.includes('expo') && !ctx.ipa) return skip('Expo sets the merchant entitlement from plugin config at build time; check the .ipa');
    return [{ severity: 'blocker', message: 'The app uses Apple Pay but the build has no com.apple.developer.in-app-payments entitlement.', location: loc(m) }];
  },
});

export const lootBoxOdds = defineRule({
  id: 'loot-box-odds',
  title: 'Random paid rewards without published odds',
  category: 'payments',
  severity: 'warning',
  guideline: '3.1.1',
  why: 'Apps offering loot boxes or other paid random items must show the odds of each item type before purchase.',
  fix: 'Show the odds for each reward tier on the purchase screen.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const m = find(ctx, anyCode(/loot\s*box|gacha|mystery (box|chest)|random (reward|drop)/i));
    if (!m) return [];
    if (find(ctx, anyCode(/\bodds\b|drop rate|probabilit(y|ies)/i))) return [];
    return [{ severity: 'warning', message: `Mentions "${m.match}" but nothing shows the odds.`, location: loc(m) }];
  },
});

export const paymentRules = [digitalGoodsOutsideIap, restorePurchases, subscriptionDisclosures, subscriptionMetadataTerms, iapProductState, iapCodeWithoutProducts, productIdsMatch, applePayMerchant, lootBoxOdds];
