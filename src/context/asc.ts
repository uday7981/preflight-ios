import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

export interface AscOptions {
  keyId: string;
  issuerId: string;
  /** The .p8 contents, or a path to it. */
  privateKey: string;
  appId?: string;
  bundleId?: string;
  /** Which App Store version to check, e.g. "1.2.0". Defaults to the one being prepared. */
  version?: string;
}

export interface AscScreenshotSet {
  displayType: string;
  count: number;
  failed: number;
}

export interface AscVersionLocalization {
  locale: string;
  description?: string;
  keywords?: string;
  supportUrl?: string;
  marketingUrl?: string;
  promotionalText?: string;
  whatsNew?: string;
  screenshotSets: AscScreenshotSet[];
}

export interface AscProduct {
  productId: string;
  name: string;
  state: string;
  type: string;
  group?: string;
}

export interface AscSnapshot {
  app: { id: string; name: string; bundleId: string; primaryLocale: string; contentRightsDeclaration?: string };
  version?: { id: string; versionString: string; state: string; copyright?: string; releaseType?: string };
  /** True when no earlier version was ever released. */
  firstVersion: boolean;
  build?: { number: string; version?: string; processingState: string; usesNonExemptEncryption?: boolean | null; expired?: boolean };
  /** Build numbers already uploaded for the version being checked. */
  uploadedBuilds: string[];
  localizations: AscVersionLocalization[];
  appInfo?: {
    state?: string;
    ageRating?: string;
    primaryCategory?: string;
    secondaryCategory?: string;
    kidsAgeBand?: string | null;
    ageDeclarationComplete: boolean;
    localizations: { locale: string; name?: string; subtitle?: string; privacyPolicyUrl?: string }[];
  };
  review?: {
    contactFirstName?: string;
    contactLastName?: string;
    contactPhone?: string;
    contactEmail?: string;
    demoAccountRequired?: boolean;
    demoAccountName?: string;
    demoAccountPassword?: string;
    notes?: string;
  };
  products: AscProduct[];
  hasPrice: boolean;
  territories: string[];
  customEula: boolean;
}

const BASE = 'https://api.appstoreconnect.apple.com';

export class AscClient {
  private key: ReturnType<typeof createPrivateKey>;
  private token = '';
  private tokenExp = 0;

  constructor(private opts: AscOptions) {
    const pem = opts.privateKey.includes('BEGIN PRIVATE KEY') ? opts.privateKey : readFileSync(opts.privateKey, 'utf8');
    this.key = createPrivateKey(pem);
  }

  private jwt(): string {
    const now = Math.floor(Date.now() / 1000);
    if (this.token && now < this.tokenExp - 60) return this.token;
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const head = b64({ alg: 'ES256', kid: this.opts.keyId, typ: 'JWT' });
    const body = b64({ iss: this.opts.issuerId, iat: now, exp: now + 1200, aud: 'appstoreconnect-v1' });
    const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key: this.key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    this.token = `${head}.${body}.${sig}`;
    this.tokenExp = now + 1200;
    return this.token;
  }

