import { serverUrl, socket } from '../socket';

/**
 * Pokes the game server so a sleeping one starts waking straight away (free plans nap when nobody's
 * playing), repeating until it answers or `stopped` says it's no longer needed.
 */
export async function wakeServer(stopped: () => boolean): Promise<void> {
  while (!stopped()) {
    try {
      const res = await fetch(`${serverUrl}/awake`, { cache: 'no-store' });
      if (res.ok && (await res.json())?.ok) {
        // Awake: connect now rather than waiting for the next automatic retry (up to 5s away).
        if (!stopped() && !socket.connected) socket.connect();
        return;
      }
    } catch {
      /* still asleep (or offline): try again shortly */
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}
