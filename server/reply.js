// server/reply.js — the answer of a message handler, in the lobby, the queue, the console, the feedback inbox and the
// match: OK, or the refusal `fail` builds. One OK object for all of them (server/local-console.js compares with it).

/**
 * Both shapes list every key, so `res.ok` / `res.error` read without narrowing.
 * @typedef {{ ok: true, error?: undefined, detail?: undefined }} Ok
 * @typedef {{ ok?: undefined, error: string, detail?: string }} Fail
 */
/** @type {Readonly<Ok>} */
export const OK = Object.freeze({ ok: true });
/** @param {string} error an ERR code (shared/constants.js) @param {string} [detail] developer-facing reason @returns {Fail} */
export const fail = (error, detail) => (detail ? { error, detail } : { error });
