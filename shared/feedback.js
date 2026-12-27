// shared/feedback.js — the settlement screen's feedback limits, read by the fb.send validator (shared/protocol.js), the
// server's inbox (server/local-feedback.js) and the page (public/js/ui/feedback.js).

// The kinds, the text's length in code points, and the sizes of the attachments in UTF-16 units — the whole fb.send frame must stay under the socket's 64 KB inbound limit
// (server/http/websocket.js): text ≤ 2000 code points (≤ 8 KB as UTF-8 JSON), diag ≤ 14000, battles ≤ 38000 base64
export const FEEDBACK_KINDS = Object.freeze(['bug', 'idea', 'other']);
export const FEEDBACK_TEXT_MAX = 2000;
export const FEEDBACK_DIAG_MAX = 14000;
export const FEEDBACK_BATTLES_MAX = 38000;
