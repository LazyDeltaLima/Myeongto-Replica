// The browser's notification permission for the waiting room's call (ui/roomNudge.js; docs/rules/ui.md 「대기실 호출」):
// its state as a store (settings → 聊天提示 「浏览器通知」, the guest's 「호출 알림 받기」 in the room's status line), and
// the ask, made from a click.

import { createStore } from '../store.js';

/**
 * The browser's notification permission, or null where the page has no Notification (iOS Safari outside a home screen
 * app, an old browser).
 * @param {{ Notification?: unknown }} [g]
 * @returns {'default' | 'granted' | 'denied' | null}
 */
export function notifyPermission(g = globalThis) {
  const N = /** @type {{ permission?: unknown } | undefined} */ (g.Notification);
  const p = N?.permission;
  return p === 'default' || p === 'granted' || p === 'denied' ? p : null;
}

/** The permission for the settings row and the guest's button. */
export const notifyStore = createStore({ perm: notifyPermission() });

/**
 * Ask for the permission — from a click handler, before any await (Safari and Firefox show the prompt only inside the
 * gesture). Resolves the permission after the answer (the callback form of old Safari too).
 * @param {{ Notification?: unknown }} [g]
 * @returns {Promise<'default' | 'granted' | 'denied' | null>}
 */
export function askNotifyPermission(g = globalThis) {
  const N = /** @type {{ requestPermission?: (cb?: (p: string) => void) => unknown } | undefined} */ (g.Notification);
  const ask = N?.requestPermission;
  if (!N || typeof ask !== 'function') return Promise.resolve(notifyPermission(g));
  return new Promise((resolve) => {
    const done = () => { const p = notifyPermission(g); notifyStore.set({ perm: p }); resolve(p); };
    try {
      const r = ask.call(N, done);
      if (r && typeof (/** @type {Promise<unknown>} */ (r)).then === 'function') /** @type {Promise<unknown>} */ (r).then(done, done);
    } catch { done(); }
  });
}

/**
 * A seat reservation is the consent to its 「자리에 앉았습니다」 alert (ui/roomNudge.js `seated`; maintainer decision
 * 2026-12-02): the reserving click (matchChrome.js SeatReserveButton, the room's 预约座位, the invitation's checkbox)
 * calls this first, before any await, and the browser asks only while it has not been asked. A denial or no API
 * leaves the title blink and the sound.
 * @param {{ Notification?: unknown }} [g]
 */
export function askNotifyOnReserve(g = globalThis) {
  if (notifyPermission(g) === 'default') void askNotifyPermission(g);
}
