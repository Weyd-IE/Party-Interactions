import { describe, expect, it } from 'vitest';
import { BUILT_IN_CATEGORIES, BUILT_IN_ENTRIES } from './builtInLibrary';
import { drawNextEntryId, getEligibleEntries } from './deck';
import {
  createDefaultStorage,
  DrinkingGameStorageSchema,
  loadDrinkingStorage,
  MAX_CUSTOM_CATEGORIES,
  mergeImportedBackup,
  parseImportedBackup,
  resolveCategories,
  resolveEntries,
} from './storage';

describe('Drinking Game deck engine', () => {
  it('excludes mature categories when 18+ is not verified', () => {
    const categories = BUILT_IN_CATEGORIES.map((c) => ({ ...c, enabled: true }));
    const eligible = getEligibleEntries(BUILT_IN_ENTRIES, categories, 'punishment', false);
    const matureIds = new Set(BUILT_IN_CATEGORIES.filter((c) => c.isMature).map((c) => c.id));
    expect(eligible.some((e) => matureIds.has(e.categoryId))).toBe(false);

    const eligibleAdult = getEligibleEntries(BUILT_IN_ENTRIES, categories, 'punishment', true);
    expect(eligibleAdult.some((e) => matureIds.has(e.categoryId))).toBe(true);
  });

  it('never draws disabled entries and avoids immediate repeats across reshuffles', () => {
    const pool = ['a', 'b', 'c', 'd', 'e', 'f'];
    let queue: string[] = [];
    let recent: string[] = [];
    let prev: string | null = null;

    for (let i = 0; i < 30; i++) {
      const res = drawNextEntryId(pool, queue, recent);
      expect(res.entryId).not.toBeNull();
      expect(res.entryId).not.toBe(prev);
      prev = res.entryId;
      queue = res.nextQueue;
      recent = res.nextRecentIds;
    }

    // Disable 'a' and 'b' mid-session
    const reduced = ['c', 'd'];
    const afterDisable = drawNextEntryId(reduced, ['a', 'b', 'c'], recent);
    expect(reduced).toContain(afterDisable.entryId);
  });
});

describe('Drinking Game localStorage persistence', () => {
  it('defaults mature categories to disabled and handles corrupt JSON safely', () => {
    const def = createDefaultStorage();
    const cats = resolveCategories(def);
    for (const c of cats.filter((x) => x.isMature)) {
      expect(c.enabled).toBe(false);
    }

    const fakeStorage = { getItem: () => '{not valid json' };
    const loaded = loadDrinkingStorage(fakeStorage);
    expect(loaded.data.schemaVersion).toBe(1);
    expect(loaded.data.ageVerified18Plus).toBe(false);
    expect(loaded.storageUnavailable).toBe(false);
  });

  it('caps merged custom categories to schema limits so reloads never wipe data', () => {
    const base = createDefaultStorage();
    const incoming = createDefaultStorage();
    for (let i = 0; i < 70; i++) {
      base.customCategories.push({
        id: `base-${i}`,
        name: `Base ${i}`,
        isMature: false,
        isCustom: true,
        enabled: true,
      });
      incoming.customCategories.push({
        id: `inc-${i}`,
        name: `Inc ${i}`,
        isMature: false,
        isCustom: true,
        enabled: true,
      });
    }
    const merged = mergeImportedBackup(base, incoming, 'merge');
    expect(merged.customCategories.length).toBe(MAX_CUSTOM_CATEGORIES);
    expect(DrinkingGameStorageSchema.safeParse(merged).success).toBe(true);
  });

  it('validates and merges imported JSON backups without duplicating custom entries', () => {
    expect(parseImportedBackup('nope').ok).toBe(false);
    expect(parseImportedBackup(JSON.stringify({ schemaVersion: 99 })).ok).toBe(false);

    const base = createDefaultStorage();
    base.customEntries.push({
      id: 'c1',
      categoryId: 'icebreakers',
      type: 'dare',
      modes: ['punishment'],
      text: 'Original dare',
      isCustom: true,
      enabled: true,
      createdAt: 1,
    });

    const incoming = createDefaultStorage();
    incoming.customEntries.push(
      {
        id: 'c1',
        categoryId: 'icebreakers',
        type: 'dare',
        modes: ['punishment'],
        text: 'Duplicate ID dare',
        isCustom: true,
        enabled: true,
        createdAt: 2,
      },
      {
        id: 'c2',
        categoryId: 'icebreakers',
        type: 'question',
        modes: ['relation'],
        text: 'New relation prompt',
        isCustom: true,
        enabled: true,
        createdAt: 3,
      }
    );

    const parsed = parseImportedBackup(JSON.stringify(incoming));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const merged = mergeImportedBackup(base, parsed.data, 'merge');
      expect(merged.customEntries.map((e) => e.id)).toEqual(['c1', 'c2']);
      expect(resolveEntries(merged).some((e) => e.id === 'c2')).toBe(true);
    }
  });
});
