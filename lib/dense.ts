import { rankHits } from "./bm25";
import type { Hit, Passage } from "./types";

/**
 * Semantic retrieval with intfloat/multilingual-e5-small (ONNX build
 * "Xenova/multilingual-e5-small", run locally through transformers.js).
 * E5 expects "query: " and "passage: " prefixes; vectors are mean-pooled and
 * L2-normalized, so the dot product is cosine similarity.
 */
export const EMBEDDING_MODEL = "Xenova/multilingual-e5-small";
export const EMBEDDING_DTYPE = "q8";

/** Anything that turns texts into L2-normalized vectors. Browser and Node each supply one. */
export type Embedder = (texts: string[]) => Promise<number[][]>;

/** The text we embed for each passage: both languages, so every script has something to match. */
export function passageText(p: Passage): string {
  return `passage: ${p.title}. ${p.evidence_en} ${p.answer_en} ${p.evidence_ur} ${p.answer_ur}`;
}

export function queryText(normalizedQuery: string): string {
  return `query: ${normalizedQuery}`;
}

export function dot(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export class DenseIndex {
  constructor(private ids: string[], private vectors: number[][]) {}

  static async build(passages: Passage[], embed: Embedder): Promise<DenseIndex> {
    const vecs = await embed(passages.map(passageText));
    return new DenseIndex(passages.map((p) => p.id), vecs);
  }

  search(queryVector: number[], k = 5): Hit[] {
    const scored = this.ids.map((id, i) => ({ id, score: dot(queryVector, this.vectors[i]) }));
    return rankHits(scored, k);
  }
}
