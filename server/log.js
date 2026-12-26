// server/log.js — what the server's log lines share: the silent logger a module starts with when it is given none, and
// how a caught value is read into a line. Pure (no imports): the match layer uses it too.

/** A logger that writes nothing. */
export const noopLog = { info() {}, warn() {}, error() {}, debug() {} };

/**
 * A caught value as an error's fields (none of them when something else was thrown): `asError(e).message || e`.
 * @param {unknown} e
 * @returns {{ code?: string, message?: string, name?: string, stack?: string, cause?: { code?: string } }}
 */
export const asError = (e) => (e && typeof e === 'object' ? e : {});
