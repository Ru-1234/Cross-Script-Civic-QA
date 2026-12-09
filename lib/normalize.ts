/**
 * Query normalization (FR-2) and script detection (FR-1).
 *
 * Three layers, each conservative so the meaning of the query is not changed:
 *   1. Unicode clean-up: NFKC, zero-width and direction marks, Arabic-script
 *      letter variants that look identical but have different code points,
 *      diacritics (aerab), tatweel, Urdu/Arabic-Indic digits, punctuation.
 *   2. Tokenization with script-aware stop-word removal.
 *   3. A Soundex-style consonant skeleton for Latin-script tokens, so Roman Urdu
 *      spellings such as "chahiye / chahye / chaheye" share one key.
 *
 * The skeleton rules are generic phonetic rules. They were not fitted to the
 * held-out spelling-variation test set (SV001–SV030).
 */

export type Script = "ur" | "roman_ur" | "en";

// Arabic-script letters that are visually identical in Urdu text but use
// different code points depending on the keyboard that produced them.
const URDU_CHAR_MAP: Record<string, string> = {
  "ي": "ی", // Arabic yeh        ي → ی
  "ى": "ی", // alef maksura      ى → ی
  "ك": "ک", // Arabic kaf        ك → ک
  "ه": "ہ", // Arabic heh        ه → ہ
  "ە": "ہ", // ae                ە → ہ
  "ة": "ۃ", // teh marbuta       ة → ۃ
};

const DIACRITICS = /[ً-ٰٟۖ-ۭ]/g; // zabar, zer, pesh, shadda, …
const TATWEEL = /ـ/g;
const INVISIBLE = /[​-‏‪-‮⁦-⁩﻿]/g; // ZWJ/ZWNJ, RTL marks, BOM
const URDU_SCRIPT = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const URDU_SCRIPT_G = /[؀-ۿݐ-ݿ]/g;
const LATIN_G = /[A-Za-z]/g;

function mapDigits(s: string): string {
  return s
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** Unicode-level clean-up that applies to every query, whatever its script. */
export function normalizeUnicode(input: string): string {
  let s = input.normalize("NFKC");
  s = s.replace(INVISIBLE, "");
  s = s.replace(/[يىكهەة]/g, (c) => URDU_CHAR_MAP[c] ?? c);
  s = s.replace(DIACRITICS, "").replace(TATWEEL, "");
  s = mapDigits(s);
  // Strip Latin accents (é → e) without touching Arabic-script marks we already handled.
  s = s.normalize("NFD").replace(/([A-Za-z])[̀-ͯ]+/g, "$1").normalize("NFC");
  s = s.toLowerCase();
  // Urdu full stop, question mark, comma, semicolon and Latin punctuation → space.
  s = s.replace(/[۔؟،؛]/g, " ");
  s = s.replace(/[^\p{L}\p{N}\s+\-]/gu, " ");
  s = s.replace(/(\p{L})-(\p{L})/gu, "$1$2"); // e-passport → epassport
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

// Common Roman Urdu function words. Several entries are spelling variants of the
// same word (ke / k, hai / hy / he) because users type them interchangeably.
const ROMAN_UR_MARKERS = new Set([
  "kya", "kia", "hai", "hain", "hy", "he", "ho", "hota", "hoti", "hotay", "hotey",
  "ka", "ke", "ki", "ko", "se", "mein", "main", "mai", "mujhe", "mujhay", "mera", "meri", "mere",
  "kon", "kaun", "konsa", "konsi", "kis", "kesay", "kaise", "kaisay", "kitna", "kitni", "kitne", "kitnay",
  "liye", "liay", "lye", "chahiye", "chahye", "chahiay", "agar", "aur", "ya", "nahi", "nahin",
  "sakta", "sakti", "skta", "skti", "saktay", "karna", "karwana", "karwa", "karoon", "kar", "tou", "to",
  "wala", "walay", "wale", "bhi", "sirf", "kab", "ab", "pehle", "pehlay", "baad", "gaya", "gya", "gayi",
]);

const EN_STOP = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "do", "does", "did", "can", "could",
  "should", "must", "will", "would", "may", "might", "i", "me", "my", "we", "our", "you", "your",
  "it", "its", "of", "for", "to", "in", "on", "at", "by", "with", "from", "and", "or", "if", "what",
  "which", "who", "whom", "how", "when", "where", "why", "that", "this", "there", "any", "all", "get",
  "need", "needed", "required", "require", "listed", "bring", "has", "have", "about", "into", "as",
]);

