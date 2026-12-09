import type { Hit } from "./types";

/**
 * Reciprocal Rank Fusion (Cormack et al., 2009): score = Σ 1 / (k + rank).
 * Rank-based, so BM25's unbounded scores and cosine similarities never have to
 * be put on the same scale.
 */
export function reciprocalRankFusion(lists: Hit[][], k = 60, topK = 5): Hit[] {
  const fused = new Map<string, number>();
  for (const list of lists) {
    for (const h of list) fused.set(h.id, (fused.get(h.id) ?? 0) + 1 / (k + h.rank));
  }
  return [...fused.entries()]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, topK)
    .map((h, i) => ({ ...h, rank: i + 1 }));
}
