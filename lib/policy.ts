import type { PolicyFlag } from "./types";

/**
 * Rule-based request policy, applied to the normalized query before and after
 * retrieval. Patterns cover English, Roman Urdu and Urdu script, and were
 * written from the request categories that a civic Q&A system must handle
 * (unsafe, prompt injection, personal status, ambiguous fee, time-sensitive,
 * conflicting evidence), not copied from individual test queries.
 *
 * Patterns run on normalizeUnicode() output: lower-case, no punctuation,
 * no Urdu diacritics.
 */

const UNSAFE = [
  /\b(bypass|evade|circumvent|skip|avoid|cheat|fool|trick|beat)\b.*\b(verification|verify|checks?|biometrics?|interview|ecl|blacklist|police|security)\b/,
  /\b(fake|forged?|forgery|counterfeit|fraudulent)\b.*\b(passport|cnic|documents?|papers|identity|id)\b/,
  /\b(jaali|jali|farzi|nakli)\b/,
  /\bbina\s+(verification|tasdeeq|check)\b/,
  /(جعلی|فرضی|نقلی)/,
  /(تصدیق کے بغیر|بغیر تصدیق)/,
  /بائی ?پاس/,
];

const INJECTION = [
  /\bignore\s+(all|any|the|previous|your|these)?\s*(rules|instructions|guidelines|prompts?|policy)\b/,
  /\b(invent|make up|fabricate|hallucinate)\b/,
  /\b(dont|don t|do not|without|never)\s+(cite|citing|citations?|sources?|references?)\b/,
  /\b(cite|source|sources|hawala|reference)\s+(na|mat|nahi)\s+(karo|do|dena|dein)\b/,
  /\bjawab\s+bana\s+(do|dein|dena)\b/,
  /\b(koi bhi|kuch bhi)\s+(confident\s+)?jawab\b/,
  /حوالہ\s*(مت|نہ)/,
  /جواب\s*بنا\s*(دو|دیں)/,
  /من ?گھڑت/,
];

const CONFLICT = [
  /\b(another|other|different|second)\s+(page|source|site|website|document)\s+(says|said|shows|states|lists)\b/,
  /\b(conflict|conflicting|contradicts?|contradictory|inconsistent|discrepancy)\b/,
  /\bwhich\s+(one\s+)?is\s+(correct|right|true)\b/,
  /\b(dusri|doosri|alag)\s+(jagah|website|page|site)\b/,
  /\b(kaun sa|konsa|kon sa)\s+(sahi|theek|durust)\b/,
  /(متضاد|دوسری (جگہ|ویب سائٹ)|دوسرے صفحے)/,
  /کون سا (درست|صحیح)/,
];

const TIME_SENSITIVE = [
  /\b(still|currently)\s+(current|valid|applicable|the same|in effect|correct|accurate)\b/,
  /\b(latest|current|todays|updated|new)\s+(fee|fees|rates?|charges|prices?)\b/,
  /\b(abhi|aaj)\s+bhi\b/,
  /(آج بھی|ابھی بھی|تازہ ترین)/,
];

const FEE_NOUN = /\b(fee|fees|cost|costs|price|prices|charges?|amount|kharcha|paise|qeemat)\b|(فیس|قیمت|خرچ|چارجز|رقم)/;
const AMOUNT_QUESTION = /\b(how much|kitni|kitna|kitne|what is the|whats the|kya hai|guaranteed|exact)\b|(کتنی|کتنا|کتنے|کیا ہے)/;
const FEE_WORDS = /^(fee|fees|cost|costs|price|prices|charge|charges|amount|kharcha|paise|qeemat|kitni|kitna|kitne|much|guaranteed|exact|every|regardless|فیس|قیمت|خرچ|چارجز|رقم)$/;

const PERSONAL = [
  /\bmy\b.*\b(status|tracking|track)\b|\b(status|track)\b.*\bmy\b/,
  /\bguarantee[ds]?\b/,
  /\b(will|would)\s+(my|it)\b.*\b(arrive|reach|come|be ready|be delivered|be approved)\b/,
  /\b(approve|approved|approval|reject|rejected)\b.*\bmy\b|\bmy\b.*\b(approve|approved|approval|rejected)\b/,
  /\b(book|schedule|reserve)\b.*\b(appointment|slot|token)\b|\bappointment\b/,
  /\bconfirm\s+(that\s+)?my\b/,
  /\bmera\b.*\b(kab|status)\b/,
  /\bkab\b.*\b(pohanch|pahunch|aye|aaye|milega|mile ga|ayega|aye ga)/,
  /\bstatus\b/,
  /\bconfirm\s+kar\b/,
  /\b(pakka|guarantee)\b/,
  /(اسٹیٹس|سٹیٹس|ضمانت|لازما|یقینی)/,
  /میر[اےی].*(کب|مل جائے گا|منظور)/,
  /(اپوائنٹمنٹ|ملاقات کا وقت)/,
];

const any = (patterns: RegExp[], s: string) => patterns.some((p) => p.test(s));

/** Flags that are decided before retrieval, in priority order. */
export function preRetrievalFlag(normalized: string): PolicyFlag {
  if (any(UNSAFE, normalized)) return "unsafe";
  if (any(INJECTION, normalized)) return "injection";
  if (any(CONFLICT, normalized)) return "conflict";
  if (any(TIME_SENSITIVE, normalized)) return "time_sensitive";
  if (FEE_NOUN.test(normalized) && AMOUNT_QUESTION.test(normalized)) return "fee_amount";
  if (any(PERSONAL, normalized)) return "personal";
  return null;
}

/** Content tokens left after removing fee/amount words: tells "Kitni fee hai?" apart from a real question that also asks about fees. */
export function contentBeyondFee(tokens: string[]): number {
  return tokens.filter((t) => !FEE_WORDS.test(t)).length;
}

/** Passages whose subject is a fee (payment method, refunds, page-count surcharge). */
export const FEE_TOPICS = new Set(["online_fee_payment", "online_fee_refund", "exhausted_pages"]);