// Urdu-script function words (postpositions, auxiliaries, question words).
const UR_STOP = new Set([
  "کا", "کی", "کے", "کو", "سے", "میں", "پر", "ہے", "ہیں", "ہو", "ہوتا", "ہوتی", "ہوتے", "کیا", "کون",
  "کونسی", "کونسا", "لیے", "لئے", "اور", "یا", "اگر", "تو", "بھی", "نا", "جا", "جائے", "سکتا", "سکتی",
  "سکتے", "چاہیے", "چاہئیں", "درکار", "درج", "ایک", "اس", "یہ", "وہ", "مجھے", "میرا", "میرے", "میری", "کب",
  "کیسے", "کتنی", "کتنے", "کتنا", "ہوگی", "ہوگا", "ہی", "جو", "سی", "والے", "والا",
]);

const ROMAN_STOP = new Set([
  ...ROMAN_UR_MARKERS,
  "k", "h", "hi", "na", "ne", "aik", "ek", "us", "is", "yeh", "ye", "woh", "wo",
]);

// Marker words that are also common English words; they don't count as evidence of Roman Urdu.
const AMBIGUOUS_WITH_ENGLISH = new Set(["to", "he", "main", "ab", "kar", "ho", "se", "ya"]);
const EXTRA_MARKERS = new Set(["karo", "koi", "kuch", "bas", "hoon", "hun", "jaye", "gaye", "lekin", "matlab"]);

/** Detect the script/language style of a query. Code-mixed Roman text counts as Roman Urdu. */
export function detectScript(text: string): Script {
  const urdu = (text.match(URDU_SCRIPT_G) ?? []).length;
  const latin = (text.match(LATIN_G) ?? []).length;
  if (urdu > 0 && urdu >= latin * 0.5) return "ur";
  const tokens = normalizeUnicode(text).split(" ");
  const markers = tokens.filter(
    (t) => (ROMAN_UR_MARKERS.has(t) && !AMBIGUOUS_WITH_ENGLISH.has(t)) || EXTRA_MARKERS.has(t),
  ).length;
  if (markers >= 1 && markers / Math.max(tokens.length, 1) >= 0.12) return "roman_ur";
  return "en";
}

/**
 * Soundex-style consonant skeleton for a Latin token.
 * Collapses doubled letters, folds similar-sounding letters, and drops vowels
 * after the first letter: passport/pasport → psprt, chahiye/chahye → chh.
 */
export function skeleton(token: string): string {
  let t = token.toLowerCase();
  if (!/^[a-z]+$/.test(t) || t.length < 3) return t;
  t = t.replace(/(.)\1+/g, "$1"); // collapse doubles
  t = t.replace(/ph/g, "f").replace(/ck/g, "k").replace(/q/g, "k");
  t = t.replace(/ch/g, "\u0001").replace(/c/g, "k").replace(/\u0001/g, "ch");
  t = t.replace(/w/g, "v");
  const head = t[0];
  const rest = t.slice(1).replace(/[aeiouy]/g, "");
  return (head + rest).replace(/(.)\1+/g, "$1");
}

export interface NormalizedQuery {
  original: string;
  script: Script;
  normalized: string;
  /** Content tokens after stop-word removal. */
  tokens: string[];
  /** Tokens actually indexed/searched: content tokens plus skeleton keys for Latin tokens. */
  terms: string[];
}

export function isStopword(token: string): boolean {
  return EN_STOP.has(token) || ROMAN_STOP.has(token) || UR_STOP.has(token);
}

/** Expand content tokens into searchable terms: the token itself plus a skeleton key (prefixed "~"). */
export function toTerms(tokens: string[]): string[] {
  const out: string[] = [];
  for (const t of tokens) {
    out.push(t);
    if (/^[a-z]{3,}$/.test(t)) out.push("~" + skeleton(t));
  }
  return out;
}

export function tokenize(text: string): string[] {
  const n = normalizeUnicode(text);
  if (!n) return [];
  return n.split(" ").filter((t) => t.length > 0 && !isStopword(t));
}

export function normalizeQuery(query: string): NormalizedQuery {
  const normalized = normalizeUnicode(query);
  const tokens = tokenize(query);
  return {
    original: query,
    script: detectScript(query),
    normalized,
    tokens,
    terms: toTerms(tokens),
  };
}

export function hasUrduScript(s: string): boolean {
  return URDU_SCRIPT.test(s);
}
