import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";

// Shared singleton for app-level realtime events (pulses, missions, etc.).
// We deliberately don't unify this with the notifications socket yet — that
// hook has its own lifecycle and payload handlers. A second connection is
// cheap and keeps the refactor surface small.
let socket: Socket | null = null;
let refCount = 0;

function connect(): Socket {
  // If a previous socket closed (tab switch, manual release, transport error)
  // without being cleared, reuse would hand back a dead instance that never
  // re-emits anything. Recreate whenever the current ref is gone OR has
  // been flagged as disconnected.
  if (socket && socket.connected) return socket;
  if (socket && !socket.connected) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
  const token = localStorage.getItem("orchestrix_token");
  const s = io(window.location.origin, {
    path: "/ws",
    auth: { token },
    transports: ["websocket"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30000,
  });
  // Clear the singleton if the server drops us permanently so the next
  // subscriber triggers a fresh connect().
  s.on("disconnect", (reason) => {
    if (reason === "io server disconnect" || reason === "io client disconnect") {
      if (socket === s) socket = null;
    }
  });
  socket = s;
  return s;
}

function release() {
  refCount -= 1;
  if (refCount <= 0 && socket) {
    socket.disconnect();
    socket = null;
    refCount = 0;
  }
}

/**
 * Subscribe to a realtime event for the lifetime of the component. Handlers
 * get the latest value via the ref-style pattern — we don't re-subscribe if
 * the handler identity changes, so the caller can pass a fresh closure each
 * render without tearing down the socket listener.
 */
export function useRealtimeEvent<T>(event: string, handler: (payload: T) => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const s = connect();
    refCount += 1;
    const cb = (payload: T) => handlerRef.current(payload);
    s.on(event, cb);
    return () => {
      s.off(event, cb);
      release();
    };
  }, [event]);
}
