'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type WsStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error';

interface UseWebSocketOptions {
  url: string;
  enabled?: boolean;
  /** Called for every incoming message (parsed JSON if possible, else raw string) */
  onMessage?: (data: unknown) => void;
  /** Exponential backoff base (ms) */
  reconnectBase?: number;
  /** Max backoff cap (ms) */
  reconnectMax?: number;
}

/**
 * Managed WebSocket connection with exponential-backoff reconnect.
 * Sends are queued while the socket isn't open — up to a small buffer
 * to prevent unbounded memory growth.
 */
export function useWebSocket({
  url,
  enabled = true,
  onMessage,
  reconnectBase = 1000,
  reconnectMax = 30000,
}: UseWebSocketOptions) {
  const [status, setStatus] = useState<WsStatus>('idle');
  const [lastError, setLastError] = useState<string | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectAttempts = useRef(0);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueRef = useRef<(string | ArrayBuffer | Blob)[]>([]);
  const MAX_QUEUE = 8;
  const onMessageRef = useRef(onMessage);
  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  const clearReconnect = () => {
    if (reconnectTimer.current) {
      clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }
  };

  const connect = useCallback(() => {
    clearReconnect();
    setStatus('connecting');
    setLastError(null);
    try {
      const ws = new WebSocket(url);
      ws.binaryType = 'arraybuffer';
      socketRef.current = ws;

      ws.onopen = () => {
        setStatus('open');
        reconnectAttempts.current = 0;
        // Drain queued messages
        while (queueRef.current.length && ws.readyState === WebSocket.OPEN) {
          const next = queueRef.current.shift();
          if (next !== undefined) ws.send(next as any);
        }
      };

      ws.onmessage = (evt) => {
        if (!onMessageRef.current) return;
        if (typeof evt.data === 'string') {
          try {
            onMessageRef.current(JSON.parse(evt.data));
          } catch {
            onMessageRef.current(evt.data);
          }
        } else {
          onMessageRef.current(evt.data);
        }
      };

      ws.onerror = () => {
        setLastError('WebSocket error');
        setStatus('error');
      };

      ws.onclose = () => {
        setStatus('closed');
        socketRef.current = null;
        if (!enabled) return;
        const delay = Math.min(
          reconnectMax,
          reconnectBase * Math.pow(2, reconnectAttempts.current),
        );
        reconnectAttempts.current += 1;
        reconnectTimer.current = setTimeout(connect, delay);
      };
    } catch (e) {
      setLastError(String(e));
      setStatus('error');
    }
  }, [url, enabled, reconnectBase, reconnectMax]);

  useEffect(() => {
    if (!enabled) {
      clearReconnect();
      socketRef.current?.close();
      socketRef.current = null;
      setStatus('idle');
      return;
    }
    connect();
    return () => {
      clearReconnect();
      const s = socketRef.current;
      socketRef.current = null;
      if (s) {
        s.onclose = null;
        s.close();
      }
    };
  }, [enabled, connect]);

  const send = useCallback((data: string | ArrayBuffer | Blob) => {
    const s = socketRef.current;
    if (s && s.readyState === WebSocket.OPEN) {
      s.send(data as any);
      return true;
    }
    // Enqueue; drop oldest when full so live frames never back up infinitely
    if (queueRef.current.length >= MAX_QUEUE) queueRef.current.shift();
    queueRef.current.push(data);
    return false;
  }, []);

  const sendJson = useCallback(
    (obj: unknown) => send(JSON.stringify(obj)),
    [send],
  );

  return { status, lastError, send, sendJson };
}
