// The app's one connection to whoever is running the game: normally the game server, or the game
// on this device while playing offline. The rest of the app uses `socket` and can't tell which.
import io from 'socket.io-client';

const configuredSocketUrl = import.meta.env.VITE_SOCKET_URL?.trim();
/** The game server: set separately when the front end is hosted elsewhere (e.g. Cloudflare Pages). */
export const serverUrl =
  configuredSocketUrl ||
  (import.meta.env.PROD ? window.location.origin : 'http://localhost:3000');

const online = io(serverUrl, {
  transports: ['websocket', 'polling']
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (data?: any) => void;
const handlers = new Map<string, Set<Handler>>();
/** Set while playing offline: takes the app's events instead of the game server. */
let offlineGame: { emit(event: string, data?: unknown): void } | null = null;

function deliver(event: string, data?: unknown): void {
  for (const handler of [...(handlers.get(event) ?? [])]) handler(data);
}

export const socket = {
  get id(): string | undefined {
    return offlineGame ? 'offline' : online.id;
  },
  get connected(): boolean {
    return !!offlineGame || online.connected;
  },
  /** Connected, or still trying. */
  get active(): boolean {
    return !!offlineGame || online.active;
  },
  on(event: string, handler: Handler): void {
    if (!handlers.has(event)) {
      handlers.set(event, new Set());
      online.on(event, (data?: unknown) => {
        if (!offlineGame) deliver(event, data);
      });
    }
    handlers.get(event)!.add(handler);
  },
  /** Removes one handler, or every handler for the event. */
  off(event: string, handler?: Handler): void {
    if (handler) handlers.get(event)?.delete(handler);
    else handlers.get(event)?.clear();
  },
  emit(event: string, data?: unknown): void {
    (offlineGame ?? online).emit(event, data);
  },
  connect(): void {
    online.connect();
  },
  disconnect(): void {
    online.disconnect();
  }
};

/** Hands the app over to a game on this device. Returns how that game sends its events to the app. */
export function connectOffline(game: { emit(event: string, data?: unknown): void }): (event: string, data?: unknown) => void {
  online.disconnect();
  offlineGame = game;
  deliver('connect');
  return (event, data) => {
    if (offlineGame === game) deliver(event, data);
  };
}

export function disconnectOffline(): void {
  offlineGame = null;
}
