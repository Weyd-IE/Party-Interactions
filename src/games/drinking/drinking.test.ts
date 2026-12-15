import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_CATEGORIES,
  BUILT_IN_ENTRIES,
  BUILT_IN_PUNISHMENT_CATEGORIES,
  BUILT_IN_PUNISHMENT_ENTRIES,
  BUILT_IN_RELATION_CATEGORIES,
  BUILT_IN_RELATION_ENTRIES,
} from './builtInLibrary';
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
  it('excludes mature categories when 18+ is not verified in both modes', () => {
    const categories = BUILT_IN_CATEGORIES.map((c) => ({ ...c, enabled: true }));
    const matureIds = new Set(BUILT_IN_CATEGORIES.filter((c) => c.isMature).map((c) => c.id));

    for (const mode of ['punishment', 'relation'] as const) {
      const eligible = getEligibleEntries(BUILT_IN_ENTRIES, categories, mode, false);
      expect(eligible.length).toBeGreaterThan(0);
      expect(eligible.some((e) => matureIds.has(e.categoryId))).toBe(false);

      const eligibleAdult = getEligibleEntries(BUILT_IN_ENTRIES, categories, mode, true);
      expect(eligibleAdult.some((e) => matureIds.has(e.categoryId))).toBe(true);
    }
  });

  it('isolates Punishment and Relation categories and entries strictly by mode', () => {
    const categories = BUILT_IN_CATEGORIES.map((c) => ({ ...c, enabled: true }));
    const punishmentEligible = getEligibleEntries(BUILT_IN_ENTRIES, categories, 'punishment', true);
    const relationEligible = getEligibleEntries(BUILT_IN_ENTRIES, categories, 'relation', true);

    expect(punishmentEligible.length).toBe(BUILT_IN_PUNISHMENT_ENTRIES.length);
    expect(relationEligible.length).toBe(BUILT_IN_RELATION_ENTRIES.length);

    const punishmentIds = new Set(punishmentEligible.map((e) => e.id));
    expect(relationEligible.some((e) => punishmentIds.has(e.id))).toBe(false);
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
        mode: 'punishment',
        isMature: false,
        isCustom: true,
        enabled: true,
      });
      incoming.customCategories.push({
        id: `inc-${i}`,
        name: `Inc ${i}`,
        mode: 'relation',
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

  it('defaults missing category mode to punishment for legacy v1 backups', () => {
    const legacyBackup = {
      schemaVersion: 1,
      ageVerified18Plus: false,
      preferences: {
        nonAlcoholicMode: false,
        disabledBuiltInCategoryIds: [],
        disabledBuiltInEntryIds: [],
      },
      customCategories: [
        { id: 'legacy-cat', name: 'Legacy Deck', isMature: false, isCustom: true, enabled: true },
      ],
      customEntries: [],
    };
    const parsed = parseImportedBackup(JSON.stringify(legacyBackup));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.customCategories[0].mode).toBe('punishment');
    }
  });
});

describe('Built-in card library rules', () => {
  const ALCOHOL_WORD_RE = /\b(drink|drinks|drinking|sip|sips|shot|shots|waterfall|beer|wine|liquor|booze|drunk|tipsy)\b/i;
  const REDUNDANT_SKIP_RE = /\b(or take the penalty|if you skip|if you pass)\b/i;

  it('keeps Punishment and Relation decks cleanly separated with 15 cards per category', () => {
    expect(BUILT_IN_PUNISHMENT_CATEGORIES.every((c) => c.mode === 'punishment')).toBe(true);
    expect(BUILT_IN_RELATION_CATEGORIES.every((c) => c.mode === 'relation')).toBe(true);
    expect(
      BUILT_IN_PUNISHMENT_CATEGORIES.filter((c) => c.isMature).map((c) => c.name)
    ).toEqual(['Sexual', 'Controversial']);
    expect(
      BUILT_IN_RELATION_CATEGORIES.filter((c) => c.isMature).map((c) => c.name)
    ).toEqual(['Sexual', 'Controversial']);

    const punishmentCatIds = new Set(BUILT_IN_PUNISHMENT_CATEGORIES.map((c) => c.id));
    const relationCatIds = new Set(BUILT_IN_RELATION_CATEGORIES.map((c) => c.id));

    for (const entry of BUILT_IN_PUNISHMENT_ENTRIES) {
      expect(entry.id.startsWith('p-')).toBe(true);
      expect(entry.modes).toEqual(['punishment']);
      expect(punishmentCatIds.has(entry.categoryId)).toBe(true);
      expect(REDUNDANT_SKIP_RE.test(entry.text)).toBe(false);
    }

    for (const entry of BUILT_IN_RELATION_ENTRIES) {
      expect(entry.id.startsWith('r-')).toBe(true);
      expect(entry.modes).toEqual(['relation']);
      expect(relationCatIds.has(entry.categoryId)).toBe(true);
    }

    for (const cat of BUILT_IN_CATEGORIES) {
      const count = BUILT_IN_ENTRIES.filter((e) => e.categoryId === cat.id).length;
      expect(count).toBe(15);
    }
  });

  it('enforces unique IDs, unique alcohol-neutral prompts, and explicit penalties', () => {
    const ids = new Set<string>();
    const normalizedTexts = new Set<string>();

    for (const entry of BUILT_IN_ENTRIES) {
      expect(ids.has(entry.id)).toBe(false);
      ids.add(entry.id);

      const norm = entry.text.trim().toLowerCase();
      expect(normalizedTexts.has(norm)).toBe(false);
      normalizedTexts.add(norm);

      expect(entry.text.trim().length).toBeGreaterThan(0);
      expect(entry.text.length).toBeLessThanOrEqual(280);
      expect(ALCOHOL_WORD_RE.test(entry.text)).toBe(false);

      expect(entry.drinkingPenalty?.trim().length).toBeGreaterThan(0);
      expect((entry.drinkingPenalty ?? '').length).toBeLessThanOrEqual(120);
      expect(entry.nonAlcoholicPenalty?.trim().length).toBeGreaterThan(0);
      expect((entry.nonAlcoholicPenalty ?? '').length).toBeLessThanOrEqual(120);
    }
  });
});
