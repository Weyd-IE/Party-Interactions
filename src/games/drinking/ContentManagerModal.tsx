import { useEffect, useMemo, useRef, useState } from 'react';
import { PixelModal } from '../../platform/components/PixelModal';
import { downloadBlob } from '../../platform/downloadBlob';
import {
  MAX_CUSTOM_CATEGORIES,
  MAX_CUSTOM_ENTRIES,
  mergeImportedBackup,
  parseImportedBackup,
} from './storage';
import type {
  Category,
  DrinkingGameStorage,
  DrinkingMode,
  PromptEntry,
  PromptType,
} from './types';

interface ContentManagerModalProps {
  open: boolean;
  onClose: () => void;
  activeMode: DrinkingMode;
  storage: DrinkingGameStorage;
  categories: Category[];
  entries: PromptEntry[];
  onUpdateStorage: (next: DrinkingGameStorage) => void;
  onRequestAgeGate: (pendingCategoryId?: string) => void;
}

type ManagerTab = 'categories' | 'cards' | 'backup';
type StatusFilter = 'all' | 'enabled' | 'disabled' | 'custom';

export function ContentManagerModal({
  open,
  onClose,
  activeMode,
  storage,
  categories,
  entries,
  onUpdateStorage,
  onRequestAgeGate,
}: ContentManagerModalProps) {
  const [activeTab, setActiveTab] = useState<ManagerTab>('categories');
  const [deckMode, setDeckMode] = useState<DrinkingMode>(activeMode);

  // Card list filters
  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<PromptType | 'all'>('all');
  const [search, setSearch] = useState('');

  // Inline two-tap delete confirmation (prefix with 'cat:' or 'entry:')
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // New category state
  const [newCatName, setNewCatName] = useState('');
  const [newCatMature, setNewCatMature] = useState(false);

  // Add / Edit entry form view
  const [cardFormOpen, setCardFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryText, setEntryText] = useState('');
  const [entryType, setEntryType] = useState<PromptType>('question');
  const [entryMode, setEntryMode] = useState<DrinkingMode>(activeMode);
  const [entryCatId, setEntryCatId] = useState<string>('icebreakers');
  const [entryDrinkPen, setEntryDrinkPen] = useState('');
  const [entryNonAlcPen, setEntryNonAlcPen] = useState('');

  // Import/export feedback
  const [importMsg, setImportMsg] = useState<{ text: string; isError?: boolean } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setDeckMode(activeMode);
      setSelectedCatId('all');
      setCardFormOpen(false);
      setConfirmDeleteKey(null);
    }
  }, [open, activeMode]);

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const modeCategories = useMemo(
    () => categories.filter((c) => c.mode === deckMode),
    [categories, deckMode]
  );

  const formCategories = useMemo(
    () => categories.filter((c) => c.mode === entryMode),
    [categories, entryMode]
  );

  const countsByCategory = useMemo(() => {
    const map = new Map<string, { total: number; enabled: number }>();
    for (const entry of entries) {
      const curr = map.get(entry.categoryId) ?? { total: 0, enabled: 0 };
      curr.total += 1;
      if (entry.enabled) curr.enabled += 1;
      map.set(entry.categoryId, curr);
    }
    return map;
  }, [entries]);

  const lockedMatureCatIds = useMemo(() => {
    if (storage.ageVerified18Plus) return new Set<string>();
    return new Set(categories.filter((c) => c.isMature).map((c) => c.id));
  }, [categories, storage.ageVerified18Plus]);

  const modeEntries = useMemo(
    () =>
      entries.filter((e) => {
        const ownerMode = categoryById.get(e.categoryId)?.mode ?? e.modes[0] ?? 'punishment';
        return ownerMode === deckMode;
      }),
    [entries, categoryById, deckMode]
  );

  const visibleEntriesCount = useMemo(
    () => modeEntries.filter((e) => !lockedMatureCatIds.has(e.categoryId)).length,
    [modeEntries, lockedMatureCatIds]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return modeEntries.filter((item) => {
      if (lockedMatureCatIds.has(item.categoryId)) return false;
      if (selectedCatId !== 'all' && item.categoryId !== selectedCatId) return false;
      if (statusFilter === 'enabled' && !item.enabled) return false;
      if (statusFilter === 'disabled' && item.enabled) return false;
      if (statusFilter === 'custom' && !item.isCustom) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (q && !item.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [modeEntries, lockedMatureCatIds, selectedCatId, statusFilter, typeFilter, search]);

  const hasActiveFilters =
    selectedCatId !== 'all' ||
    statusFilter !== 'all' ||
    typeFilter !== 'all' ||
    search.trim().length > 0;

  const clearFilters = () => {
    setSelectedCatId('all');
    setStatusFilter('all');
    setTypeFilter('all');
    setSearch('');
  };

  const switchDeckMode = (nextMode: DrinkingMode) => {
    if (nextMode === deckMode) return;
    setDeckMode(nextMode);
    setSelectedCatId('all');
    setConfirmDeleteKey(null);
  };

  const switchTab = (tab: ManagerTab) => {
    setActiveTab(tab);
    setConfirmDeleteKey(null);
    if (tab !== 'cards') setCardFormOpen(false);
  };

  const handleClose = () => {
    setConfirmDeleteKey(null);
    setCardFormOpen(false);
    onClose();
  };

  const toggleCategory = (cat: Category) => {
    if (cat.isMature && !storage.ageVerified18Plus && !cat.enabled) {
      onRequestAgeGate(cat.id);
      return;
    }

    if (cat.isCustom) {
      onUpdateStorage({
        ...storage,
        customCategories: storage.customCategories.map((c) =>
          c.id === cat.id ? { ...c, enabled: !c.enabled } : c
        ),
      });
    } else {
      const disabled = new Set(storage.preferences.disabledBuiltInCategoryIds);
      if (disabled.has(cat.id)) disabled.delete(cat.id);
      else disabled.add(cat.id);
      onUpdateStorage({
        ...storage,
        preferences: {
          ...storage.preferences,
          disabledBuiltInCategoryIds: [...disabled],
        },
      });
    }
  };

  const viewCategoryCards = (cat: Category) => {
    if (cat.isMature && !storage.ageVerified18Plus) {
      onRequestAgeGate(cat.id);
      return;
    }
    setSelectedCatId(cat.id);
    setCardFormOpen(false);
    setConfirmDeleteKey(null);
    setActiveTab('cards');
  };

  const toggleEntry = (entry: PromptEntry) => {
    if (entry.isCustom) {
      onUpdateStorage({
        ...storage,
        customEntries: storage.customEntries.map((e) =>
          e.id === entry.id ? { ...e, enabled: !e.enabled } : e
        ),
      });
    } else {
      const disabled = new Set(storage.preferences.disabledBuiltInEntryIds);
      if (disabled.has(entry.id)) disabled.delete(entry.id);
      else disabled.add(entry.id);
      onUpdateStorage({
        ...storage,
        preferences: {
          ...storage.preferences,
          disabledBuiltInEntryIds: [...disabled],
        },
      });
    }
  };

  const addCategory = () => {
    const name = newCatName.trim();
    if (!name || storage.customCategories.length >= MAX_CUSTOM_CATEGORIES) return;
    const id = `custom-cat-${Date.now()}`;
    const nextCat: Category = {
      id,
      name,
      mode: deckMode,
      isMature: newCatMature,
      isCustom: true,
      enabled: !newCatMature || storage.ageVerified18Plus,
    };
    onUpdateStorage({
      ...storage,
      customCategories: [...storage.customCategories, nextCat],
    });
    setNewCatName('');
    setNewCatMature(false);
    setEntryCatId(id);
  };

  const deleteCustomCategory = (catId: string) => {
    onUpdateStorage({
      ...storage,
      customCategories: storage.customCategories.filter((c) => c.id !== catId),
      customEntries: storage.customEntries.filter((e) => e.categoryId !== catId),
    });
    setConfirmDeleteKey(null);
    if (selectedCatId === catId) setSelectedCatId('all');
    if (entryCatId === catId) {
      const fallback = categories.find((c) => c.id !== catId && c.mode === entryMode);
      setEntryCatId(fallback?.id ?? (entryMode === 'punishment' ? 'icebreakers' : 'rel-nhie'));
    }
  };

  const handleFormModeChange = (nextMode: DrinkingMode) => {
    setEntryMode(nextMode);
    const matching = categories.filter((c) => c.mode === nextMode);
    if (!matching.some((c) => c.id === entryCatId)) {
      const firstOpen = matching.find((c) => !lockedMatureCatIds.has(c.id)) ?? matching[0];
      if (firstOpen) setEntryCatId(firstOpen.id);
    }
  };

  const openNewCardForm = () => {
    const matching = categories.filter((c) => c.mode === deckMode);
    const defaultCat =
      selectedCatId !== 'all' && matching.some((c) => c.id === selectedCatId)
        ? selectedCatId
        : (matching.find((c) => !lockedMatureCatIds.has(c.id)) ?? matching[0])?.id ??
          (deckMode === 'punishment' ? 'icebreakers' : 'rel-nhie');
    setEditingId(null);
    setEntryText('');
    setEntryType(typeFilter !== 'all' ? typeFilter : 'question');
    setEntryMode(deckMode);
    setEntryCatId(defaultCat);
    setEntryDrinkPen('');
    setEntryNonAlcPen('');
    setConfirmDeleteKey(null);
    setCardFormOpen(true);
  };

  const startEditEntry = (entry: PromptEntry) => {
    const ownerMode = categoryById.get(entry.categoryId)?.mode ?? entry.modes[0] ?? deckMode;
    const matching = categories.filter((c) => c.mode === ownerMode);
    const validCatId = matching.some((c) => c.id === entry.categoryId)
      ? entry.categoryId
      : matching[0]?.id ?? (ownerMode === 'punishment' ? 'icebreakers' : 'rel-nhie');
    setEditingId(entry.id);
    setEntryText(entry.text);
    setEntryType(entry.type);
    setEntryMode(ownerMode);
    setEntryCatId(validCatId);
    setEntryDrinkPen(entry.drinkingPenalty ?? '');
    setEntryNonAlcPen(entry.nonAlcoholicPenalty ?? '');
    setConfirmDeleteKey(null);
    setCardFormOpen(true);
  };

  const closeCardForm = () => {
    setEditingId(null);
    setCardFormOpen(false);
  };

  const saveCustomEntry = () => {
    const text = entryText.trim();
    if (!text) return;

    if (editingId) {
      onUpdateStorage({
        ...storage,
        customEntries: storage.customEntries.map((e) =>
          e.id === editingId
            ? {
                ...e,
                text,
                type: entryType,
                categoryId: entryCatId,
                modes: [entryMode],
                drinkingPenalty: entryDrinkPen.trim() || undefined,
                nonAlcoholicPenalty: entryNonAlcPen.trim() || undefined,
              }
            : e
        ),
      });
    } else {
      if (storage.customEntries.length >= MAX_CUSTOM_ENTRIES) return;
      const nextEntry: PromptEntry = {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        categoryId: entryCatId,
        type: entryType,
        modes: [entryMode],
        text,
        drinkingPenalty: entryDrinkPen.trim() || undefined,
        nonAlcoholicPenalty: entryNonAlcPen.trim() || undefined,
        isCustom: true,
        enabled: true,
        createdAt: Date.now(),
      };
      onUpdateStorage({
        ...storage,
        customEntries: [nextEntry, ...storage.customEntries],
      });
    }
    setDeckMode(entryMode);
    closeCardForm();
  };

  const deleteCustomEntry = (entryId: string) => {
    onUpdateStorage({
      ...storage,
      customEntries: storage.customEntries.filter((e) => e.id !== entryId),
    });
    setConfirmDeleteKey(null);
    if (editingId === entryId) closeCardForm();
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(storage, null, 2)], {
      type: 'application/json',
    });
    downloadBlob(blob, `partyfun-drinking-backup-${new Date().toISOString().slice(0, 10)}.json`);
    setImportMsg({ text: 'Backup downloaded.' });
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportedBackup(text);
    if (!parsed.ok) {
      setImportMsg({ text: `Error: ${parsed.error}`, isError: true });
      return;
    }
    const merged = mergeImportedBackup(storage, parsed.data, importMode);
    onUpdateStorage(merged);
    setImportMsg({
      text:
        importMode === 'merge'
          ? 'Imported and merged with your cards.'
          : 'Backup restored.',
    });
  };

  const toggleAgeLockOff = () => {
    onUpdateStorage({
      ...storage,
      ageVerified18Plus: false,
      preferences: {
        ...storage.preferences,
        disabledBuiltInCategoryIds: Array.from(
          new Set([
            ...storage.preferences.disabledBuiltInCategoryIds,
            ...categories.filter((c) => !c.isCustom && c.isMature).map((c) => c.id),
          ])
        ),
      },
      customCategories: storage.customCategories.map((c) =>
        c.isMature ? { ...c, enabled: false } : c
      ),
    });
    if (selectedCatId !== 'all') {
      const sel = categories.find((c) => c.id === selectedCatId);
      if (sel?.isMature) setSelectedCatId('all');
    }
  };

  const atCustomEntryLimit = !editingId && storage.customEntries.length >= MAX_CUSTOM_ENTRIES;
  const atCustomCatLimit = storage.customCategories.length >= MAX_CUSTOM_CATEGORIES;

  return (
    <PixelModal
      open={open}
      onClose={handleClose}
      title="Manage cards"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        {/* TAB BAR */}
        <div
          className="flex flex-wrap gap-2 pb-3 border-b-4 border-[var(--pixel-gray-dark)]"
          role="tablist"
          aria-label="Card manager sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'categories'}
            onClick={() => switchTab('categories')}
            className={`pixel-btn pixel-btn--sm ${
              activeTab === 'categories' ? 'pixel-btn--warning' : 'pixel-btn--ghost'
            }`}
          >
            Categories ({modeCategories.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cards'}
            onClick={() => switchTab('cards')}
            className={`pixel-btn pixel-btn--sm ${
              activeTab === 'cards' ? 'pixel-btn--warning' : 'pixel-btn--ghost'
            }`}
          >
            Cards ({visibleEntriesCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'backup'}
            onClick={() => switchTab('backup')}
            className={`pixel-btn pixel-btn--sm ${
              activeTab === 'backup' ? 'pixel-btn--warning' : 'pixel-btn--ghost'
            }`}
          >
            Backup
          </button>
        </div>

        {/* DECK MODE SWITCHER (Punishment vs Relation) */}
        {activeTab !== 'backup' && !cardFormOpen && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-secondary)] p-2.5 border-2 border-[var(--pixel-gray-dark)]">
            <span className="font-display text-[10px] text-[var(--text-secondary)]">
              Deck
            </span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Deck mode">
              <button
                type="button"
                aria-pressed={deckMode === 'punishment'}
                onClick={() => switchDeckMode('punishment')}
                className={`pixel-btn pixel-btn--sm ${
                  deckMode === 'punishment' ? 'pixel-btn--primary' : 'pixel-btn--ghost'
                }`}
              >
                Punishment
              </button>
              <button
                type="button"
                aria-pressed={deckMode === 'relation'}
                onClick={() => switchDeckMode('relation')}
                className={`pixel-btn pixel-btn--sm ${
                  deckMode === 'relation' ? 'pixel-btn--primary' : 'pixel-btn--ghost'
                }`}
              >
                Relation
              </button>
            </div>
          </div>
        )}

        {/* CATEGORIES TAB */}
        {activeTab === 'categories' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-body text-lg text-[var(--text-secondary)]">
                Toggle decks for your game, or open a deck to browse its cards.
              </p>
              {storage.ageVerified18Plus && (
                <button
                  type="button"
                  onClick={toggleAgeLockOff}
                  className="pixel-btn pixel-btn--danger pixel-btn--sm"
                >
                  Lock 18+
                </button>
              )}
            </div>

            <div className="space-y-2">
              {modeCategories.map((cat) => {
                const locked = cat.isMature && !storage.ageVerified18Plus;
                const counts = countsByCategory.get(cat.id) ?? { total: 0, enabled: 0 };
                const delKey = `cat:${cat.id}`;
                const confirming = confirmDeleteKey === delKey;

                return (
                  <div
                    key={cat.id}
                    className={`flex flex-wrap items-center justify-between gap-3 p-3 border-2 ${
                      cat.enabled && !locked
                        ? 'border-[var(--pixel-gray-dark)] bg-[var(--pixel-black)]'
                        : 'border-[var(--pixel-gray-dark)] bg-[var(--pixel-black)]/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleCategory(cat)}
                        className={`pixel-btn pixel-btn--sm shrink-0 ${
                          locked
                            ? 'pixel-btn--danger'
                            : cat.enabled
                              ? 'pixel-btn--primary'
                              : 'pixel-btn--ghost'
                        }`}
                        title={locked ? '18+ verification required' : 'Toggle category'}
                      >
                        {locked ? '18+' : cat.enabled ? 'ON' : 'OFF'}
                      </button>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-body text-2xl text-[var(--pixel-white)] truncate">
                            {cat.name}
                          </span>
                          {cat.isMature && (
                            <span className="pixel-badge bg-[var(--pixel-red)] text-[var(--pixel-white)]">
                              18+
                            </span>
                          )}
                          {cat.isCustom && (
                            <span className="pixel-badge bg-[var(--pixel-yellow)] text-[var(--pixel-black)]">
                              CUSTOM
                            </span>
                          )}
                        </div>
                        <p className="font-body text-base text-[var(--text-secondary)]">
                          {counts.total === 0
                            ? 'No cards yet'
                            : counts.enabled === counts.total
                              ? `${counts.total} ${counts.total === 1 ? 'card' : 'cards'}`
                              : `${counts.enabled} of ${counts.total} active`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!confirming && (
                        <button
                          type="button"
                          onClick={() => viewCategoryCards(cat)}
                          className="pixel-btn pixel-btn--ghost pixel-btn--sm"
                        >
                          {locked ? 'Unlock' : 'View cards'}
                        </button>
                      )}

                      {cat.isCustom &&
                        (confirming ? (
                          <>
                            <button
                              type="button"
                              onClick={() => deleteCustomCategory(cat.id)}
                              className="pixel-btn pixel-btn--danger pixel-btn--sm"
                            >
                              Confirm?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="pixel-btn pixel-btn--ghost pixel-btn--sm"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            className="pixel-btn pixel-btn--danger pixel-btn--sm"
                            aria-label={`Delete category ${cat.name}`}
                          >
                            DEL
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add custom category */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addCategory();
              }}
              className="bg-[var(--bg-secondary)] p-3 border-2 border-[var(--pixel-gray-dark)] space-y-2"
            >
              <h3 className="font-display text-[10px] text-[var(--accent-primary)]">
                Add custom {deckMode === 'punishment' ? 'Punishment' : 'Relation'} category
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New category name"
                  maxLength={40}
                  className="pixel-input flex-1 min-w-[180px]"
                  disabled={atCustomCatLimit}
                />
                <label className="flex items-center gap-2 font-body text-lg cursor-pointer px-2">
                  <input
                    type="checkbox"
                    checked={newCatMature}
                    onChange={(e) => setNewCatMature(e.target.checked)}
                    disabled={atCustomCatLimit}
                  />
                  18+ only
                </label>
                <button
                  type="submit"
                  disabled={!newCatName.trim() || atCustomCatLimit}
                  className="pixel-btn pixel-btn--primary pixel-btn--sm"
                >
                  Add
                </button>
              </div>
              {atCustomCatLimit && (
                <p className="font-body text-base text-[var(--pixel-orange)]">
                  Custom category limit ({MAX_CUSTOM_CATEGORIES}) reached.
                </p>
              )}
            </form>
          </div>
        )}

        {/* CARDS TAB — FORM VIEW */}
        {activeTab === 'cards' && cardFormOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveCustomEntry();
            }}
            className="bg-[var(--bg-secondary)] p-4 border-4 border-[var(--pixel-gray-dark)] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-[var(--pixel-gray-dark)]">
              <button
                type="button"
                onClick={closeCardForm}
                className="pixel-btn pixel-btn--ghost pixel-btn--sm"
              >
                &lt; Back to cards
              </button>
              <h3 className="font-display text-[11px] text-[var(--pixel-yellow)]">
                {editingId ? 'Edit custom card' : 'New custom card'}
              </h3>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="card-prompt-text"
                className="block font-display text-[10px] text-[var(--text-secondary)]"
              >
                Prompt
              </label>
              <textarea
                id="card-prompt-text"
                value={entryText}
                onChange={(e) => setEntryText(e.target.value)}
                placeholder="Write your prompt..."
                maxLength={280}
                rows={3}
                className="pixel-input"
                autoFocus
              />
            </div>

            <div className="space-y-1">
              <span className="block font-display text-[10px] text-[var(--text-secondary)]">
                Game mode
              </span>
              <div className="flex flex-wrap items-center gap-4 font-body text-xl pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="card-game-mode"
                    checked={entryMode === 'punishment'}
                    onChange={() => handleFormModeChange('punishment')}
                  />
                  Punishment
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="card-game-mode"
                    checked={entryMode === 'relation'}
                    onChange={() => handleFormModeChange('relation')}
                  />
                  Relation
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="card-type"
                  className="block font-display text-[10px] text-[var(--text-secondary)]"
                >
                  Type
                </label>
                <select
                  id="card-type"
                  value={entryType}
                  onChange={(e) => setEntryType(e.target.value as PromptType)}
                  className="pixel-input"
                >
                  <option value="question">Question</option>
                  <option value="dare">Dare</option>
                  <option value="instruction">Instruction</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="card-category"
                  className="block font-display text-[10px] text-[var(--text-secondary)]"
                >
                  Category
                </label>
                <select
                  id="card-category"
                  value={entryCatId}
                  onChange={(e) => setEntryCatId(e.target.value)}
                  className="pixel-input"
                >
                  {formCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.isMature ? ' (18+)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="card-drink-pen"
                  className="block font-display text-[10px] text-[var(--text-secondary)]"
                >
                  Drink penalty (optional)
                </label>
                <input
                  id="card-drink-pen"
                  type="text"
                  value={entryDrinkPen}
                  onChange={(e) => setEntryDrinkPen(e.target.value)}
                  placeholder="e.g. Take 2 sips"
                  maxLength={120}
                  className="pixel-input"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="card-nonalc-pen"
                  className="block font-display text-[10px] text-[var(--text-secondary)]"
                >
                  Non-alcoholic penalty (optional)
                </label>
                <input
                  id="card-nonalc-pen"
                  type="text"
                  value={entryNonAlcPen}
                  onChange={(e) => setEntryNonAlcPen(e.target.value)}
                  placeholder="e.g. Do 5 jumping jacks"
                  maxLength={120}
                  className="pixel-input"
                />
              </div>
            </div>

            {atCustomEntryLimit && (
              <p className="font-body text-lg text-[var(--pixel-orange)]">
                Custom card limit ({MAX_CUSTOM_ENTRIES}) reached. Delete a custom card to add
                another.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeCardForm}
                className="pixel-btn pixel-btn--ghost pixel-btn--sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!entryText.trim() || atCustomEntryLimit}
                className="pixel-btn pixel-btn--primary pixel-btn--sm"
              >
                {editingId ? 'Save changes' : 'Add card'}
              </button>
            </div>
          </form>
        )}

        {/* CARDS TAB — LIST VIEW */}
        {activeTab === 'cards' && !cardFormOpen && (
          <div className="space-y-4">
            {/* Header + New card CTA */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-body text-lg text-[var(--text-secondary)]">
                  Showing {filteredEntries.length} of {visibleEntriesCount} cards
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="pixel-btn pixel-btn--ghost pixel-btn--sm"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={openNewCardForm}
                disabled={storage.customEntries.length >= MAX_CUSTOM_ENTRIES}
                className="pixel-btn pixel-btn--primary pixel-btn--sm"
              >
                + New card
              </button>
            </div>

            {/* Search & Filters */}
            <div className="bg-[var(--bg-secondary)] p-3 border-2 border-[var(--pixel-gray-dark)] space-y-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cards..."
                className="pixel-input"
                aria-label="Search cards"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={selectedCatId}
                  onChange={(e) => setSelectedCatId(e.target.value)}
                  className="pixel-input text-base py-1"
                  aria-label="Category filter"
                >
                  <option value="all">All categories</option>
                  {modeCategories
                    .filter((c) => !lockedMatureCatIds.has(c.id))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as PromptType | 'all')}
                  className="pixel-input text-base py-1"
                  aria-label="Type filter"
                >
                  <option value="all">All types</option>
                  <option value="question">Questions</option>
                  <option value="dare">Dares</option>
                  <option value="instruction">Instructions</option>
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="pixel-input text-base py-1"
                  aria-label="Status filter"
                >
                  <option value="all">All status</option>
                  <option value="enabled">Active</option>
                  <option value="disabled">Hidden</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            </div>

            {/* Card rows */}
            <div className="space-y-2">
              {filteredEntries.length === 0 ? (
                <div className="text-center py-8 space-y-3 border-2 border-dashed border-[var(--pixel-gray-dark)]">
                  <p className="font-body text-xl text-[var(--pixel-gray-light)]">
                    No cards match your filters.
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="pixel-btn pixel-btn--ghost pixel-btn--sm"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              ) : (
                filteredEntries.map((item) => {
                  const delKey = `entry:${item.id}`;
                  const confirming = confirmDeleteKey === delKey;
                  const catName = categoryById.get(item.categoryId)?.name ?? 'Custom';

                  return (
                    <div
                      key={item.id}
                      className={`flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 p-3 border-2 ${
                        item.enabled
                          ? 'border-[var(--pixel-gray-dark)] bg-[var(--pixel-black)]'
                          : 'border-[var(--pixel-gray-dark)] bg-[var(--pixel-black)]/50 opacity-65'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap gap-1.5 mb-1.5">
                          <span className="pixel-badge bg-[var(--pixel-navy)] text-[var(--pixel-white)]">
                            {catName}
                          </span>
                          <span className="pixel-badge bg-[var(--pixel-purple)] text-[var(--pixel-white)]">
                            {item.type}
                          </span>
                          {item.modes.map((m) => (
                            <span
                              key={m}
                              className="pixel-badge bg-[var(--pixel-blue)] text-[var(--pixel-white)]"
                            >
                              {m}
                            </span>
                          ))}
                          {item.isCustom && (
                            <span className="pixel-badge bg-[var(--pixel-yellow)] text-[var(--pixel-black)]">
                              CUSTOM
                            </span>
                          )}
                        </div>
                        <p className="font-body text-xl text-[var(--pixel-white)] break-words">
                          {item.text}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!confirming && (
                          <button
                            type="button"
                            onClick={() => toggleEntry(item)}
                            className={`pixel-btn pixel-btn--sm ${
                              item.enabled ? 'pixel-btn--primary' : 'pixel-btn--ghost'
                            }`}
                          >
                            {item.enabled ? 'ON' : 'OFF'}
                          </button>
                        )}
                        {item.isCustom &&
                          (confirming ? (
                            <>
                              <button
                                type="button"
                                onClick={() => deleteCustomEntry(item.id)}
                                className="pixel-btn pixel-btn--danger pixel-btn--sm"
                              >
                                Confirm?
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="pixel-btn pixel-btn--ghost pixel-btn--sm"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startEditEntry(item)}
                                className="pixel-btn pixel-btn--warning pixel-btn--sm"
                              >
                                EDIT
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(delKey)}
                                className="pixel-btn pixel-btn--danger pixel-btn--sm"
                              >
                                DEL
                              </button>
                            </>
                          ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* BACKUP TAB */}
        {activeTab === 'backup' && (
          <div className="space-y-4">
            <section className="bg-[var(--bg-secondary)] p-4 border-2 border-[var(--pixel-gray-dark)] space-y-3">
              <h3 className="font-display text-[11px] text-[var(--accent-primary)]">
                Export backup
              </h3>
              <p className="font-body text-lg text-[var(--text-secondary)]">
                Download a JSON file containing your custom categories, custom cards, and deck
                settings.
              </p>
              <button
                type="button"
                onClick={handleExport}
                className="pixel-btn pixel-btn--primary pixel-btn--sm"
              >
                Export backup
              </button>
            </section>

            <section className="bg-[var(--bg-secondary)] p-4 border-2 border-[var(--pixel-gray-dark)] space-y-3">
              <h3 className="font-display text-[11px] text-[var(--pixel-yellow)]">
                Import backup
              </h3>
              <p className="font-body text-lg text-[var(--text-secondary)]">
                Restore a saved JSON backup by merging it with your current cards or replacing
                them completely.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as 'merge' | 'replace')}
                  className="pixel-input w-auto text-base py-1"
                  aria-label="Import mode"
                >
                  <option value="merge">Merge with existing</option>
                  <option value="replace">Replace existing</option>
                </select>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="pixel-btn pixel-btn--sm"
                >
                  Choose JSON file
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    void handleImportFile(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>
            </section>

            {importMsg && (
              <p
                className={`font-body text-xl ${
                  importMsg.isError ? 'text-[var(--pixel-red)]' : 'text-[var(--pixel-lime)]'
                }`}
              >
                {importMsg.text}
              </p>
            )}
          </div>
        )}
      </div>
    </PixelModal>
  );
}
