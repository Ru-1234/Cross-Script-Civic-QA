import type { Hit } from "./types";

/**
 * Okapi BM25 over pre-tokenized documents.
 * Terms already include skeleton keys (see normalize.ts), so spelling variants
 * of Roman Urdu words can still match.
 */
export class BM25 {
  private docs: { id: string; tf: Map<string, number>; len: number }[] = [];
  private df = new Map<string, number>();
  private avgLen = 0;

  constructor(
    corpus: { id: string; terms: string[] }[],
    private k1 = 1.2,
    private b = 0.75,
  ) {
    for (const d of corpus) {
      const tf = new Map<string, number>();
      for (const t of d.terms) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      this.docs.push({ id: d.id, tf, len: d.terms.length });
    }
    this.avgLen = this.docs.reduce((s, d) => s + d.len, 0) / Math.max(this.docs.length, 1);
  }

  private idf(term: string): number {
    const n = this.docs.length;
    const df = this.df.get(term) ?? 0;
    return Math.log(1 + (n - df + 0.5) / (df + 0.5));
  }

  search(queryTerms: string[], k = 5): Hit[] {
    const unique = [...new Set(queryTerms)];
    const scored = this.docs.map((d) => {
      let s = 0;
      for (const t of unique) {
        const f = d.tf.get(t);
        if (!f) continue;
        const norm = f + this.k1 * (1 - this.b + (this.b * d.len) / this.avgLen);
        s += this.idf(t) * ((f * (this.k1 + 1)) / norm);
      }
      return { id: d.id, score: s };
    });
    return rankHits(scored, k);
  }
}

export function rankHits(scored: { id: string; score: number }[], k: number): Hit[] {
  return scored
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, k)
    .map((h, i) => ({ ...h, rank: i + 1 }));
}
