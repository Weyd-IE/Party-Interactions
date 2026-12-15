import { BUILT_IN_PUNISHMENT_CATEGORIES, BUILT_IN_PUNISHMENT_ENTRIES } from './punishmentCards';
import { BUILT_IN_RELATION_CATEGORIES, BUILT_IN_RELATION_ENTRIES } from './relationCards';
import type { Category, PromptEntry } from './types';

export { BUILT_IN_PUNISHMENT_CATEGORIES, BUILT_IN_PUNISHMENT_ENTRIES } from './punishmentCards';
export { BUILT_IN_RELATION_CATEGORIES, BUILT_IN_RELATION_ENTRIES } from './relationCards';

export const BUILT_IN_CATEGORIES: Category[] = [
  ...BUILT_IN_PUNISHMENT_CATEGORIES,
  ...BUILT_IN_RELATION_CATEGORIES,
];

export const BUILT_IN_ENTRIES: PromptEntry[] = [
  ...BUILT_IN_PUNISHMENT_ENTRIES,
  ...BUILT_IN_RELATION_ENTRIES,
];
