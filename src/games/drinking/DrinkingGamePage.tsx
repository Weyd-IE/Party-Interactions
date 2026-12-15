import { useEffect, useMemo, useState } from 'react';
import { PixelModal } from '../../platform/components/PixelModal';
import { TopBar } from '../../platform/components/TopBar';
import { ContentManagerModal } from './ContentManagerModal';
import { drawNextEntryId, getEligibleEntries } from './deck';
import { PlayerWheel } from './PlayerWheel';
import {
  loadDrinkingStorage,
  resolveCategories,
  resolveEntries,
  saveDrinkingStorage,
} from './storage';
import type { DrinkingGameStorage, DrinkingMode, PlayerScore, PromptEntry } from './types';

export function DrinkingGamePage() {
  const initialLoad = useMemo(() => loadDrinkingStorage(), []);
  const [storage, setStorage] = useState<DrinkingGameStorage>(initialLoad.data);
  const [storageWarning, setStorageWarning] = useState(initialLoad.storageUnavailable);

  const [mode, setMode] = useState<DrinkingMode>('punishment');
  const [players, setPlayers] = useState<PlayerScore[]>([
    { id: 'p1', name: 'Player 1', completed: 0, penalties: 0 },
    { id: 'p2', name: 'Player 2', completed: 0, penalties: 0 },
  ]);
  const [newPlayerName, setNewPlayerName] = useState('');

  // Gameplay state
  const [activePlayer, setActivePlayer] = useState<PlayerScore | null>(null);
  const [currentEntry, setCurrentEntry] = useState<PromptEntry | null>(null);
  const [lastOutcomeBanner, setLastOutcomeBanner] = useState<string | null>(null);
  const [queueByMode, setQueueByMode] = useState<Record<DrinkingMode, string[]>>({
    punishment: [],
    relation: [],
  });
  const [recentByMode, setRecentByMode] = useState<Record<DrinkingMode, string[]>>({
    punishment: [],
    relation: [],
  });

  // Modals
  const [managerOpen, setManagerOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [ageGatePendingCat, setAgeGatePendingCat] = useState<string | null | undefined>(
    undefined
  );

  const categories = useMemo(() => resolveCategories(storage), [storage]);
  const allEntries = useMemo(() => resolveEntries(storage), [storage]);
  const eligibleEntries = useMemo(
    () => getEligibleEntries(allEntries, categories, mode, storage.ageVerified18Plus),
    [allEntries, categories, mode, storage.ageVerified18Plus]
  );

  const updateStorage = (next: DrinkingGameStorage) => {
    setStorage(next);
    const saved = saveDrinkingStorage(next);
    if (!saved) setStorageWarning(true);
  };

  useEffect(() => {
    document.title = 'Drinking Games — Party-Fun';
  }, []);

  // Clear current card if switching modes
  useEffect(() => {
    setCurrentEntry(null);
    setActivePlayer(null);
    setLastOutcomeBanner(null);
  }, [mode]);

  const drawCard = (): PromptEntry | null => {
    const eligibleIds = eligibleEntries.map((e) => e.id);
    const result = drawNextEntryId(
      eligibleIds,
      queueByMode[mode],
      recentByMode[mode]
    );
    setQueueByMode((prev) => ({ ...prev, [mode]: result.nextQueue }));
    setRecentByMode((prev) => ({ ...prev, [mode]: result.nextRecentIds }));
    if (!result.entryId) return null;
    return eligibleEntries.find((e) => e.id === result.entryId) ?? null;
  };

  const handleWheelResult = (player: PlayerScore) => {
    setActivePlayer(player);
    setLastOutcomeBanner(null);
    setCurrentEntry(drawCard());
  };

  const handleQuickDraw = () => {
    setActivePlayer(null);
    setLastOutcomeBanner(null);
    setCurrentEntry(drawCard());
  };

  const resolvePunishment = (completed: boolean) => {
    if (!currentEntry) return;
    const penaltyText = storage.preferences.nonAlcoholicMode
      ? currentEntry.nonAlcoholicPenalty ?? 'Lose 1 point or do 5 jumping jacks'
      : currentEntry.drinkingPenalty ?? 'Take 2 sips';

    if (activePlayer) {
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === activePlayer.id
            ? {
              ...p,
              completed: p.completed + (completed ? 1 : 0),
              penalties: p.penalties + (completed ? 0 : 1),
            }
            : p
        )
      );
      setLastOutcomeBanner(
        completed
          ? `${activePlayer.name} completed it (+1)`
          : `${activePlayer.name} skipped — ${penaltyText}`
      );
    } else {
      setLastOutcomeBanner(completed ? 'Challenge completed' : `Skipped — ${penaltyText}`);
    }

    setCurrentEntry(null);
    setActivePlayer(null);
  };

  const addPenaltyToPlayer = (playerId: string) => {
    setPlayers((prev) =>
      prev.map((p) => (p.id === playerId ? { ...p, penalties: p.penalties + 1 } : p))
    );
  };

  const addPlayer = () => {
    const trimmed = newPlayerName.trim();
    if (!trimmed || players.length >= 16) return;
    setPlayers((prev) => [
      ...prev,
      { id: `p-${Date.now()}`, name: trimmed, completed: 0, penalties: 0 },
    ]);
    setNewPlayerName('');
  };

  const removePlayer = (id: string) => {
    setPlayers((prev) => prev.filter((p) => p.id !== id));
    if (activePlayer?.id === id) setActivePlayer(null);
  };

  const confirmAgeGate = () => {
    const pendingCatId = ageGatePendingCat;
    // Keep other mature built-in categories disabled on first unlock even for older saved localStorage
    const otherMatureBuiltInIds = !storage.ageVerified18Plus
      ? categories
          .filter((c) => !c.isCustom && c.isMature && c.id !== pendingCatId)
          .map((c) => c.id)
      : [];
    let nextStorage: DrinkingGameStorage = {
      ...storage,
      ageVerified18Plus: true,
      preferences: {
        ...storage.preferences,
        disabledBuiltInCategoryIds: Array.from(
          new Set([...storage.preferences.disabledBuiltInCategoryIds, ...otherMatureBuiltInIds])
        ),
      },
    };
    if (pendingCatId) {
      const target = categories.find((c) => c.id === pendingCatId);
      if (target?.isCustom) {
        nextStorage = {
          ...nextStorage,
          customCategories: nextStorage.customCategories.map((c) =>
            c.id === pendingCatId ? { ...c, enabled: true } : c
          ),
        };
      } else {
        nextStorage = {
          ...nextStorage,
          preferences: {
            ...nextStorage.preferences,
            disabledBuiltInCategoryIds:
              nextStorage.preferences.disabledBuiltInCategoryIds.filter(
                (id) => id !== pendingCatId
              ),
          },
        };
      }
    }
    updateStorage(nextStorage);
    setAgeGatePendingCat(undefined);
  };

  const nonAlc = storage.preferences.nonAlcoholicMode;
  const currentCategoryName = currentEntry
    ? categories.find((c) => c.id === currentEntry.categoryId)?.name ?? 'Custom'
    : '';

  return (
    <div data-theme="drinking" className="min-h-screen bg-[var(--bg-surface)] pb-12">
      <TopBar
        title="Drinking Games"
        onHelpClick={() => setHelpOpen(true)}
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => setScoreboardOpen(true)}
              className="pixel-btn pixel-btn--purple pixel-btn--sm"
            >
              Scores
            </button>
            <button
              type="button"
              onClick={() => setManagerOpen(true)}
              className="pixel-btn pixel-btn--sm"
            >
              Cards ({eligibleEntries.length})
            </button>
          </>
        }
      />

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        {storageWarning && (
          <div className="bg-[var(--pixel-orange)] text-[var(--pixel-black)] border-4 border-[var(--pixel-black)] px-4 py-2 font-body text-xl">
            Private browsing is on, so custom cards and settings will not be saved after you
            close this tab.
          </div>
        )}

        {/* MODE + DRINKING/NON-ALC CONTROLS */}
        <section className="pixel-panel p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode('punishment')}
              className={`pixel-btn pixel-btn--sm ${mode === 'punishment' ? 'pixel-btn--warning' : 'pixel-btn--ghost'
                }`}
            >
              Punishment
            </button>
            <button
              type="button"
              onClick={() => setMode('relation')}
              className={`pixel-btn pixel-btn--sm ${mode === 'relation' ? 'pixel-btn--warning' : 'pixel-btn--ghost'
                }`}
            >
              Relation
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              updateStorage({
                ...storage,
                preferences: {
                  ...storage.preferences,
                  nonAlcoholicMode: !nonAlc,
                },
              })
            }
            className={`pixel-btn pixel-btn--sm ${nonAlc ? 'pixel-btn--primary' : 'pixel-btn--purple'
              }`}
          >
            {nonAlc ? 'Non-alcoholic' : 'Drinking'}
          </button>
        </section>

        {/* PLAYERS ROSTER */}
        <section className="pixel-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[11px] text-[var(--accent-secondary)]">
              Players ({players.length})
            </h2>
            <span className="font-body text-lg text-[var(--text-secondary)]">
              {mode === 'punishment'
                ? 'Add at least 2 players to spin'
                : 'Optional — add names to keep score'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {players.map((p) => (
              <span
                key={p.id}
                className="inline-flex items-center gap-2 bg-[var(--pixel-black)] border-2 border-[var(--pixel-gray-dark)] px-3 py-1 font-body text-xl"
              >
                <span>{p.name}</span>
                <button
                  type="button"
                  onClick={() => removePlayer(p.id)}
                  className="font-display text-[10px] text-[var(--pixel-red)] cursor-pointer"
                  aria-label={`Remove ${p.name}`}
                >
                  X
                </button>
              </span>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              addPlayer();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newPlayerName}
              onChange={(e) => setNewPlayerName(e.target.value)}
              placeholder="Player name"
              maxLength={20}
              className="pixel-input flex-1"
            />
            <button
              type="submit"
              disabled={!newPlayerName.trim() || players.length >= 16}
              className="pixel-btn pixel-btn--primary pixel-btn--sm"
            >
              Add
            </button>
          </form>
        </section>

        {/* OUTCOME BANNER */}
        {lastOutcomeBanner && (
          <div className="pixel-card p-3 text-center border-[var(--pixel-lime)]">
            <p className="font-display text-xs text-[var(--pixel-lime)] leading-relaxed">
              {lastOutcomeBanner}
            </p>
          </div>
        )}

        {/* EMPTY DECK WARNING */}
        {eligibleEntries.length === 0 ? (
          <section className="pixel-panel p-8 text-center space-y-4">
            <p className="font-display text-xs text-[var(--pixel-orange)] leading-relaxed">
              No cards turned on for this mode
            </p>
            <p className="font-body text-xl text-[var(--text-secondary)]">
              Turn on a category or add your own cards to start playing.
            </p>
            <button
              type="button"
              onClick={() => setManagerOpen(true)}
              className="pixel-btn pixel-btn--primary"
            >
              Manage cards
            </button>
          </section>
        ) : mode === 'punishment' ? (
          /* PUNISHMENT MODE STAGE */
          <section className="pixel-panel p-6 space-y-6">
            {!currentEntry ? (
              <div className="flex flex-col items-center gap-5">
                {players.length >= 2 ? (
                  <PlayerWheel players={players} onResult={handleWheelResult} />
                ) : (
                  <div className="text-center space-y-4 py-4">
                    <p className="font-body text-2xl text-[var(--text-secondary)]">
                      Add 2 or more players to spin the wheel, or draw a card now.
                    </p>
                    <button
                      type="button"
                      onClick={handleQuickDraw}
                      className="pixel-btn pixel-btn--warning"
                    >
                      Draw a card
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                {activePlayer && (
                  <div className="text-center">
                    <span className="pixel-badge bg-[var(--pixel-yellow)] text-[var(--pixel-black)] text-xs px-3 py-1.5">
                      {activePlayer.name}&apos;s turn
                    </span>
                  </div>
                )}

                <div className="pixel-dialog-box p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="pixel-badge bg-[var(--pixel-purple)] text-[var(--pixel-white)]">
                      {currentEntry.type}
                    </span>
                    <span className="pixel-badge bg-[var(--pixel-navy)] text-[var(--pixel-white)]">
                      {currentCategoryName}
                    </span>
                  </div>

                  <p className="font-body text-2xl sm:text-3xl leading-snug text-[var(--pixel-black)]">
                    {currentEntry.text}
                  </p>

                  <div className="pt-3 border-t-4 border-dashed border-[var(--pixel-gray-light)] font-body text-xl text-[var(--pixel-red)]">
                    If you skip:{' '}
                    <strong>
                      {nonAlc
                        ? currentEntry.nonAlcoholicPenalty ?? 'Lose 1 point or do 5 jumping jacks'
                        : currentEntry.drinkingPenalty ?? 'Take 2 sips'}
                    </strong>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => resolvePunishment(true)}
                    className="pixel-btn pixel-btn--primary py-4"
                  >
                    Done (+1)
                  </button>
                  <button
                    type="button"
                    onClick={() => resolvePunishment(false)}
                    className="pixel-btn pixel-btn--danger py-4"
                  >
                    Skip ({nonAlc ? 'Penalty' : 'Drink'})
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          /* RELATION MODE STAGE */
          <section className="pixel-panel p-6 space-y-6">
            {!currentEntry ? (
              <div className="text-center py-6 space-y-4">
                <p className="font-body text-2xl text-[var(--text-secondary)]">
                  Read each card out loud. If it applies to you, take the drink or penalty.
                </p>
                <button
                  type="button"
                  onClick={handleQuickDraw}
                  className="pixel-btn pixel-btn--warning py-4 px-8"
                >
                  Draw a card
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="pixel-dialog-box p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="pixel-badge bg-[var(--pixel-blue)] text-[var(--pixel-white)]">
                      {currentEntry.type}
                    </span>
                    <span className="pixel-badge bg-[var(--pixel-navy)] text-[var(--pixel-white)]">
                      {currentCategoryName}
                    </span>
                  </div>

                  <p className="font-body text-2xl sm:text-3xl leading-snug text-[var(--pixel-black)]">
                    {currentEntry.text}
                  </p>

                  <div className="pt-3 border-t-4 border-dashed border-[var(--pixel-gray-light)] flex items-center justify-between gap-2">
                    <span className="font-body text-xl text-[var(--pixel-purple)]">
                      <strong>
                        {nonAlc
                          ? currentEntry.nonAlcoholicPenalty ?? 'Take 1 penalty if this applies to you'
                          : currentEntry.drinkingPenalty ?? 'Take 1 sip if this applies to you'}
                      </strong>
                    </span>
                    <span className="font-display text-[10px] text-[var(--pixel-gray)] pixel-blink">
                      ▼
                    </span>
                  </div>
                </div>

                {players.length > 0 && (
                  <div className="space-y-2">
                    <p className="font-display text-[10px] text-[var(--text-secondary)]">
                      Tap anyone it applies to (optional):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {players.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => addPenaltyToPlayer(p.id)}
                          className="pixel-btn pixel-btn--ghost pixel-btn--sm"
                        >
                          {p.name} ({p.penalties})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleQuickDraw}
                  className="pixel-btn pixel-btn--primary w-full py-4"
                >
                  Next card
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      {/* CONTENT MANAGER */}
      <ContentManagerModal
        open={managerOpen}
        onClose={() => setManagerOpen(false)}
        activeMode={mode}
        storage={storage}
        categories={categories}
        entries={allEntries}
        onUpdateStorage={updateStorage}
        onRequestAgeGate={(catId) => setAgeGatePendingCat(catId ?? null)}
      />

      {/* 18+ AGE GATE MODAL */}
      <PixelModal
        open={ageGatePendingCat !== undefined}
        onClose={() => setAgeGatePendingCat(undefined)}
        title="18+ Content"
      >
        <div className="space-y-5">
          <p className="font-body text-2xl text-[var(--pixel-white)]">
            These categories include mature content. Please confirm everyone playing is{' '}
            <strong>18 or older</strong>.
          </p>
          <p className="font-body text-lg text-[var(--text-secondary)]">
            Your choice is saved on this device. You can lock 18+ categories again anytime in
            Manage cards.
          </p>
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => setAgeGatePendingCat(undefined)}
              className="pixel-btn pixel-btn--ghost pixel-btn--sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmAgeGate}
              className="pixel-btn pixel-btn--danger pixel-btn--sm"
            >
              Confirm 18+
            </button>
          </div>
        </div>
      </PixelModal>

      {/* SCOREBOARD MODAL */}
      <PixelModal
        open={scoreboardOpen}
        onClose={() => setScoreboardOpen(false)}
        title="Scoreboard"
      >
        <div className="space-y-4">
          {players.length === 0 ? (
            <p className="font-body text-xl text-[var(--text-secondary)]">
              Add players to track scores.
            </p>
          ) : (
            <div className="space-y-2">
              {[...players]
                .sort((a, b) => b.completed - a.completed || a.penalties - b.penalties)
                .map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between bg-[var(--pixel-black)] border-2 border-[var(--pixel-gray-dark)] px-4 py-2"
                  >
                    <span className="font-display text-xs text-[var(--pixel-yellow)]">
                      #{idx + 1} {p.name}
                    </span>
                    <div className="flex gap-3 font-body text-xl">
                      <span className="text-[var(--pixel-lime)]">Done: {p.completed}</span>
                      <span className="text-[var(--pixel-pink)]">
                        {nonAlc ? 'Penalties' : 'Drinks'}: {p.penalties}
                      </span>
                    </div>
                  </div>
                ))}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setPlayers((prev) =>
                  prev.map((p) => ({ ...p, completed: 0, penalties: 0 }))
                )
              }
              className="pixel-btn pixel-btn--danger pixel-btn--sm"
            >
              Reset scores
            </button>
          </div>
        </div>
      </PixelModal>

      {/* HOW TO PLAY MODAL */}
      <PixelModal open={helpOpen} onClose={() => setHelpOpen(false)} title="How to play">
        <div className="space-y-4 font-body text-xl text-[var(--text-secondary)]">
          <p>
            <strong className="text-[var(--pixel-yellow)]">Punishment:</strong> Add 2 or more
            players and spin the wheel. The selected player completes the prompt or takes the
            penalty.
          </p>
          <p>
            <strong className="text-[var(--pixel-cyan)]">Relation:</strong> Read the prompt out
            loud. Anyone it applies to takes the drink or penalty.
          </p>
          <p>
            <strong className="text-[var(--pixel-lime)]">Cards:</strong> Open <em>Cards</em>{' '}
            to enable or disable categories, unlock 18+ content, add your own cards, or export
            and import backups. Changes are saved in your browser.
          </p>
        </div>
      </PixelModal>
    </div>
  );
}
