import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PixelModal } from '../../platform/components/PixelModal';
import { TopBar } from '../../platform/components/TopBar';
import {
  clearSession,
  createRoom,
  getPhotoUrl,
  getWebSocketUrl,
  joinRoom,
  loadSession,
  saveSession,
  uploadPhoto,
} from './api';
import { CameraCapture } from './CameraCapture';
import { QRCodeBox } from './QRCodeBox';
import type {
  JudgingMode,
  LeaderMode,
  PublicRoomState,
  ServerMessage,
  SessionCredentials,
} from './types';

const RANDOM_OBJECTIVES = [
  'Something red and round',
  'A mug with text on it',
  'A pair of mismatched socks',
  'A book older than 10 years',
  'Something smaller than a coin',
  'A spoon',
  'A houseplant or leaf',
  'A shoe with laces',
  'Something transparent',
  'A handwritten note',
  'A remote control',
  'A hat or cap',
  'Something made of wood',
  'A keychain with at least 2 keys',
  'A water bottle',
  'Something yellow',
  'A pillow',
  'A charging cable',
  'Something with a zipper',
  'A snack or fruit',
];

function CountdownBar({ endsAt, totalSec }: { endsAt: number | null; totalSec: number }) {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    endsAt ? Math.max(0, endsAt - Date.now()) : 0
  );

  useEffect(() => {
    if (!endsAt) {
      setRemainingMs(0);
      return;
    }
    const update = () => setRemainingMs(Math.max(0, endsAt - Date.now()));
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [endsAt]);

  if (!endsAt) return null;
  const secs = Math.ceil(remainingMs / 1000);
  const pct = Math.min(100, Math.max(0, (remainingMs / (totalSec * 1000)) * 100));
  const barColor =
    pct > 50 ? 'var(--pixel-green)' : pct > 20 ? 'var(--pixel-yellow)' : 'var(--pixel-red)';

  return (
    <div className="space-y-1">
      <div className="flex justify-between font-display text-[10px]">
        <span className="text-[var(--text-secondary)]">Time remaining</span>
        <span style={{ color: barColor }}>{secs}s</span>
      </div>
      <div className="h-5 bg-[var(--pixel-black)] border-4 border-[var(--pixel-gray-dark)] p-0.5">
        <div
          className="h-full transition-[width] duration-200"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>
    </div>
  );
}

