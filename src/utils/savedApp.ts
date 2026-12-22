// Keeps a copy of the whole app on this device (see pwa/sw.js), so it opens with no signal, and
// swaps in new versions at a moment that doesn't interrupt anyone.
import { writable } from 'svelte/store';
import { showToast } from './toast';

/** 'saved': the app will open with no signal. */
export const appCopy = writable<'unavailable' | 'saving' | 'saved'>('unavailable');

let registration: ServiceWorkerRegistration | undefined;
let touched = false;
/** A newer version has taken over from the one this page came from. */
let outOfDate = false;
/** Set by the app: may the page reload? `untouched`: nobody has tapped anything since it opened. */
let mayReload: (untouched: boolean) => boolean = () => false;
export function reloadWhen(check: typeof mayReload): void {
  mayReload = check;
}

/** A new version waits until the page has only just opened, or has been put away. */
function useNewVersion() {
  if (!outOfDate && !registration?.waiting) return;
  if (touched && document.visibilityState === 'visible') return;
  if (!mayReload(!touched)) return;
  if (outOfDate) window.location.reload();
  else registration?.waiting?.postMessage('use this version'); // then 'controllerchange', below
}

async function start() {
  try {
    registration = await navigator.serviceWorker.register('/sw.js');
  } catch {
    return; // no signal (any copy we already have still works), or not allowed here
  }
  const firstTime = !registration.active;
  if (firstTime) appCopy.set('saving');
  void navigator.serviceWorker.ready.then(() => {
    appCopy.set('saved');
    if (firstTime) showToast('Saved to this device: you can now play the computer with no signal.', 'info', 7000);
  });

  const watch = (worker: ServiceWorker | null | undefined) => worker?.addEventListener('statechange', useNewVersion);
  watch(registration.installing);
  registration.addEventListener('updatefound', () => watch(registration?.installing));
  useNewVersion();
}

// Development always runs the code as it is now.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let fromCopy = !!navigator.serviceWorker.controller;
  if (fromCopy) appCopy.set('saved');
  window.addEventListener('pointerdown', () => (touched = true), { capture: true });
  window.addEventListener('keydown', () => (touched = true), { capture: true });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // The first time, it's just the copy we've only now made taking charge of this page.
    if (fromCopy) outOfDate = true;
    fromCopy = true;
    useNewVersion();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration?.update().catch(() => {});
    useNewVersion();
  });
  if (document.readyState === 'complete') void start();
  else window.addEventListener('load', () => void start()); // after the page itself, so it isn't slowed down
}
