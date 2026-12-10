import { anyCode, ascLoc, defineRule, dependency, entitlements, find, loc, skip, type Patterns } from './helpers.js';

/** Signs of the app creating accounts, across frameworks and common auth providers. */
export const SIGN_UP: Patterns = {
  swift: /createUser\(withEmail|Auth\.auth\(\)\.createUser|signUp\(|\bregister(User|Account)\b|"(Create|Sign up for) (an |your )?account"|"Sign up"/,
  objc: /createUserWithEmail|signUp/,
  js: /createUserWithEmailAndPassword|auth\(\)\.createUser|supabase\.auth\.signUp|\.signUp\(|Auth\.signUp|registerUser|['">]\s*(Create (an |your )?account|Sign up|Register)\s*['"<]/i,
  dart: /createUserWithEmailAndPassword|auth\.signUp|signUp\(|['"](Create (an |your )?account|Sign up|Register)['"]/i,
  kotlin: /createUserWithEmailAndPassword|signUp\(/,
  csharp: /CreateUserWithEmailAndPassword|SignUp/,
  html: /(Create (an |your )?account|Sign up)/i,
  binary: /createUserWithEmail|Create an account|Create account|Sign up/,
};

const SIGN_IN: Patterns = {
  ...SIGN_UP,
  swift: /signIn\(|login\(|Auth\.auth\(\)\.signIn|"(Sign in|Log in)"/,
  js: /signInWith|\.signIn\(|login\(|['">]\s*(Sign in|Log in)\s*['"<]/i,
  dart: /signInWith|signIn\(|login\(|['"](Sign in|Log in)['"]/i,
  binary: /signInWith|Sign in|Log in/,
};

const DELETE_ACCOUNT: Patterns = {
  ...anyCode(/delete[\s_-]*(my[\s_-]*)?(account|profile|user)|remove[\s_-]*account|close[\s_-]*(my[\s_-]*)?account|deactivate[\s_-]*account|deleteUser|user\.delete\(|currentUser[!?]?\.delete|auth\.admin\.deleteUser|DELETE\s+\/(v\d\/)?(me|users?\/me|account)/i),
  strings: /delete[\s_-]*(your|my)?[\s_-]*account/i,
  binary: /delete[\s_-]*(your|my)?[\s_-]*account|deleteAccount|deleteUser/i,
};

export const SIWA: Patterns = {
  swift: /ASAuthorizationAppleIDProvider|SignInWithAppleButton/,
  objc: /ASAuthorizationAppleIDProvider/,
  js: /expo-apple-authentication|@invertase\/react-native-apple-authentication|react-native-apple-authentication|@capacitor-community\/apple-sign-in|signInAsync\(\{\s*requestedScopes/,
  dart: /package:sign_in_with_apple\/|SignInWithApple\./,
  csharp: /AppleSignInAuthenticator/,
  binary: /\bASAuthorizationAppleIDProvider\b/,
};

const THIRD_PARTY_LOGIN = {
  npm: ['@react-native-google-signin/google-signin', 'react-native-fbsdk-next', 'react-native-fbsdk', 'expo-facebook', '@codetrix-studio/capacitor-google-auth', '@capacitor-firebase/authentication', 'react-native-login-with-amazon'],
  pub: ['google_sign_in', 'flutter_facebook_auth', 'flutter_login_facebook', 'twitter_login', 'flutter_web_auth', 'flutter_appauth'],
  pods: ['GoogleSignIn', 'FBSDKLoginKit', 'LineSDKSwift', 'TwitterKit', 'MSAL'],
  frameworks: /^(GoogleSignIn|FBSDKLoginKit|LineSDK|MSAL)$/,
};

const SOCIAL_CODE: Patterns = {
  js: /GoogleAuthProvider|FacebookAuthProvider|Google\.useAuthRequest|Facebook\.useAuthRequest|signInWithOAuth\(\{\s*provider:\s*['"](google|facebook|twitter|github|discord|linkedin)/,
  dart: /GoogleAuthProvider|FacebookAuth\.instance|signInWithOAuth\(\s*OAuthProvider\.(google|facebook)/,
  swift: /GIDSignIn|LoginManager\(\)\.logIn|GoogleAuthProvider/,
};

export const accountDeletion = defineRule({
  id: 'account-deletion',
  title: 'Account sign-up without in-app account deletion',
  category: 'accounts',
  severity: 'blocker',
  guideline: '5.1.1(v)',
  why: 'Any app that lets people create an account must let them start deleting it from inside the app. A link to email support or a website form is not enough (except for highly regulated industries).',
  fix: 'Add "Delete account" in settings: confirm, delete the account and its data on your server (or start deletion), then sign out. If you use Sign in with Apple, revoke the token too.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const up = find(ctx, SIGN_UP);
    if (!up) return [];
    const del = find(ctx, DELETE_ACCOUNT);
    if (del) return [];
    return [{ severity: 'blocker', message: `The app creates accounts (\`${up.match}\`) but there's no way to delete one from the app.`, location: loc(up) }];
  },
});

export const signInWithApple = defineRule({
  id: 'sign-in-with-apple',
  title: 'Third-party login without Sign in with Apple (or an equivalent)',
  category: 'accounts',
  severity: 'blocker',
  guideline: '4.8',
  why: 'Apps that offer Google, Facebook or other third-party login must also offer a login that limits data to name and email, lets people hide their email, and doesn\'t track them. Sign in with Apple meets all three.',
  fix: 'Add Sign in with Apple next to the other login buttons, with the same prominence. Exempt: logins only with your own accounts, education or enterprise accounts, government ID, or a client for a specific third-party service.',
  sources: ['project', 'ipa'],
  check(ctx) {
    if (ctx.config.app.companyAccountsOnly) return skip('Config says login is company accounts only');
    const social = dependency(ctx, THIRD_PARTY_LOGIN) ?? find(ctx, SOCIAL_CODE)?.match;
    if (!social) return [];
    if (find(ctx, SIWA)) return [];
    return [{ severity: 'blocker', message: `Third-party login (${social}) without Sign in with Apple.` }];
  },
});

export const siwaEntitlement = defineRule({
  id: 'sign-in-with-apple-entitlement',
  title: 'Sign in with Apple without its entitlement',
  category: 'accounts',
  severity: 'blocker',
  guideline: '2.1',
  why: 'Without the com.apple.developer.applesignin entitlement the Apple button fails with an error, and the reviewer will try it.',
  fix: 'Enable the Sign In with Apple capability on the App ID and target (Expo: ios.usesAppleSignIn = true), then rebuild with a fresh provisioning profile.',
  sources: ['project', 'ipa'],
  check(ctx) {
    const m = find(ctx, SIWA);
    if (!m) return [];
    const ent = entitlements(ctx);
    if (ent['com.apple.developer.applesignin'] || ctx.plist?.values.__usesAppleSignIn) return [];
    return [{ severity: 'blocker', message: 'The app offers Sign in with Apple but the build has no com.apple.developer.applesignin entitlement.', location: loc(m) }];
  },
});

export const siwaRevoke = defineRule({
  id: 'sign-in-with-apple-revoke',
  title: 'Account deletion doesn\'t revoke Sign in with Apple',
  category: 'accounts',
  severity: 'warning',
  guideline: '5.1.1(v)',
  why: 'Apple requires apps with Sign in with Apple to revoke the user\'s Apple token (REST endpoint /auth/revoke) when they delete their account, so the app disappears from their Apple ID settings.',
  fix: 'Send the authorizationCode from the Apple credential to your server, exchange it at https://appleid.apple.com/auth/token for a refresh token, keep it, and call /auth/revoke with it when the account is deleted. Firebase: use revokeAccessToken / revokeTokenWithAuthorizationCode.',
  sources: ['project'],
  check(ctx) {
    if (!ctx.source) return skip('Needs project source');
    if (!find(ctx, SIWA) || !find(ctx, DELETE_ACCOUNT)) return [];
    const REVOKE = /appleid\.apple\.com\/auth\/revoke|revokeTokenWithAuthorizationCode|revokeAccessToken|revoke_apple|revokeApple|apple.*revoke/i;
    // The revoke usually lives on the server, anywhere in the repo.
    const revoke = ctx.source.first(REVOKE, undefined, 'repo');
    const config = ctx.source.first(/appleid\.apple\.com\/auth\/revoke|auth\/revoke/, ['config'], 'repo');
    if (revoke || config) return [];
    return [{ severity: 'warning', message: 'Sign in with Apple and account deletion are both present, but nothing revokes the Apple token. If your backend does it, ignore this rule for the repo.' }];
  },
});

export const demoAccount = defineRule({
  id: 'review-demo-account',
  title: 'Login required but no demo account for App Review',
  category: 'accounts',
  severity: 'blocker',
  guideline: '2.1',
  why: 'Reviewers must be able to see everything behind a login. Without working demo credentials (or a demo mode) the app is rejected as incomplete. SMS-code logins need a number that accepts a fixed code, since reviewers can\'t receive texts.',
  fix: 'In App Store Connect > App Review Information, tick "Sign-in required" and give a working account. For phone or email-code logins, set up a review number with a fixed code and explain it in the notes. Make sure it works against production.',
  sources: ['asc'],
  check(ctx) {
    if (!ctx.asc) return skip('Needs App Store Connect');
    const login = ctx.source || ctx.ipa ? find(ctx, SIGN_IN) : undefined;
    if (!login) return skip('No login found in the app');
    const r = ctx.asc.review;
    if (r?.demoAccountRequired && r.demoAccountName && r.demoAccountPassword) return [];
    if (r?.notes && /(demo|test|review)[\s\S]{0,60}(account|login|number|code|user)/i.test(r.notes)) return [];
    return [{ severity: 'blocker', message: 'The app has a login, but App Review Information has no demo account or login instructions.', location: ascLoc('App Store > iOS App > App Review Information') }];
  },
});

export const accountRules = [accountDeletion, signInWithApple, siwaEntitlement, siwaRevoke, demoAccount];
