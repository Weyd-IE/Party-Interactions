import { useCallback, useEffect, useRef, useState } from 'react';
import { clearSession, getWebSocketUrl, loadSession, saveSession } from './api';
import type { PublicRoomState, ServerMessage, SessionCredentials } from './types';

export function useScavengerRoom(urlCode?: string) {
  const [creds, setCreds] = useState<SessionCredentials | null>(() => {
    const saved = loadSession();
    if (saved && (!urlCode || saved.roomCode === urlCode.toUpperCase())) {
      return saved;
    }
    return null;
  });
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);

  const sendMessage = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  useEffect(() => {
    if (!creds) return;
    let disposed = false;
    let everConnected = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(getWebSocketUrl(creds.roomCode, creds.sessionToken));
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        everConnected = true;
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
        if (ev.code === 1000 && (ev.reason === 'Reconnected' || ev.reason === 'Left room')) return;
        // Stop retrying stale sessions when the room never accepted the handshake
        if (!everConnected && reconnectAttempt >= 3) {
          clearSession();
          setCreds(null);
          setRoom(null);
          setNoticeMsg('That room is no longer available.');
          return;
        }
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

  const enterRoom = useCallback((nextCreds: SessionCredentials, initialState: PublicRoomState) => {
    saveSession(nextCreds);
    setCreds(nextCreds);
    setRoom(initialState);
  }, []);

  const leaveRoom = useCallback(() => {
    sendMessage({ type: 'LEAVE_ROOM' });
    clearSession();
    setCreds(null);
    setRoom(null);
    setErrorMsg(null);
  }, [sendMessage]);

  return {
    creds,
    room,
    wsConnected,
    errorMsg,
    setErrorMsg,
    noticeMsg,
    setNoticeMsg,
    sendMessage,
    enterRoom,
    leaveRoom,
  };
}