  async get(path: string): Promise<any> {
    const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${this.jwt()}` } });
    if (res.status === 404) return { data: null };
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`App Store Connect ${res.status} on ${path.split('?')[0]}: ${body.slice(0, 300)}`);
    }
    return res.json();
  }

  /** Follows `links.next` and returns every item. */
  async all(path: string, max = 1000): Promise<any[]> {
    const out: any[] = [];
    let next: string | undefined = path;
    while (next && out.length < max) {
      const j: any = await this.get(next);
      out.push(...(j.data ?? []));
      next = j.links?.next ? j.links.next.replace(BASE, '') : undefined;
    }
    return out;
  }

  async snapshot(notes: string[]): Promise<AscSnapshot> {
    const o = this.opts;
    let app: any;
    if (o.appId) app = (await this.get(`/v1/apps/${o.appId}`)).data;
    else if (o.bundleId) app = (await this.get(`/v1/apps?filter[bundleId]=${encodeURIComponent(o.bundleId)}`)).data?.[0];
    if (!app) throw new Error(`No app in App Store Connect for ${o.appId ?? o.bundleId ?? '(no app id or bundle id given)'}.`);
    const a = app.attributes;

    const soft = async <T>(label: string, f: () => Promise<T>, fallback: T): Promise<T> => {
      try {
        return await f();
      } catch (e) {
        notes.push(`App Store Connect: couldn't read ${label} (${(e as Error).message.split(':')[0]}).`);
        return fallback;
      }
    };

    const versions = await this.all(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=50`);
    const editable = ['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY', 'WAITING_FOR_REVIEW', 'IN_REVIEW'];
    const v =
      (o.version && versions.find((x) => x.attributes.versionString === o.version)) ||
      versions.find((x) => editable.includes(x.attributes.appStoreState ?? x.attributes.appVersionState)) ||
      versions[0];
    // An update if any *other* version was ever released.
    const released = versions.some((x) => x.id !== v?.id && ['READY_FOR_SALE', 'REMOVED_FROM_SALE', 'DEVELOPER_REMOVED_FROM_SALE', 'REPLACED_WITH_NEW_VERSION'].includes(x.attributes.appStoreState));

    const snap: AscSnapshot = {
      app: { id: app.id, name: a.name, bundleId: a.bundleId, primaryLocale: a.primaryLocale, contentRightsDeclaration: a.contentRightsDeclaration ?? undefined },
      firstVersion: !released,
      uploadedBuilds: [],
      localizations: [],
      products: [],
      hasPrice: false,
      territories: [],
      customEula: false,
    };

    if (v) {
      const va = v.attributes;
      snap.version = { id: v.id, versionString: va.versionString, state: va.appStoreState ?? va.appVersionState, copyright: va.copyright ?? undefined, releaseType: va.releaseType };
      const b = await soft('the attached build', () => this.get(`/v1/appStoreVersions/${v.id}/build`), { data: null });
      if (b.data) {
        const ba = b.data.attributes;
        const pre = await soft('the build version', () => this.get(`/v1/builds/${b.data.id}/preReleaseVersion`), { data: null });
        snap.build = { number: ba.version, version: pre.data?.attributes?.version, processingState: ba.processingState, usesNonExemptEncryption: ba.usesNonExemptEncryption, expired: ba.expired };
      }
      const builds = await soft('uploaded builds', () => this.all(`/v1/builds?filter[app]=${app.id}&filter[preReleaseVersion.version]=${encodeURIComponent(va.versionString)}&limit=200&fields[builds]=version`, 400), []);
      snap.uploadedBuilds = builds.map((x) => x.attributes.version);

      const locs = await soft('the listing', () => this.all(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`), []);
      for (const l of locs) {
        const sets = await soft(`screenshots (${l.attributes.locale})`, () => this.all(`/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets?include=appScreenshots&limit=50`), []);
        const screenshotSets: AscScreenshotSet[] = [];
        for (const s of sets) {
          const shots = await soft('screenshots', () => this.all(`/v1/appScreenshotSets/${s.id}/appScreenshots`), []);
          screenshotSets.push({
            displayType: s.attributes.screenshotDisplayType,
            count: shots.length,
            failed: shots.filter((x: any) => x.attributes.assetDeliveryState?.state === 'FAILED').length,
          });
        }
        const la = l.attributes;
        snap.localizations.push({ locale: la.locale, description: la.description ?? undefined, keywords: la.keywords ?? undefined, supportUrl: la.supportUrl ?? undefined, marketingUrl: la.marketingUrl ?? undefined, promotionalText: la.promotionalText ?? undefined, whatsNew: la.whatsNew ?? undefined, screenshotSets });
      }

      const rd = await soft('App Review details', () => this.get(`/v1/appStoreVersions/${v.id}/appStoreReviewDetail`), { data: null });
      if (rd.data) snap.review = rd.data.attributes;
    }

    const infos = await soft('app information', () => this.all(`/v1/apps/${app.id}/appInfos`), []);
    const info = infos.find((i) => !['READY_FOR_DISTRIBUTION', 'READY_FOR_SALE'].includes(i.attributes.state ?? i.attributes.appStoreState)) ?? infos[0];
    if (info) {
      const [locs, cat1, cat2, age] = await Promise.all([
        soft('app information localizations', () => this.all(`/v1/appInfos/${info.id}/appInfoLocalizations`), []),
        soft('category', () => this.get(`/v1/appInfos/${info.id}/primaryCategory`), { data: null }),
        soft('category', () => this.get(`/v1/appInfos/${info.id}/secondaryCategory`), { data: null }),
        soft('age rating', () => this.get(`/v1/appInfos/${info.id}/ageRatingDeclaration`), { data: null }),
      ]);
      const ageAttrs = age.data?.attributes ?? {};
      const optional = new Set(['kidsAgeBand', 'gracRatingClassificationNumber', 'developerAgeRatingInfoUrl', 'koreaAgeRatingOverride', 'ageRatingOverride', 'ageRatingOverrideV2', 'seventeenPlus']);
      snap.appInfo = {
        state: info.attributes.state ?? info.attributes.appStoreState,
        ageRating: info.attributes.appStoreAgeRating ?? undefined,
        primaryCategory: cat1.data?.id,
        secondaryCategory: cat2.data?.id,
        kidsAgeBand: ageAttrs.kidsAgeBand ?? null,
        ageDeclarationComplete: !!age.data && Object.entries(ageAttrs).every(([k, val]) => optional.has(k) || val !== null),
        localizations: locs.map((l: any) => ({ locale: l.attributes.locale, name: l.attributes.name, subtitle: l.attributes.subtitle ?? undefined, privacyPolicyUrl: l.attributes.privacyPolicyUrl ?? undefined })),
      };
    }

    const iaps = await soft('in-app purchases', () => this.all(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`), []);
    for (const p of iaps) snap.products.push({ productId: p.attributes.productId, name: p.attributes.name, state: p.attributes.state, type: p.attributes.inAppPurchaseType });
    const groups = await soft('subscription groups', () => this.all(`/v1/apps/${app.id}/subscriptionGroups?include=subscriptions&limit=50`), []);
    for (const g of groups) {
      const subs = await soft('subscriptions', () => this.all(`/v1/subscriptionGroups/${g.id}/subscriptions?limit=200`), []);
      for (const s of subs) snap.products.push({ productId: s.attributes.productId, name: s.attributes.name, state: s.attributes.state, type: 'AUTO_RENEWABLE', group: g.attributes.referenceName });
    }

    const price = await soft('pricing', () => this.get(`/v1/apps/${app.id}/appPriceSchedule?include=manualPrices`), { data: null });
    snap.hasPrice = !!price.data && (price.included ?? []).some((x: any) => x.type === 'appPrices');
    const avail = await soft('availability', () => this.get(`/v1/apps/${app.id}/appAvailabilityV2`), { data: null });
    if (avail.data) {
      const terr = await soft('territories', () => this.all(`/v2/appAvailabilities/${avail.data.id}/territoryAvailabilities?limit=200`), []);
      snap.territories = terr.filter((t) => t.attributes.available).map((t) => decodeTerritory(t.id));
    }
    const eula = await soft('EULA', () => this.get(`/v1/apps/${app.id}/endUserLicenseAgreement`), { data: null });
    snap.customEula = !!eula.data;
    return snap;
  }
}

/** Territory availability ids are base64 JSON with the territory code in "t". */
function decodeTerritory(id: string): string {
  try {
    return JSON.parse(Buffer.from(id, 'base64').toString('utf8')).t ?? id;
  } catch {
    return id;
  }
}
