import type { Rule } from '../types.js';
import { accountRules } from './accounts.js';
import { buildRules } from './build.js';
import { contentRules } from './content.js';
import { liveRules } from './live.js';
import { metadataRules } from './metadata.js';
import { paymentRules } from './payments.js';
import { permissionRules } from './permissions.js';
import { privacyRules } from './privacy.js';

export const RULES: Rule[] = [
  ...buildRules,
  ...permissionRules,
  ...privacyRules,
  ...accountRules,
  ...paymentRules,
  ...contentRules,
  ...metadataRules,
  ...liveRules,
];

export function ruleById(id: string): Rule | undefined {
  return RULES.find((r) => r.id === id);
}
