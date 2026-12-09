import kbJson from "../data/knowledge_base.json";
import expansionsJson from "./generated/expansions.json";
import { BM25 } from "./bm25";
import { tokenize, toTerms } from "./normalize";
import type { KbDocument, KnowledgeBase, Passage } from "./types";

export const KB = kbJson as KnowledgeBase;
const EXPANSIONS = expansionsJson as Record<string, { qid: string; query: string }[]>;

const passageById = new Map(KB.passages.map((p) => [p.id, p]));
const docById = new Map(KB.documents.map((d) => [d.doc_id, d]));

export function getPassage(id: string): Passage {
  const p = passageById.get(id);
  if (!p) throw new Error(`Unknown passage ${id}`);
  return p;
}

export function getDocument(docId: string): KbDocument {
  const d = docById.get(docId);
  if (!d) throw new Error(`Unknown document ${docId}`);
  return d;
}

/** Passage-level reference, e.g. "DGIP-ORD › F05". */
export function citationId(p: Passage): string {
  return `${p.doc_id} › ${p.id}`;
}

export interface Bm25Options {
  /** Add train_dev questions to each passage's keyword index (doc2query-style). */
  expand: boolean;
  /** Leave one training question out (used when calibrating thresholds on train_dev). */
  excludeQid?: string;
}

export function passageTerms(p: Passage, opts: Bm25Options): string[] {
  const parts = [p.title, p.evidence_en, p.answer_en, p.evidence_ur, p.answer_ur];
  if (opts.expand) {
    for (const e of EXPANSIONS[p.id] ?? []) if (e.qid !== opts.excludeQid) parts.push(e.query);
  }
  return toTerms(tokenize(parts.join(" ")));
}

export function buildBm25(opts: Bm25Options = { expand: true }): BM25 {
  return new BM25(KB.passages.map((p) => ({ id: p.id, terms: passageTerms(p, opts) })));
}

export function expansionCount(): number {
  return Object.values(EXPANSIONS).reduce((s, v) => s + v.length, 0);
}