export function ScavengerHuntPage() {
  const { code: urlCode } = useParams<{ code?: string }>();
  const navigate = useNavigate();

  const [creds, setCreds] = useState<SessionCredentials | null>(() => {
    const saved = loadSession();
    if (saved && (!urlCode || saved.roomCode === urlCode.toUpperCase())) {
      return saved;
    }
    return null;
  });
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  // Entry form
  const [displayName, setDisplayName] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState(urlCode?.toUpperCase() ?? '');
  const [entryMode, setEntryMode] = useState<'create' | 'join'>(urlCode ? 'join' : 'create');
  const [busy, setBusy] = useState(false);

  // Gameplay inputs & feedback
  const [objectiveInput, setObjectiveInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    document.title = 'Scavenger Hunt — Party-Fun';
  }, []);

  useEffect(() => {
    if (urlCode) {
      setJoinCodeInput(urlCode.toUpperCase());
      setEntryMode('join');
    }
  }, [urlCode]);

  const sendMessage = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  // WebSocket connection with automatic reconnect
  useEffect(() => {
    if (!creds) return;
    let disposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(getWebSocketUrl(creds.roomCode, creds.sessionToken));
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        reconnectAttempt = 0;
        setWsConnected(true);
        setErrorMsg(null);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'PING' }));
          }
        }, 25_000);
      };

      ws.onmessage = (event) => {
        if (disposed || typeof event.data !== 'string') return;
        try {
          const msg = JSON.parse(event.data) as ServerMessage;
          if (msg.type === 'STATE') {
            setRoom(msg.state);
          } else if (msg.type === 'ERROR') {
            setErrorMsg(msg.message);
          } else if (msg.type === 'ROOM_CLOSED') {
            setNoticeMsg(msg.reason);
            clearSession();
            setCreds(null);
            setRoom(null);
          }
        } catch {
          // Ignore malformed server payload
        }
      };

      ws.onclose = (ev) => {
        if (pingTimer) window.clearInterval(pingTimer);
        setWsConnected(false);
        if (disposed) return;
        if (ev.code === 1000 && ev.reason === 'Reconnected') return;
        // Exponential backoff reconnect up to 8s
        const delay = Math.min(8000, 1000 * Math.pow(2, reconnectAttempt));
        reconnectAttempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      if (wsRef.current) {
        wsRef.current.close(1000, 'Left page');
        wsRef.current = null;
      }
    };
  }, [creds]);

  const handleCreateOrJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);
    const name = displayName.trim();
    if (!name) {
      setErrorMsg('Please enter your name.');
      return;
    }

    setBusy(true);
    try {
      const res =
        entryMode === 'create'
          ? await createRoom(name)
          : await joinRoom(joinCodeInput, name);
      const nextCreds: SessionCredentials = {
        roomCode: res.roomCode,
        playerId: res.playerId,
        sessionToken: res.sessionToken,
      };
      saveSession(nextCreds);
      setCreds(nextCreds);
      setRoom(res.state);
      navigate('/scavenger', { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not connect to the game server.'
      );
    } finally {
      setBusy(false);
    }
  };

  const leaveRoom = () => {
    clearSession();
    setCreds(null);
    setRoom(null);
    setErrorMsg(null);
  };

  const me = useMemo(
    () => room?.players.find((p) => p.id === room.viewerId) ?? null,
    [room]
  );
  const currentLeader = useMemo(
    () => room?.players.find((p) => p.id === room.currentLeaderId) ?? null,
    [room]
  );
  const isHost = Boolean(me?.isHost);
  const isLeader = Boolean(room && me && room.currentLeaderId === me.id);

  const pickRandomObjective = () => {
    const pick = RANDOM_OBJECTIVES[Math.floor(Math.random() * RANDOM_OBJECTIVES.length)];
    setObjectiveInput(pick);
  };

  const handleSubmitObjective = (e: React.FormEvent) => {
    e.preventDefault();
    const obj = objectiveInput.trim();
    if (!obj) return;
    sendMessage({ type: 'SET_OBJECTIVE', objective: obj });
    setObjectiveInput('');
  };

  const handlePhotoSubmit = async (blob: Blob) => {
    if (!creds) return;
    await uploadPhoto(creds.roomCode, creds.sessionToken, blob);
    setNoticeMsg('Photo submitted.');
  };

  const eligibleSubmitCount = useMemo(() => {
    if (!room) return { submitted: 0, total: 0 };
    const eligible = room.players.filter(
      (p) => p.connected && p.id !== room.currentLeaderId && !p.isSpectating
    );
    const submitted = eligible.filter((p) => p.hasSubmitted).length;
    return { submitted, total: eligible.length };
  }, [room]);

  return (
    <div data-theme="scavenger" className="min-h-screen bg-[var(--bg-surface)] pb-12">
      <TopBar
        title="Scavenger Hunt"
        onHelpClick={() => setHelpOpen(true)}
        rightSlot={
          room ? (
            <>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="pixel-btn pixel-btn--ghost pixel-btn--sm"
              >
                Room: {room.roomCode}
              </button>
              <button
                type="button"
                onClick={leaveRoom}
                className="pixel-btn pixel-btn--danger pixel-btn--sm"
              >
                Leave
              </button>
            </>
          ) : undefined
        }
      />

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
        {errorMsg && (
          <div className="bg-[var(--pixel-red)] text-[var(--pixel-white)] border-4 border-[var(--pixel-black)] px-4 py-2 font-body text-xl flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="font-display text-[10px] px-2 cursor-pointer"
            >
              X
            </button>
          </div>
        )}

        {noticeMsg && (
          <div className="bg-[var(--pixel-navy)] text-[var(--pixel-lime)] border-4 border-[var(--pixel-gray-dark)] px-4 py-2 font-body text-xl flex items-center justify-between gap-2">
            <span>{noticeMsg}</span>
            <button
              type="button"
              onClick={() => setNoticeMsg(null)}
              className="font-display text-[10px] px-2 cursor-pointer"
            >
              X
            </button>
          </div>
        )}

        {/* ENTRY SCREEN */}
        {!room ? (
          <section className="pixel-panel p-6 space-y-6 max-w-lg mx-auto">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEntryMode('create')}
                className={`pixel-btn pixel-btn--sm flex-1 ${
                  entryMode === 'create' ? 'pixel-btn--warning' : 'pixel-btn--ghost'
                }`}
              >
                Create lobby
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('join')}
                className={`pixel-btn pixel-btn--sm flex-1 ${
                  entryMode === 'join' ? 'pixel-btn--warning' : 'pixel-btn--ghost'
                }`}
              >
                Join lobby
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateOrJoin(e)} className="space-y-4">
              <div>
                <label className="block font-display text-[10px] text-[var(--text-secondary)] mb-2">
                  Your name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Enter your name"
                  maxLength={20}
                  className="pixel-input"
                  required
                />
              </div>

              {entryMode === 'join' && (
                <div>
                  <label className="block font-display text-[10px] text-[var(--text-secondary)] mb-2">
                    Room code
                  </label>
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) =>
                      setJoinCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                    }
                    placeholder="4-letter code"
                    maxLength={4}
                    className="pixel-input tracking-widest uppercase"
                    required
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="pixel-btn pixel-btn--primary w-full py-4"
              >
                {busy
                  ? 'Connecting...'
                  : entryMode === 'create'
                    ? 'Create lobby'
                    : 'Join lobby'}
              </button>
            </form>
          </section>
        ) : (
          <>
            {/* CONNECTION WARNING */}
            {!wsConnected && (
              <div className="bg-[var(--pixel-yellow)] text-[var(--pixel-black)] border-4 border-[var(--pixel-black)] px-4 py-2 font-body text-xl">
                Reconnecting to room {room.roomCode}...
              </div>
            )}

            {/* PHASE 1: LOBBY */}
            {room.phase === 'LOBBY' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <section className="pixel-panel p-5 space-y-4 text-center">
                  <p className="font-display text-[10px] text-[var(--text-secondary)]">
                    Room code
                  </p>
                  <p className="font-display text-3xl text-[var(--pixel-yellow)] tracking-widest">
                    {room.roomCode}
                  </p>
                  <QRCodeBox roomCode={room.roomCode} />
                </section>

                <section className="pixel-panel p-5 space-y-5">
                  <div>
                    <h2 className="font-display text-xs text-[var(--accent-primary)] mb-3">
                      Players ({room.players.length}/{room.config.maxPlayers})
                    </h2>
                    <ul className="space-y-2">
                      {room.players.map((p) => (
                        <li
                          key={p.id}
                          className="flex items-center justify-between bg-[var(--pixel-black)] border-2 border-[var(--pixel-gray-dark)] px-3 py-1.5"
                        >
                          <span className="flex items-center gap-2 font-body text-xl">
                            <span
                              className={`inline-block w-3 h-3 ${
                                p.connected ? 'bg-[var(--pixel-lime)]' : 'bg-[var(--pixel-gray)]'
                              }`}
                              title={p.connected ? 'Connected' : 'Disconnected'}
                            />
                            {p.name}
                            {p.id === room.viewerId && ' (You)'}
                          </span>
                          {p.isHost && (
                            <span className="pixel-badge bg-[var(--pixel-yellow)] text-[var(--pixel-black)]">
                              Host
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* GAME SETTINGS */}
                  <div className="space-y-3 pt-3 border-t-4 border-[var(--pixel-gray-dark)]">
                    <h3 className="font-display text-[10px] text-[var(--text-secondary)]">
                      Game settings
                    </h3>

                    <div className="grid grid-cols-1 gap-3 font-body text-lg">
                      <label className="flex items-center justify-between gap-2">
                        <span>Leader rotation</span>
                        <select
                          disabled={!isHost}
                          value={room.config.leaderMode}
                          onChange={(e) =>
                            sendMessage({
                              type: 'UPDATE_CONFIG',
                              config: { leaderMode: e.target.value as LeaderMode },
                            })
                          }
                          className="pixel-input w-auto text-base py-1"
                        >
                          <option value="alternating">Alternating</option>
                          <option value="permanent">Host only</option>
                        </select>
                      </label>

                      <label className="flex items-center justify-between gap-2">
                        <span>Winner selection</span>
                        <select
                          disabled={!isHost}
                          value={room.config.judgingMode}
                          onChange={(e) =>
                            sendMessage({
                              type: 'UPDATE_CONFIG',
                              config: { judgingMode: e.target.value as JudgingMode },
                            })
                          }
                          className="pixel-input w-auto text-base py-1"
                        >
                          <option value="voting">Player voting</option>
                          <option value="leader_only">Leader chooses</option>
                        </select>
                      </label>

                      <label className="flex items-center justify-between gap-2">
                        <span>Rounds</span>
                        <select
                          disabled={!isHost}
                          value={room.config.totalRounds}
                          onChange={(e) =>
                            sendMessage({
                              type: 'UPDATE_CONFIG',
                              config: { totalRounds: Number(e.target.value) },
                            })
                          }
                          className="pixel-input w-auto text-base py-1"
                        >
                          {[3, 5, 8, 10, 15].map((n) => (
                            <option key={n} value={n}>
                              {n} rounds
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="flex items-center justify-between gap-2">
                        <span>Round timer</span>
                        <select
                          disabled={!isHost}
                          value={room.config.huntDurationSec}
                          onChange={(e) =>
                            sendMessage({
                              type: 'UPDATE_CONFIG',
                              config: { huntDurationSec: Number(e.target.value) },
                            })
                          }
                          className="pixel-input w-auto text-base py-1"
                        >
                          {[45, 60, 90, 120, 180].map((s) => (
                            <option key={s} value={s}>
                              {s} seconds
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  {isHost ? (
                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => sendMessage({ type: 'START_GAME' })}
                        disabled={room.players.filter((p) => p.connected).length < 2}
                        className="pixel-btn pixel-btn--primary flex-1"
                      >
                        Start game
                      </button>
                      <button
                        type="button"
                        onClick={() => sendMessage({ type: 'CLOSE_ROOM' })}
                        className="pixel-btn pixel-btn--danger pixel-btn--sm"
                      >
                        Close room
                      </button>
                    </div>
                  ) : (
                    <p className="font-body text-xl text-[var(--text-secondary)] text-center">
                      Waiting for the host to start the game.
                    </p>
                  )}
                </section>
              </div>
            )}

            {/* ACTIVE GAME HUD */}
            {room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER' && (
              <section className="pixel-card p-3 flex flex-wrap items-center justify-between gap-3">
                <span className="font-display text-[11px] text-[var(--pixel-cyan)]">
                  Round {room.roundNumber} of {room.config.totalRounds}
                </span>
                <span className="font-display text-[11px] text-[var(--pixel-yellow)]">
                  Leader: {currentLeader?.name ?? '—'}
                </span>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => sendMessage({ type: 'END_GAME' })}
                    className="pixel-btn pixel-btn--danger pixel-btn--sm"
                  >
                    End game
                  </button>
                )}
              </section>
            )}

            {/* PHASE 2: PICKING OBJECTIVE */}
            {room.phase === 'PICKING_OBJECTIVE' && (
              <section className="pixel-panel p-6 space-y-5">
                <CountdownBar endsAt={room.phaseEndsAt} totalSec={60} />

                {isLeader ? (
                  <form onSubmit={handleSubmitObjective} className="space-y-4">
                    <h2 className="font-display text-xs text-[var(--pixel-yellow)]">
                      Your turn as leader
                    </h2>
                    <p className="font-body text-xl text-[var(--text-secondary)]">
                      Enter an object or item for other players to find and photograph.
                    </p>
                    <input
                      type="text"
                      value={objectiveInput}
                      onChange={(e) => setObjectiveInput(e.target.value)}
                      placeholder="For example: Something blue and round"
                      maxLength={120}
                      className="pixel-input"
                      required
                    />
                    <div className="flex flex-wrap gap-3">
                      <button type="submit" className="pixel-btn pixel-btn--primary flex-1">
                        Start round
                      </button>
                      <button
                        type="button"
                        onClick={pickRandomObjective}
                        className="pixel-btn pixel-btn--ghost pixel-btn--sm"
                      >
                        Random idea
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="text-center py-6 space-y-2">
                    <h2 className="font-display text-xs text-[var(--pixel-yellow)]">
                      Waiting for {currentLeader?.name ?? 'leader'}
                    </h2>
                    <p className="font-body text-xl text-[var(--text-secondary)]">
                      The leader is choosing the next item to find.
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* PHASE 3: HUNTING */}
            {room.phase === 'HUNTING' && (
              <section className="pixel-panel p-6 space-y-5">
                <div className="pixel-dialog-box p-4 text-center space-y-1">
                  <p className="font-display text-[10px] text-[var(--pixel-gray)]">Find this item</p>
                  <p className="font-body text-3xl text-[var(--pixel-black)]">
                    {room.currentObjective}
                  </p>
                </div>

                <CountdownBar
                  endsAt={room.phaseEndsAt}
                  totalSec={room.config.huntDurationSec}
                />

                <p className="font-display text-[10px] text-[var(--text-secondary)] text-center">
                  Submissions: {eligibleSubmitCount.submitted} / {eligibleSubmitCount.total}
                </p>

                {isLeader ? (
                  <p className="font-body text-xl text-center text-[var(--text-secondary)] py-4">
                    You are the leader this round. Waiting for players to submit their photos.
                  </p>
                ) : me?.isSpectating ? (
                  <p className="font-body text-xl text-center text-[var(--text-secondary)] py-4">
                    You joined mid-round. You will play in the next round.
                  </p>
                ) : (
                  <CameraCapture
                    roundNumber={room.roundNumber}
                    hasSubmitted={Boolean(me?.hasSubmitted)}
                    onSubmitPhoto={handlePhotoSubmit}
                  />
                )}
              </section>
            )}

            {/* PHASE 4: JUDGING */}
            {room.phase === 'JUDGING' && creds && (
              <section className="pixel-panel p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xs text-[var(--pixel-yellow)]">
                      {room.config.judgingMode === 'voting'
                        ? 'Vote for the best photo'
                        : isLeader
                          ? 'Select the winning photo'
                          : `${currentLeader?.name ?? 'Leader'} is choosing the winner`}
                    </h2>
                    <p className="font-body text-xl text-[var(--text-secondary)]">
                      Item: {room.currentObjective}
                    </p>
                  </div>
                </div>

                {room.config.judgingMode === 'voting' && (
                  <CountdownBar
                    endsAt={room.phaseEndsAt}
                    totalSec={room.config.voteDurationSec}
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {room.submissions.map((sub, idx) => {
                    const isOwn = sub.playerId === room.viewerId;
                    const isVoted = room.viewerVoteSubmissionId === sub.id;
                    return (
                      <div
                        key={sub.id}
                        className={`pixel-card p-3 space-y-3 ${
                          !sub.isValid ? 'opacity-50' : ''
                        }`}
                      >
                        <div className="bg-[var(--pixel-black)] border-2 border-[var(--pixel-gray-dark)] aspect-[4/3] flex items-center justify-center overflow-hidden">
                          <img
                            src={getPhotoUrl(creds.roomCode, sub.id, creds.sessionToken)}
                            alt={`Submission ${idx + 1}`}
                            className="w-full h-full object-contain photo-crisp"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2 font-body text-lg">
                          <span>
                            {sub.playerName ?? `Photo #${idx + 1}`}
                          </span>
                          <span className="pixel-badge bg-[var(--pixel-navy)] text-[var(--pixel-white)]">
                            #{sub.arrivalRank}
                          </span>
                        </div>

                        {room.config.judgingMode === 'voting' ? (
                          <button
                            type="button"
                            disabled={
                              isOwn ||
                              Boolean(room.viewerVoteSubmissionId) ||
                              Boolean(me?.isSpectating)
                            }
                            onClick={() =>
                              sendMessage({ type: 'CAST_VOTE', submissionId: sub.id })
                            }
                            className={`pixel-btn pixel-btn--sm w-full ${
                              isVoted ? 'pixel-btn--primary' : ''
                            }`}
                          >
                            {isVoted ? 'Voted' : isOwn ? 'Your photo' : 'Vote'}
                          </button>
                        ) : isLeader ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={!sub.isValid}
                              onClick={() =>
                                sendMessage({
                                  type: 'LEADER_PICK_WINNER',
                                  submissionId: sub.id,
                                })
                              }
                              className="pixel-btn pixel-btn--primary pixel-btn--sm flex-1"
                            >
                              Pick winner
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                sendMessage({
                                  type: 'TOGGLE_SUBMISSION_VALID',
                                  submissionId: sub.id,
                                  isValid: !sub.isValid,
                                })
                              }
                              className="pixel-btn pixel-btn--danger pixel-btn--sm"
                            >
                              {sub.isValid ? 'Invalid' : 'Restore'}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* PHASE 5: ROUND RESULTS */}
            {room.phase === 'ROUND_RESULTS' && room.lastRoundSummary && creds && (
              <section className="pixel-panel p-6 space-y-5">
                <div className="text-center space-y-2">
                  <h2 className="font-display text-sm text-[var(--pixel-yellow)]">
                    Round {room.lastRoundSummary.roundNumber} results
                  </h2>
                  <p className="font-body text-2xl text-[var(--pixel-white)]">
                    {room.lastRoundSummary.winnerPlayerName
                      ? `Winner: ${room.lastRoundSummary.winnerPlayerName}`
                      : 'No valid submissions this round.'}
                  </p>
                </div>

                {room.lastRoundSummary.awards.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {room.lastRoundSummary.awards.map((award) => {
                      const isWinner =
                        award.submissionId === room.lastRoundSummary?.winnerSubmissionId;
                      return (
                        <div
                          key={award.submissionId}
                          className={`pixel-card p-3 space-y-2 ${
                            isWinner ? 'border-[var(--pixel-yellow)]' : ''
                          }`}
                        >
                          <div className="bg-[var(--pixel-black)] border-2 border-[var(--pixel-gray-dark)] aspect-[4/3] flex items-center justify-center overflow-hidden">
                            <img
                              src={getPhotoUrl(
                                creds.roomCode,
                                award.submissionId,
                                creds.sessionToken
                              )}
                              alt={`Submission by ${award.playerName}`}
                              className="w-full h-full object-contain photo-crisp"
                            />
                          </div>
                          <div className="flex items-center justify-between font-body text-xl">
                            <strong>{award.playerName}</strong>
                            <span className="text-[var(--pixel-lime)]">
                              +{award.pointsAwarded} pts
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {room.config.judgingMode === 'voting' && (
                              <span className="pixel-badge bg-[var(--pixel-blue)] text-[var(--pixel-white)]">
                                {award.votes} {award.votes === 1 ? 'vote' : 'votes'}
                              </span>
                            )}
                            {award.reasons.map((r) => (
                              <span
                                key={r}
                                className="pixel-badge bg-[var(--pixel-navy)] text-[var(--pixel-white)]"
                              >
                                {r}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {(isHost || isLeader) && (
                  <button
                    type="button"
                    onClick={() => sendMessage({ type: 'NEXT_ROUND' })}
                    className="pixel-btn pixel-btn--primary w-full py-4"
                  >
                    {room.roundNumber >= room.config.totalRounds
                      ? 'View final leaderboard'
                      : 'Next round'}
                  </button>
                )}
              </section>
            )}

            {/* PHASE 6: GAME OVER */}
            {room.phase === 'GAME_OVER' && (
              <section className="pixel-panel p-6 space-y-5">
                <h2 className="font-display text-sm text-[var(--pixel-yellow)] text-center">
                  Final leaderboard
                </h2>
                <div className="space-y-2">
                  {[...room.players]
                    .sort((a, b) => b.score - a.score)
                    .map((p, idx) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between bg-[var(--pixel-black)] border-2 border-[var(--pixel-gray-dark)] px-4 py-2"
                      >
                        <span className="font-display text-xs text-[var(--pixel-white)]">
                          #{idx + 1} {p.name}
                        </span>
                        <span className="font-display text-xs text-[var(--pixel-lime)]">
                          {p.score} pts
                        </span>
                      </div>
                    ))}
                </div>

                {isHost ? (
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => sendMessage({ type: 'PLAY_AGAIN' })}
                      className="pixel-btn pixel-btn--primary flex-1"
                    >
                      Play again
                    </button>
                    <button
                      type="button"
                      onClick={() => sendMessage({ type: 'CLOSE_ROOM' })}
                      className="pixel-btn pixel-btn--danger pixel-btn--sm"
                    >
                      Close room
                    </button>
                  </div>
                ) : (
                  <p className="font-body text-xl text-center text-[var(--text-secondary)]">
                    Waiting for the host to start a new game or close the room.
                  </p>
                )}
              </section>
            )}

            {/* LIVE SCOREBOARD STRIP DURING GAME */}
            {room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER' && (
              <section className="pixel-card p-4 space-y-2">
                <h3 className="font-display text-[10px] text-[var(--text-secondary)]">
                  Scores
                </h3>
                <div className="flex flex-wrap gap-2">
                  {[...room.players]
                    .sort((a, b) => b.score - a.score)
                    .map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-2 bg-[var(--pixel-black)] border-2 border-[var(--pixel-gray-dark)] px-3 py-1 font-body text-lg"
                      >
                        <span
                          className={`inline-block w-2.5 h-2.5 ${
                            p.connected ? 'bg-[var(--pixel-lime)]' : 'bg-[var(--pixel-gray)]'
                          }`}
                        />
                        <span>{p.name}</span>
                        <strong className="text-[var(--pixel-yellow)]">{p.score}</strong>
                      </span>
                    ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* QR CODE MODAL */}
      {room && (
        <PixelModal open={qrOpen} onClose={() => setQrOpen(false)} title={`Room ${room.roomCode}`}>
          <div className="py-2 text-center space-y-3">
            <p className="font-body text-xl text-[var(--text-secondary)]">
              Scan this QR code or enter code <strong>{room.roomCode}</strong> to join.
            </p>
            <QRCodeBox roomCode={room.roomCode} />
          </div>
        </PixelModal>
      )}

      {/* HOW TO PLAY MODAL */}
      <PixelModal open={helpOpen} onClose={() => setHelpOpen(false)} title="How to play">
        <div className="space-y-3 font-body text-xl text-[var(--text-secondary)]">
          <p>
            <strong className="text-[var(--pixel-yellow)]">1. Create or join a lobby:</strong>{' '}
            Share the 4-letter code or QR code with your friends.
          </p>
          <p>
            <strong className="text-[var(--pixel-cyan)]">2. Find the item:</strong> The round
            leader chooses an object. Everyone else races the timer to take or upload a photo.
          </p>
          <p>
            <strong className="text-[var(--pixel-lime)]">3. Judge and score:</strong> Players
            vote on anonymous photos (or the leader chooses the winner). Winners earn 100 points,
            plus speed bonuses for the 1st (+30) and 2nd (+15) valid submissions.
          </p>
          <p>
            <strong className="text-[var(--pixel-pink)]">Privacy:</strong> All submitted photos
            are temporary and automatically deleted after each round and when the room closes.
          </p>
        </div>
      </PixelModal>
    </div>
  );
}
