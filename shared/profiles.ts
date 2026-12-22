// People's profiles: their name and photo, kept with the stats so every device can show them.

/** Someone who isn't one of the built-in family faces (those are fixed, and aren't stored). `id` is random. */
export type Profile = { id: string; name: string; picture: string | null };

/** What the app sends to save one. No `id`: make a new one. `picture`: a data URL, null to remove it, or leave it out to keep it. */
export type ProfileChange = { id?: string; name?: string; picture?: string | null };

/** Pictures are shrunk on the device first; this is far more than one needs. */
export const MAX_PICTURE_BYTES = 200_000;
export const PASSCODE_HEADER = 'x-family-passcode';
