import type { PublicRoomState, SessionCredentials } from './types';

const SESSION_KEY = 'partyfun:scavenger:session';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_SCAVENGER_API_URL as string | undefined;
  return (configured ?? 'http://localhost:8787').replace(/\/+$/, '');
}

export function getWebSocketUrl(roomCode: string, token: string): string {
  const httpBase = getApiBaseUrl();
  const wsBase = httpBase.replace(/^http/, 'ws');
  return `${wsBase}/api/rooms/${encodeURIComponent(roomCode)}/ws?token=${encodeURIComponent(token)}`;
}

export function getPhotoUrl(roomCode: string, photoId: string, token: string): string {
  return `${getApiBaseUrl()}/api/rooms/${encodeURIComponent(roomCode)}/photos/${encodeURIComponent(photoId)}?token=${encodeURIComponent(token)}`;
}

export function saveSession(creds: SessionCredentials): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(creds));
  } catch {
    // Ignore sessionStorage errors
  }
}

export function loadSession(): SessionCredentials | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionCredentials>;
    if (parsed.roomCode && parsed.playerId && parsed.sessionToken) {
      return parsed as SessionCredentials;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}

interface JoinResponse {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  state: PublicRoomState;
}

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function createRoom(displayName: string): Promise<JoinResponse> {
  const res = await fetch(`${getApiBaseUrl()}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  const data = await parseJsonSafe<JoinResponse & { error?: string }>(res);
  if (!res.ok || !data) throw new Error(data?.error ?? 'Could not create lobby.');
  return data;
}

export async function joinRoom(roomCode: string, displayName: string): Promise<JoinResponse> {
  const normalized = roomCode.trim().toUpperCase();
  const res = await fetch(`${getApiBaseUrl()}/api/rooms/${encodeURIComponent(normalized)}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  const data = await parseJsonSafe<JoinResponse & { error?: string }>(res);
  if (!res.ok || !data) throw new Error(data?.error ?? 'Could not join lobby.');
  return data;
}

export async function uploadPhoto(
  roomCode: string,
  sessionToken: string,
  blob: Blob
): Promise<{ submissionId: string; arrivalRank: number }> {
  const res = await fetch(`${getApiBaseUrl()}/api/rooms/${encodeURIComponent(roomCode)}/photos`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sessionToken}`,
      'Content-Type': blob.type || 'image/jpeg',
    },
    body: blob,
  });
  const data = await parseJsonSafe<{ submissionId?: string; arrivalRank?: number; error?: string }>(
    res
  );
  if (!res.ok || !data) throw new Error(data?.error ?? 'Could not upload photo.');
  return {
    submissionId: data.submissionId ?? '',
    arrivalRank: data.arrivalRank ?? 1,
  };
}
