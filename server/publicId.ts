// Turns a device's secret token into the public id everyone else sees.
import { createHash } from 'crypto';

/** Stable, so a refresh or reconnect returns you to your seat. */
export function publicIdFor(token: string): string {
  return createHash('sha256').update(token).digest('base64url').slice(0, 16);
}
