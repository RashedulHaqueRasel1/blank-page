export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://blanknotes.tech"
).replace(/\/+$/, "");

export const SITE_NAME = "Blank Notes";

export const DEFAULT_TITLE =
  "Blank Notes — Free Online Notepad, Instant Note Sharing & Typing Test";

export const DEFAULT_DESCRIPTION =
  "Write distraction-free notes in your browser with local-first autosave, instant link publishing, password protection, AI translation, code blocks, and a built-in typing speed test.";

export const DEFAULT_KEYWORDS = [
  "blank notes",
  "online notepad",
  "free online note taking",
  "minimalist writing app",
  "distraction free editor",
  "instant note sharing",
  "shareable text page",
  "password protected notes",
  "one time view notes",
  "online typing speed test",
  "wpm typing test",
  "ai text translator",
  "local first notes",
  "blanknotes.tech",
];

/**
 * Converts HTML note content into a clean plain-text meta description snippet.
 */
export function extractPlainTextExcerpt(html: string, maxLength = 155): string {
  const plain = html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (!plain) return DEFAULT_DESCRIPTION;
  if (plain.length <= maxLength) return plain;
  return `${plain.slice(0, maxLength - 3).trimEnd()}...`;
}
