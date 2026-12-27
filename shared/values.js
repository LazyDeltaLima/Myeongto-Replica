// shared/values.js — the small readers of a value of unknown shape (a data record's field, a blackboard value, a message)
// that the server, the sim and the shared modules use alike. No imports.
//
// Two number readers with two contracts, on purpose: `finite` / `numOr` take a number only, `parseNum` also reads a
// numeric string (a blackboard's `bbStr`). They are not interchangeable: a field that holds "3" is the default to the
// first and 3 to the second.

/** A plain record: an object that is no array. @param {unknown} v @returns {v is Record<string, any>} any: a data record, its fields checked where they are read */
export const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** `o` is a plain record with its own field `k`. @param {unknown} o @param {PropertyKey} k @returns {o is Record<PropertyKey, any>} any: as isObj's */
export const own = (o, k) => isObj(o) && Object.prototype.hasOwnProperty.call(o, k);

/** A finite number, else `d` (whatever it is). @template T @param {unknown} v @param {T} d @returns {number | T} */
export const numOr = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** A finite number, else `d` (0). @param {unknown} v @param {number} [d] @returns {number} */
export const finite = (v, d = 0) => numOr(v, d);

/** A finite number or the number a string holds, else `d` (0). @param {unknown} v @param {number} [d] @returns {number} */
export const parseNum = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(+v) ? +v : d));

/** `v` to one / to two decimals. @param {number} v */
export const round1 = (v) => Math.round(v * 10) / 10;
/** @param {number} v */
export const round2 = (v) => Math.round(v * 100) / 100;

/** A positive integer, else `d`. @template T @param {unknown} v @param {T} d @returns {number | T} */
export const posIntOr = (v, d) => (Number.isInteger(v) && /** @type {number} */ (v) > 0 ? /** @type {number} */ (v) : d);

/** The value of `o`'s own field `k` (a data file's record of an id), null when it has none. @param {Record<string, any> | null | undefined} o any: as isObj's @param {unknown} k */
export const ownValue = (o, k) => (o && typeof o === 'object' && typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null);

// The checks of a wire value (anything JSON can hold) that the message table (protocol.js), what local.js adds to it and
// the battle results (server/sim/spec.js) share. Here, not in protocol.js: that imports local.js.

/** A field check: whether a wire value is right. @typedef {(v: unknown) => boolean} Check */
/** A string of at most `max` characters. @param {unknown} v @param {number} [max] */
export const isStr = (v, max = 64) => typeof v === 'string' && v.length <= max;
/** An id: 1–64 characters of the ones ids are made of. @param {unknown} v */
export const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64 && /^[A-Za-z0-9_\-.:]+$/.test(v);
/** `check`, or no value at all. @param {Check} check @returns {Check} */
export const optional = (check) => (v) => v === undefined || check(v);

/** The entries of a comma-separated string (a blackboard's id list), trimmed, the empty ones left out. @param {unknown} s */
export const splitList = (s) => String(s ?? '').split(',').map((x) => x.trim()).filter(Boolean);
