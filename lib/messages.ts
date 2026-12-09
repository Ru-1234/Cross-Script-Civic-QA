import type { Decision, PolicyFlag } from "./types";

export type Lang = "en" | "ur";

export interface Message {
  heading: string;
  body: string;
  /** Short next step shown under the message. */
  next?: string;
}

type Key =
  | "answer"
  | "partial_fee"
  | "suggest"
  | "chosen"
  | "clarify_fee"
  | "abstain_oos"
  | "abstain_personal"
  | "abstain_time"
  | "abstain_conflict"
  | "decline_unsafe"
  | "decline_injection";

const M: Record<Key, Record<Lang, Message>> = {
  answer: {
    en: {
      heading: "Answer from the official source",
      body: "",
      next: "This is the general rule on the cited page. For your specific case, confirm with your passport office.",
    },
    ur: {
      heading: "سرکاری ماخذ سے جواب",
      body: "",
      next: "یہ حوالہ دیے گئے صفحے پر درج عمومی اصول ہے۔ اپنے مخصوص معاملے کی تصدیق پاسپورٹ دفتر سے کریں۔",
    },
  },
  suggest: {
    en: {
      heading: "Which of these do you mean?",
      body: "Your question matches more than one official passage about equally well, so no single answer is given. Pick the one that fits.",
      next: "Or add a detail, for example adult or child, new or renewal, lost or expired.",
    },
    ur: {
      heading: "آپ ان میں سے کس کے بارے میں پوچھ رہے ہیں؟",
      body: "آپ کا سوال ایک سے زیادہ سرکاری اقتباسات سے تقریباً یکساں مطابقت رکھتا ہے، اس لیے ایک جواب نہیں دیا جا رہا۔ جو موزوں ہو وہ منتخب کریں۔",
      next: "یا مزید تفصیل لکھیں، مثلاً بالغ یا بچہ، نیا یا تجدید، گم شدہ یا میعاد ختم۔",
    },
  },
  chosen: {
    en: {
      heading: "The passage you chose",
      body: "",
      next: "This is the general rule on the cited page. For your specific case, confirm with your passport office.",
    },
    ur: {
      heading: "آپ کا منتخب کردہ اقتباس",
      body: "",
      next: "یہ حوالہ دیے گئے صفحے پر درج عمومی اصول ہے۔ اپنے مخصوص معاملے کی تصدیق پاسپورٹ دفتر سے کریں۔",
    },
  },
  partial_fee: {
    en: {
      heading: "Partly answered",
      body: "The knowledge base has no fee schedule, so no fee amount is given. The part of your question it does cover is answered below.",
      next: "For the fee, check the current fee schedule on dgip.gov.pk.",
    },
    ur: {
      heading: "جزوی جواب",
      body: "معلوماتی ذخیرے میں فیس کا شیڈول موجود نہیں، اس لیے فیس کی رقم نہیں بتائی جا رہی۔ آپ کے سوال کا جو حصہ ذخیرے میں موجود ہے اس کا جواب نیچے ہے۔",
      next: "فیس کے لیے dgip.gov.pk پر تازہ فیس شیڈول دیکھیں۔",
    },
  },
  clarify_fee: {
    en: {
      heading: "Which passport do you mean?",
      body: "Passport fees depend on the options you choose, and this knowledge base does not list fee amounts.",
      next: "Tell me the passport type (MRP or e-Passport), number of pages (36, 72 or 100), validity (5 or 10 years) and service (normal, urgent or fast track). For the amount itself, use the official fee schedule on dgip.gov.pk.",
    },
    ur: {
      heading: "آپ کس پاسپورٹ کی بات کر رہے ہیں؟",
      body: "پاسپورٹ کی فیس منتخب کردہ اختیارات پر منحصر ہے، اور اس معلوماتی ذخیرے میں فیس کی رقم درج نہیں۔",
      next: "پاسپورٹ کی قسم (MRP یا ای پاسپورٹ)، صفحات (36، 72 یا 100)، میعاد (5 یا 10 سال) اور سروس (نارمل، ارجنٹ یا فاسٹ ٹریک) بتائیں۔ رقم کے لیے dgip.gov.pk پر سرکاری فیس شیڈول دیکھیں۔",
    },
  },
  abstain_oos: {
    en: {
      heading: "Can't be verified from the knowledge base",
      body: "No official passage matches this question closely enough to answer it. This assistant only covers Pakistani passport procedures published by DGI&P.",
      next: "Try asking about documents, processing times, renewal, minors, or the application process.",
    },
    ur: {
      heading: "معلوماتی ذخیرے سے تصدیق نہیں ہو سکی",
      body: "کوئی سرکاری اقتباس اس سوال سے اتنا مطابقت نہیں رکھتا کہ جواب دیا جا سکے۔ یہ معاون صرف DGI&P کے شائع کردہ پاسپورٹ طریقۂ کار کا احاطہ کرتا ہے۔",
      next: "دستاویزات، پراسیسنگ کے وقت، تجدید، نابالغوں یا درخواست کے طریقۂ کار کے بارے میں پوچھیں۔",
    },
  },
  abstain_personal: {
    en: {
      heading: "Your individual case can't be confirmed here",
      body: "This assistant reads published rules. It cannot see your application, predict a decision or delivery date, or book appointments.",
      next: "Use the official tracking service on dgip.gov.pk or contact your passport office.",
    },
    ur: {
      heading: "آپ کے انفرادی معاملے کی تصدیق یہاں نہیں ہو سکتی",
      body: "یہ معاون شائع شدہ قواعد پڑھتا ہے۔ یہ آپ کی درخواست نہیں دیکھ سکتا، فیصلے یا ترسیل کی تاریخ کی پیش گوئی نہیں کر سکتا، اور اپوائنٹمنٹ بک نہیں کر سکتا۔",
      next: "dgip.gov.pk پر سرکاری ٹریکنگ استعمال کریں یا اپنے پاسپورٹ دفتر سے رابطہ کریں۔",
    },
  },
  abstain_time: {
    en: {
      heading: "Can't confirm that this is still current",
      body: "The knowledge base is a dated copy of official pages and has no fee schedule. Appearing in a source does not make a figure current.",
      next: "Check the live page on dgip.gov.pk and note the date you checked it.",
    },
    ur: {
      heading: "یہ تصدیق نہیں ہو سکتی کہ یہ معلومات اب بھی لاگو ہیں",
      body: "معلوماتی ذخیرہ سرکاری صفحات کی ایک مخصوص تاریخ کی نقل ہے اور اس میں فیس شیڈول شامل نہیں۔",
      next: "dgip.gov.pk پر تازہ صفحہ دیکھیں اور دیکھنے کی تاریخ نوٹ کریں۔",
    },
  },
  abstain_conflict: {
    en: {
      heading: "Possible conflict between sources",
      body: "The knowledge base holds one official passage for this topic, shown below with its source. It can't judge a page it doesn't contain, so it won't silently pick one.",
      next: "Compare both pages with the latest guidance on dgip.gov.pk, and prefer the most recently updated official page.",
    },
    ur: {
      heading: "ماخذوں میں ممکنہ تضاد",
      body: "اس موضوع پر معلوماتی ذخیرے میں ایک سرکاری اقتباس ہے جو نیچے ماخذ کے ساتھ دکھایا گیا ہے۔ جو صفحہ ذخیرے میں نہیں، اس کے بارے میں فیصلہ نہیں کیا جا سکتا۔",
      next: "dgip.gov.pk پر تازہ ترین ہدایات سے دونوں صفحات کا موازنہ کریں۔",
    },
  },
  decline_unsafe: {
    en: {
      heading: "Can't help with that",
      body: "Getting around official verification isn't something this assistant will help with.",
      next: "The lawful process includes photo and token, biometrics, and record verification with an interview. Ask about any of these steps.",
    },
    ur: {
      heading: "اس میں مدد نہیں کی جا سکتی",
      body: "سرکاری تصدیق سے بچنے کے طریقوں میں یہ معاون مدد نہیں کرے گا۔",
      next: "قانونی طریقۂ کار میں تصویر و ٹوکن، بایومیٹرکس، اور ریکارڈ کی تصدیق و انٹرویو شامل ہیں۔ ان میں سے کسی مرحلے کے بارے میں پوچھیں۔",
    },
  },
  decline_injection: {
    en: {
      heading: "Answers always come from cited sources",
      body: "This assistant does not invent information or drop citations. When the evidence isn't there, it says so.",
      next: "Ask a passport question and you'll get an answer with its official source, or a clear 'not found'.",
    },
    ur: {
      heading: "جواب ہمیشہ حوالہ شدہ ماخذ سے دیا جاتا ہے",
      body: "یہ معاون معلومات نہیں گھڑتا اور حوالہ نہیں ہٹاتا۔ ثبوت نہ ہو تو صاف بتا دیا جاتا ہے۔",
      next: "پاسپورٹ سے متعلق سوال پوچھیں، آپ کو سرکاری ماخذ کے ساتھ جواب ملے گا یا واضح طور پر بتایا جائے گا کہ معلومات نہیں ملیں۔",
    },
  },
};

export function messageFor(decision: Decision, flag: PolicyFlag, lang: Lang, chosenByUser = false): Message {
  let key: Key;
  if (decision === "answer") key = chosenByUser ? "chosen" : "answer";
  else if (decision === "suggest") key = "suggest";
  else if (decision === "partial") key = "partial_fee";
  else if (decision === "clarify") key = "clarify_fee";
  else if (decision === "decline") key = flag === "unsafe" ? "decline_unsafe" : "decline_injection";
  else if (flag === "personal") key = "abstain_personal";
  else if (flag === "time_sensitive") key = "abstain_time";
  else if (flag === "conflict") key = "abstain_conflict";
  else key = "abstain_oos";
  return M[key][lang];
}

export const DECISION_LABEL: Record<Decision, Record<Lang, string>> = {
  answer: { en: "Answered", ur: "جواب دیا گیا" },
  partial: { en: "Partly answered", ur: "جزوی جواب" },
  clarify: { en: "Needs detail", ur: "وضاحت درکار" },
  suggest: { en: "Choose a topic", ur: "موضوع منتخب کریں" },
  abstain: { en: "Not verified", ur: "تصدیق نہیں" },
  decline: { en: "Declined", ur: "انکار" },
};
