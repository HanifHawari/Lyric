import { type ClientMessage, type HelperMessage, parseHelperMessage } from "./protocol";

export type ConnectionStatus = "connecting" | "open" | "closed";

export interface HelperConnectionHandlers {
  onMessage: (message: HelperMessage) => void;
  onStatus: (status: ConnectionStatus) => void;
  /** Runs on every (re)connect, right after the status turns "open" (e.g. to say hello). */
  onOpen?: (send: (message: ClientMessage) => boolean) => void;
}

export interface HelperConnection {
  /** Send now if connected; returns false (message dropped) otherwise. */
  send: (message: ClientMessage) => boolean;
  stop: () => void;
}

const RECONNECT_DELAY_MS = 2000; // PRD 7.5

/** Connect to the helper and keep reconnecting every 2 s. */
export function connectHelper(url: string, handlers: HelperConnectionHandlers): HelperConnection {
  let socket: WebSocket | null = null;
  let retryTimer: number | undefined;
  let stopped = false;

  const scheduleRetry = () => {
    if (!stopped) retryTimer = window.setTimeout(open, RECONNECT_DELAY_MS);
  };

  const send = (message: ClientMessage): boolean => {
    if (socket === null || socket.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(message));
    return true;
  };

  function open(): void {
    handlers.onStatus("connecting");
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (error) {
      console.warn("[ws] cannot open", url, error);
      handlers.onStatus("closed");
      scheduleRetry();
      return;
    }
    socket = ws;
    ws.onopen = () => {
      handlers.onStatus("open");
      handlers.onOpen?.(send);
    };
    ws.onmessage = (event: MessageEvent) => {
      if (typeof event.data !== "string") return;
      const message = parseHelperMessage(event.data);
      if (message) handlers.onMessage(message);
      else console.warn("[ws] ignoring malformed message", event.data);
    };
    ws.onclose = () => {
      if (socket === ws) socket = null;
      handlers.onStatus("closed");
      scheduleRetry();
    };
  }

  open();
  return {
    send,
    stop: () => {
      stopped = true;
      window.clearTimeout(retryTimer);
      socket?.close();
      socket = null;
    },
  };
}
