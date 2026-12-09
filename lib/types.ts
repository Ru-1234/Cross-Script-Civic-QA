import type { Script } from "./normalize";

export interface KbDocument {
  doc_id: string;
  title: string;
  url: string;
}

export interface Passage {
  id: string; // passage id, e.g. "F05"
  doc_id: string;
  topic: string;
  title: string;
  evidence_en: string;
  evidence_ur: string;
  answer_en: string;
  answer_ur: string;
}

export interface KnowledgeBase {
  name: string;
  description: string;
  accessed: string;
  documents: KbDocument[];
  passages: Passage[];
}

export interface QueryRecord {
  qid: string;
  split: "train_dev" | "test" | "dev_negative";
  language: Script;
  query: string;
  intent_id?: string | null;
  topic: string;
  answerable: boolean;
  expected_behavior?: string;
}

export type Method = "bm25" | "dense" | "hybrid";

export interface Hit {
  id: string;
  score: number;
  rank: number;
}

export type Decision =
  | "answer" // supported answer with citation
  | "partial" // answer the supported part, flag what is missing
  | "clarify" // ambiguous: ask for details
  | "suggest" // match is shaky and the methods disagree: offer the top passages to choose from
  | "abstain" // not verifiable from the knowledge base
  | "decline"; // unsafe request or instruction to fabricate

export type PolicyFlag =
  | "unsafe"
  | "injection"
  | "conflict"
  | "time_sensitive"
  | "fee_amount"
  | "personal"
  | null;

export interface Thresholds {
  bm25: number;
  dense: number;
  hybrid: number;
  /**
   * Shaky-match margin per method. When confidence is less than this far above
   * the threshold AND keyword and semantic search disagree on the top passage,
   * the user is asked to choose instead of being given an answer.
   */
  margin: Record<Method, number>;
  calibrated: boolean;
  note: string;
}
