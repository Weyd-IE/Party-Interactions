import { useMemo, useRef, useState } from 'react';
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
  storage: DrinkingGameStorage;
  categories: Category[];
  entries: PromptEntry[];
  onUpdateStorage: (next: DrinkingGameStorage) => void;
  onRequestAgeGate: (pendingCategoryId?: string) => void;
}

type StatusFilter = 'all' | 'enabled' | 'disabled' | 'custom';

export function ContentManagerModal({
  open,
  onClose,
  storage,
  categories,
  entries,
  onUpdateStorage,
  onRequestAgeGate,
}: ContentManagerModalProps) {
  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<PromptType | 'all'>('all');
  const [search, setSearch] = useState('');

  // New category state
  const [newCatName, setNewCatName] = useState('');
  const [newCatMature, setNewCatMature] = useState(false);

  // Add / Edit entry state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [entryText, setEntryText] = useState('');
  const [entryType, setEntryType] = useState<PromptType>('question');
  const [entryCatId, setEntryCatId] = useState<string>('icebreakers');
  const [entryModes, setEntryModes] = useState<DrinkingMode[]>(['punishment']);
  const [entryDrinkPen, setEntryDrinkPen] = useState('');
  const [entryNonAlcPen, setEntryNonAlcPen] = useState('');

  // Import/export feedback
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const countByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of entries) {
      map.set(entry.categoryId, (map.get(entry.categoryId) ?? 0) + 1);
    }
    return map;
  }, [entries]);

  const lockedMatureCatIds = useMemo(() => {
    if (storage.ageVerified18Plus) return new Set<string>();
    return new Set(categories.filter((c) => c.isMature).map((c) => c.id));
  }, [categories, storage.ageVerified18Plus]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((item) => {
      if (lockedMatureCatIds.has(item.categoryId)) return false;
      if (selectedCatId !== 'all' && item.categoryId !== selectedCatId) return false;
      if (statusFilter === 'enabled' && !item.enabled) return false;
      if (statusFilter === 'disabled' && item.enabled) return false;
      if (statusFilter === 'custom' && !item.isCustom) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (q && !item.text.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, lockedMatureCatIds, selectedCatId, statusFilter, typeFilter, search]);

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
    if (selectedCatId === catId) setSelectedCatId('all');
    if (entryCatId === catId) setEntryCatId('icebreakers');
  };

  const toggleFormMode = (mode: DrinkingMode) => {
    setEntryModes((prev) => {
      if (prev.includes(mode)) {
        return prev.length > 1 ? prev.filter((m) => m !== mode) : prev;
      }
      return [...prev, mode];
    });
  };

  const resetEntryForm = () => {
    setEditingId(null);
    setEntryText('');
    setEntryType('question');
    setEntryModes(['punishment']);
    setEntryDrinkPen('');
    setEntryNonAlcPen('');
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
                modes: entryModes,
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
        modes: entryModes,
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
    resetEntryForm();
  };

  const startEditEntry = (entry: PromptEntry) => {
    setEditingId(entry.id);
    setEntryText(entry.text);
    setEntryType(entry.type);
    setEntryCatId(entry.categoryId);
    setEntryModes(entry.modes);
    setEntryDrinkPen(entry.drinkingPenalty ?? '');
    setEntryNonAlcPen(entry.nonAlcoholicPenalty ?? '');
  };

  const deleteCustomEntry = (entryId: string) => {
    onUpdateStorage({
      ...storage,
      customEntries: storage.customEntries.filter((e) => e.id !== entryId),
    });
    if (editingId === entryId) resetEntryForm();
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(storage, null, 2)], {
      type: 'application/json',
    });
    downloadBlob(blob, `partyfun-drinking-backup-${new Date().toISOString().slice(0, 10)}.json`);
    setImportMsg('Backup downloaded.');
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseImportedBackup(text);
    if (!parsed.ok) {
      setImportMsg(`Error: ${parsed.error}`);
      return;
    }
    const merged = mergeImportedBackup(storage, parsed.data, importMode);
    onUpdateStorage(merged);
    setImportMsg(
      importMode === 'merge'
        ? 'Imported and merged with your cards.'
        : 'Backup restored.'
    );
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
  };

  return (
    <PixelModal
      open={open}
      onClose={onClose}
      title="Manage cards"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-6">
        {/* CATEGORIES SECTION */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-display text-[11px] text-[var(--accent-primary)]">
                Categories
              </h3>
              <p className="font-body text-lg text-[var(--text-secondary)]">
                Turn categories on or off, or click a name to filter.
              </p>
            </div>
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

          <div className="flex flex-wrap gap-2 mb-3">
            <button
              type="button"
              onClick={() => setSelectedCatId('all')}
              className={`pixel-badge cursor-pointer ${
                selectedCatId === 'all'
                  ? 'bg-[var(--pixel-cyan)] text-[var(--pixel-black)]'
                  : 'bg-[var(--bg-secondary)] text-[var(--pixel-white)]'
              }`}
            >
              ALL ({entries.length})
            </button>

            {categories.map((cat) => {
              const locked = cat.isMature && !storage.ageVerified18Plus;
              const isSelected = selectedCatId === cat.id;
              return (
                <div
                  key={cat.id}
                  className={`inline-flex items-center gap-1 border-2 px-2 py-1 ${
                    isSelected
                      ? 'border-[var(--pixel-yellow)] bg-[var(--pixel-navy)]'
                      : 'border-[var(--pixel-gray-dark)] bg-[var(--pixel-black)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`font-display text-[10px] px-1.5 py-0.5 cursor-pointer ${
                      cat.enabled && !locked
                        ? 'bg-[var(--pixel-green)] text-[var(--pixel-white)]'
                        : 'bg-[var(--pixel-gray-dark)] text-[var(--pixel-gray-light)]'
                    }`}
                    title={locked ? '18+ verification required' : 'Toggle category'}
                  >
                    {locked ? '18+' : cat.enabled ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCatId(cat.id)}
                    className="font-body text-lg px-1 cursor-pointer text-[var(--pixel-white)]"
                  >
                    {cat.name} ({countByCategory.get(cat.id) ?? 0})
                  </button>
                  {cat.isCustom && (
                    <button
                      type="button"
                      onClick={() => deleteCustomCategory(cat.id)}
                      className="font-display text-[10px] text-[var(--pixel-red)] px-1 cursor-pointer"
                      aria-label={`Delete category ${cat.name}`}
                    >
                      X
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Quick add category */}
          <div className="flex flex-wrap items-center gap-2 bg-[var(--bg-secondary)] p-3 border-2 border-[var(--pixel-gray-dark)]">
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="New category name"
              maxLength={40}
              className="pixel-input flex-1 min-w-[180px]"
            />
            <label className="flex items-center gap-2 font-body text-lg cursor-pointer px-2">
              <input
                type="checkbox"
                checked={newCatMature}
                onChange={(e) => setNewCatMature(e.target.checked)}
              />
              18+ only
            </label>
            <button
              type="button"
              onClick={addCategory}
              disabled={!newCatName.trim()}
              className="pixel-btn pixel-btn--primary pixel-btn--sm"
            >
              Add category
            </button>
          </div>
        </section>

        {/* ADD / EDIT CUSTOM ENTRY */}
        <section className="bg-[var(--bg-secondary)] p-4 border-4 border-[var(--pixel-gray-dark)] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-[11px] text-[var(--pixel-yellow)]">
              {editingId ? 'Edit card' : 'Add a custom card'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetEntryForm}
                className="pixel-btn pixel-btn--ghost pixel-btn--sm"
              >
                Cancel
              </button>
            )}
          </div>

          <textarea
            value={entryText}
            onChange={(e) => setEntryText(e.target.value)}
            placeholder="Write your prompt..."
            maxLength={280}
            rows={2}
            className="pixel-input"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as PromptType)}
              className="pixel-input"
              aria-label="Prompt type"
            >
              <option value="question">Question</option>
              <option value="dare">Dare</option>
              <option value="instruction">Instruction</option>
            </select>

            <select
              value={entryCatId}
              onChange={(e) => setEntryCatId(e.target.value)}
              className="pixel-input"
              aria-label="Category"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={entryDrinkPen}
              onChange={(e) => setEntryDrinkPen(e.target.value)}
              placeholder="Drink penalty (optional, e.g. Take 2 sips)"
              maxLength={120}
              className="pixel-input"
            />
            <input
              type="text"
              value={entryNonAlcPen}
              onChange={(e) => setEntryNonAlcPen(e.target.value)}
              placeholder="Non-alcoholic penalty (optional)"
              maxLength={120}
              className="pixel-input"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 font-body text-lg">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={entryModes.includes('punishment')}
                  onChange={() => toggleFormMode('punishment')}
                />
                Punishment
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={entryModes.includes('relation')}
                  onChange={() => toggleFormMode('relation')}
                />
                Relation
              </label>
            </div>

            <button
              type="button"
              onClick={saveCustomEntry}
              disabled={!entryText.trim()}
              className="pixel-btn pixel-btn--primary pixel-btn--sm"
            >
              {editingId ? 'Save changes' : 'Add card'}
            </button>
          </div>
        </section>

        {/* FILTER & LIST ENTRIES */}
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2 items-center">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cards..."
              className="pixel-input flex-1 min-w-[160px]"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="pixel-input w-auto"
              aria-label="Status filter"
            >
              <option value="all">All cards</option>
              <option value="enabled">Active</option>
              <option value="disabled">Hidden</option>
              <option value="custom">Custom</option>
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as PromptType | 'all')}
              className="pixel-input w-auto"
              aria-label="Type filter"
            >
              <option value="all">All types</option>
              <option value="question">Questions</option>
              <option value="dare">Dares</option>
              <option value="instruction">Instructions</option>
            </select>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {filteredEntries.length === 0 ? (
              <p className="text-center font-body text-xl text-[var(--pixel-gray-light)] py-6">
                No cards match your search.
              </p>
            ) : (
              filteredEntries.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-3 p-3 border-2 ${
                    item.enabled
                      ? 'border-[var(--pixel-gray-dark)] bg-[var(--pixel-black)]'
                      : 'border-[var(--pixel-gray-dark)] bg-[var(--pixel-black)]/50 opacity-60'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap gap-1.5 mb-1">
                      <span className="pixel-badge bg-[var(--pixel-purple)] text-[var(--pixel-white)]">
                        {item.type}
                      </span>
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
                    <button
                      type="button"
                      onClick={() => toggleEntry(item)}
                      className={`pixel-btn pixel-btn--sm ${
                        item.enabled ? 'pixel-btn--primary' : 'pixel-btn--ghost'
                      }`}
                    >
                      {item.enabled ? 'ON' : 'OFF'}
                    </button>
                    {item.isCustom && (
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
                          onClick={() => deleteCustomEntry(item.id)}
                          className="pixel-btn pixel-btn--danger pixel-btn--sm"
                        >
                          DEL
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* BACKUP EXPORT / IMPORT */}
        <section className="pt-4 border-t-4 border-[var(--pixel-gray-dark)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="pixel-btn pixel-btn--ghost pixel-btn--sm"
            >
              Export backup
            </button>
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
              Import backup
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
          {importMsg && (
            <span className="font-body text-lg text-[var(--pixel-lime)]">{importMsg}</span>
          )}
        </section>
      </div>
    </PixelModal>
  );
}
