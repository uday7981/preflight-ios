import type { SourceIndex } from './context/source.js';
import type { ProjectInfo } from './context/project.js';
import type { IpaInfo } from './context/ipa.js';
import type { AscSnapshot } from './context/asc.js';
import type { Http } from './context/http.js';
import type { Config } from './config.js';
import type { AppConfig } from './context/appconfig.js';

/** How sure we are that Apple rejects for this. */
export type Severity = 'blocker' | 'warning' | 'info';

/** Where the evidence comes from. A rule only runs when its sources are available. */
export type Source = 'project' | 'ipa' | 'asc' | 'live';

export type Category =
  | 'build'
  | 'permissions'
  | 'privacy'
  | 'accounts'
  | 'payments'
  | 'content'
  | 'metadata'
  | 'legal'
  | 'design'
  | 'safety';

export interface Location {
  file?: string;
  line?: number;
  url?: string;
  /** A place in App Store Connect, e.g. "App Information > Privacy Policy URL". */
  asc?: string;
}

export interface Finding {
  rule: string;
  severity: Severity;
  title: string;
  message: string;
  fix?: string;
  guideline?: string;
  location?: Location;
}

export interface Rule {
  id: string;
  title: string;
  category: Category;
  severity: Severity;
  /** App Review Guideline section, e.g. "5.1.1(v)", or an ITMS error code. */
  guideline?: string;
  /** Why Apple cares, in plain words. Used for --explain and the docs. */
  why: string;
  /** What to do about it. */
  fix: string;
  sources: Source[];
  check(ctx: Context): Promise<RuleResult> | RuleResult;
}

/** Findings when the rule fails, [] when it passes, or a reason it didn't apply. */
export type RuleResult = Omit<Finding, 'rule' | 'title' | 'guideline'>[] | { skip: string };

/** The resolved Info.plist and where each key came from. */
export interface InfoPlist {
  values: Record<string, unknown>;
  /** File each key was read from (project mode), for clickable locations. */
  origin: Record<string, string>;
  from: 'ipa' | 'project' | 'expo';
}

export interface Context {
  root: string;
  config: Config;
  project?: ProjectInfo;
  source?: SourceIndex;
  plist?: InfoPlist;
  /** Entitlements, privacy manifests and icon read from the project. */
  app?: AppConfig;
  ipa?: IpaInfo;
  asc?: AscSnapshot;
  http: Http;
  /** Notes about inputs we couldn't read, shown once at the top of the report. */
  notes: string[];
}

export interface RuleRun {
  rule: Rule;
  status: 'pass' | 'fail' | 'skip';
  findings: Finding[];
  skipReason?: string;
  ms: number;
}

export interface Report {
  tool: { name: string; version: string };
  root: string;
  inputs: { project: boolean; ipa?: string; asc?: string; live: boolean; frameworks: string[] };
  notes: string[];
  runs: RuleRun[];
  summary: { blockers: number; warnings: number; info: number; passed: number; skipped: number };
}
