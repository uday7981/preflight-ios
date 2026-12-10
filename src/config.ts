import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Severity } from './types.js';

export interface Probe {
  /** Shown in the report, e.g. "Demo login works". */
  name: string;
  method?: string;
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
  /** Defaults to any 2xx. */
  expectStatus?: number;
  /** A string the response body must contain. */
  expectBody?: string;
}

export interface Config {
  /** Rule ids to skip entirely. */
  ignore: string[];
  /** Change a rule's severity, e.g. { "content-other-platforms": "info" }. */
  severity: Record<string, Severity>;
  /** Folders inside the project to leave out of source checks. */
  sourceIgnore: string[];
  /** Run `expo config --type introspect` for Expo projects (default true). */
  expoIntrospect: boolean;
  urls: { privacy?: string; terms?: string; support?: string; marketing?: string };
  asc?: { keyId?: string; issuerId?: string; privateKey?: string; privateKeyPath?: string; appId?: string; bundleId?: string; version?: string };
  /** Facts preflight can't see, used to avoid false alarms. */
  app: {
    /** Payments in the app are for physical goods or real-world services (guideline 3.1.3(e)). */
    physicalGoodsOrServices?: boolean;
    /** The app is a "reader" app (3.1.3(a)) and has the External Link Account entitlement. */
    readerApp?: boolean;
    /** Login is only through a company's own accounts (4.8 exemption for enterprise / education). */
    companyAccountsOnly?: boolean;
  };
  /** Live HTTP checks to run, e.g. that the demo login still works. */
  probes: Probe[];
}

export const DEFAULT_CONFIG: Config = {
  ignore: [],
  severity: {},
  sourceIgnore: [],
  expoIntrospect: true,
  urls: {},
  app: {},
  probes: [],
};

export const CONFIG_FILES = ['preflight.config.json', '.preflightrc.json', '.preflightrc'];

export function loadConfig(root: string, explicit?: string): { config: Config; file?: string } {
  const file = explicit ?? CONFIG_FILES.map((f) => join(root, f)).find((f) => existsSync(f));
  let user: Partial<Config> = {};
  if (file) {
    try {
      user = JSON.parse(readFileSync(file, 'utf8'));
    } catch (e) {
      throw new Error(`Couldn't read ${file}: ${(e as Error).message}`);
    }
  }
  const config: Config = {
    ...DEFAULT_CONFIG,
    ...user,
    urls: { ...DEFAULT_CONFIG.urls, ...user.urls },
    app: { ...DEFAULT_CONFIG.app, ...user.app },
    severity: { ...user.severity },
  };
  const env = process.env;
  const asc = { ...user.asc };
  asc.keyId ??= env.ASC_KEY_ID ?? env.APP_STORE_CONNECT_API_KEY_ID;
  asc.issuerId ??= env.ASC_ISSUER_ID ?? env.APP_STORE_CONNECT_API_ISSUER_ID;
  asc.privateKey ??= env.ASC_PRIVATE_KEY ?? env.APP_STORE_CONNECT_API_KEY;
  asc.privateKeyPath ??= env.ASC_PRIVATE_KEY_PATH ?? env.APP_STORE_CONNECT_API_KEY_PATH;
  asc.appId ??= env.ASC_APP_ID;
  if (Object.values(asc).some(Boolean)) config.asc = asc;
  return { config, file };
}

export const SAMPLE_CONFIG = {
  $schema: 'https://raw.githubusercontent.com/uday7981/preflight-ios/main/schema.json',
  ignore: [],
  severity: {},
  urls: { privacy: 'https://example.com/privacy', terms: 'https://example.com/terms', support: 'https://example.com/support' },
  app: { physicalGoodsOrServices: false },
  asc: { keyId: 'ABC123DEFG', issuerId: '00000000-0000-0000-0000-000000000000', privateKeyPath: './AuthKey_ABC123DEFG.p8', appId: '1234567890' },
  probes: [{ name: 'Demo login works', method: 'POST', url: 'https://api.example.com/auth/login', body: { username: 'review@example.com', password: '••••' }, expectStatus: 200 }],
};
