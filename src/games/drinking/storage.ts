import { z } from 'zod';
import { BUILT_IN_CATEGORIES, BUILT_IN_ENTRIES } from './builtInLibrary';
import type { Category, DrinkingGameStorage, PromptEntry } from './types';

export const STORAGE_KEY = 'partyfun:drinking:v1';
export const MAX_CUSTOM_CATEGORIES = 100;
export const MAX_CUSTOM_ENTRIES = 2000;

const CategorySchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(40),
  mode: z.enum(['punishment', 'relation']).default('punishment'),
  isMature: z.boolean(),
  isCustom: z.literal(true),
  enabled: z.boolean(),
});

const PromptEntrySchema = z.object({
  id: z.string().min(1).max(64),
  categoryId: z.string().min(1).max(64),
  type: z.enum(['question', 'dare', 'instruction']),
  modes: z.array(z.enum(['punishment', 'relation'])).min(1),
  text: z.string().trim().min(1).max(280),
  drinkingPenalty: z.string().trim().max(120).optional(),
  nonAlcoholicPenalty: z.string().trim().max(120).optional(),
  isCustom: z.literal(true),
  enabled: z.boolean(),
  createdAt: z.number(),
});

export const DrinkingGameStorageSchema = z.object({
  schemaVersion: z.literal(1),
  ageVerified18Plus: z.boolean(),
  preferences: z.object({
    nonAlcoholicMode: z.boolean(),
    disabledBuiltInCategoryIds: z.array(z.string().max(64)),
    disabledBuiltInEntryIds: z.array(z.string().max(64)),
  }),
  customCategories: z.array(CategorySchema).max(MAX_CUSTOM_CATEGORIES),
  customEntries: z.array(PromptEntrySchema).max(MAX_CUSTOM_ENTRIES),
});

export function createDefaultStorage(): DrinkingGameStorage {
  return {
    schemaVersion: 1,
    ageVerified18Plus: false,
    preferences: {
      nonAlcoholicMode: false,
      disabledBuiltInCategoryIds: BUILT_IN_CATEGORIES.filter((c) => c.isMature).map((c) => c.id),
      disabledBuiltInEntryIds: [],
    },
    customCategories: [],
    customEntries: [],
  };
}

let memoryFallback: DrinkingGameStorage | null = null;

export function loadDrinkingStorage(
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): { data: DrinkingGameStorage; storageUnavailable: boolean } {
  if (!storage) {
    return { data: memoryFallback ?? createDefaultStorage(), storageUnavailable: true };
  }
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { data: memoryFallback ?? createDefaultStorage(), storageUnavailable: true };
  }
  if (!raw) return { data: createDefaultStorage(), storageUnavailable: false };
  try {
    const parsed = DrinkingGameStorageSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return { data: createDefaultStorage(), storageUnavailable: false };
    }
    return { data: parsed.data, storageUnavailable: false };
  } catch {
    return { data: createDefaultStorage(), storageUnavailable: false };
  }
}

export function saveDrinkingStorage(
  data: DrinkingGameStorage,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null
): boolean {
  memoryFallback = data;
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function resolveCategories(data: DrinkingGameStorage): Category[] {
  const disabledSet = new Set(data.preferences.disabledBuiltInCategoryIds);
  const builtIn = BUILT_IN_CATEGORIES.map((c) => ({
    ...c,
    enabled: !disabledSet.has(c.id),
  }));
  return [...builtIn, ...data.customCategories];
}

export function resolveEntries(data: DrinkingGameStorage): PromptEntry[] {
  const disabledSet = new Set(data.preferences.disabledBuiltInEntryIds);
  const builtIn = BUILT_IN_ENTRIES.map((e) => ({
    ...e,
    enabled: !disabledSet.has(e.id),
  }));
  return [...builtIn, ...data.customEntries];
}

export function parseImportedBackup(
  rawJson: string
): { ok: true; data: DrinkingGameStorage } | { ok: false; error: string } {
  try {
    const json = JSON.parse(rawJson);
    const result = DrinkingGameStorageSchema.safeParse(json);
    if (!result.success) {
      return { ok: false, error: 'This file is not a valid Party-Fun backup.' };
    }
    return { ok: true, data: result.data };
  } catch {
    return { ok: false, error: 'Could not read that file. Please select a valid JSON backup.' };
  }
}

export function mergeImportedBackup(
  current: DrinkingGameStorage,
  incoming: DrinkingGameStorage,
  mode: 'merge' | 'replace'
): DrinkingGameStorage {
  if (mode === 'replace') return incoming;

  const existingCatIds = new Set(current.customCategories.map((c) => c.id));
  const mergedCats = [
    ...current.customCategories,
    ...incoming.customCategories.filter((c) => !existingCatIds.has(c.id)),
  ].slice(0, MAX_CUSTOM_CATEGORIES);

  const existingEntryIds = new Set(current.customEntries.map((e) => e.id));
  const mergedEntries = [
    ...current.customEntries,
    ...incoming.customEntries.filter((e) => !existingEntryIds.has(e.id)),
  ].slice(0, MAX_CUSTOM_ENTRIES);

  return {
    ...current,
    customCategories: mergedCats,
    customEntries: mergedEntries,
  };
}
