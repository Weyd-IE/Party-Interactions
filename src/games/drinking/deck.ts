import type { Category, DrinkingMode, PromptEntry } from './types';

export function getEligibleEntries(
  entries: PromptEntry[],
  categories: Category[],
  mode: DrinkingMode,
  ageVerified18Plus: boolean
): PromptEntry[] {
  const activeCategoryIds = new Set(
    categories
      .filter((c) => c.enabled && c.mode === mode && (!c.isMature || ageVerified18Plus))
      .map((c) => c.id)
  );

  return entries.filter(
    (entry) =>
      entry.enabled &&
      activeCategoryIds.has(entry.categoryId) &&
      entry.modes.includes(mode)
  );
}

export function shuffleIds(ids: string[], rng: () => number = Math.random): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface DrawResult {
  entryId: string | null;
  nextQueue: string[];
  nextRecentIds: string[];
}

/**
 * Draws the next prompt ID from a shuffled queue while avoiding immediate
 * repetition even across deck reshuffles.
 */
export function drawNextEntryId(
  eligibleIds: string[],
  currentQueue: string[],
  recentIds: string[],
  rng: () => number = Math.random
): DrawResult {
  if (eligibleIds.length === 0) {
    return { entryId: null, nextQueue: [], nextRecentIds: recentIds };
  }

  const eligibleSet = new Set(eligibleIds);
  // Drop any IDs that were disabled since the queue was built
  let queue = currentQueue.filter((id) => eligibleSet.has(id));

  if (queue.length === 0) {
    const avoidCount = Math.min(5, Math.max(0, eligibleIds.length - 1));
    const avoidSet = new Set(recentIds.slice(-avoidCount));
    const fresh = eligibleIds.filter((id) => !avoidSet.has(id));
    const deferred = eligibleIds.filter((id) => avoidSet.has(id));
    queue = [...shuffleIds(fresh, rng), ...shuffleIds(deferred, rng)];
  }

  const [entryId, ...rest] = queue;
  const maxHistory = Math.max(10, eligibleIds.length);
  const nextRecentIds = [...recentIds, entryId].slice(-maxHistory);

  return {
    entryId,
    nextQueue: rest,
    nextRecentIds,
  };
}
